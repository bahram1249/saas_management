import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as acme from 'acme-client';
import { AppException, ErrorCodes } from '../common/app-exception';

interface DnsProvider {
  create(recordName: string, value: string): Promise<void>;
  remove(recordName: string, value: string): Promise<void>;
}

class ManualDnsProvider implements DnsProvider {
  constructor(private readonly allowManual: boolean) {}
  async create(): Promise<void> {
    if (!this.allowManual) {
      throw new AppException(
        ErrorCodes.CERTIFICATE_ISSUANCE_FAILED,
        'A DNS provider is required for DNS-01 challenges',
        503,
      );
    }
  }
  async remove(): Promise<void> {}
}

export class PowerDnsProvider implements DnsProvider {
  constructor(
    private readonly apiUrl: string,
    private readonly apiKey: string,
    private readonly zone: string,
  ) {}

  private async update(recordName: string, values: string[]): Promise<void> {
    const response = await fetch(
      `${this.apiUrl.replace(/\/$/, '')}/api/v1/servers/localhost/zones/${encodeURIComponent(this.zone)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': this.apiKey,
        },
        body: JSON.stringify({
          rrsets: [
            {
              name: `${recordName.replace(/\.$/, '')}.`,
              type: 'TXT',
              ttl: 60,
              changetype: 'REPLACE',
              records: values.map((value) => ({ content: `"${value}"`, disabled: false })),
            },
          ],
        }),
      },
    );
    if (!response.ok) {
      throw new Error(`PowerDNS update failed with HTTP ${response.status}`);
    }
  }

  async create(recordName: string, value: string): Promise<void> {
    await this.update(recordName, [value]);
  }

  async remove(recordName: string, value: string): Promise<void> {
    await this.update(recordName, []);
  }
}

@Injectable()
export class AcmeService {
  private readonly logger = new Logger(AcmeService.name);
  private readonly challenges = new Map<string, { value: string; expiresAt: number }>();
  private readonly dns: DnsProvider;

  constructor(private readonly config: ConfigService) {
    if (config.get<boolean>('ACME_INSECURE') === true) {
      // Pebble uses a self-signed CA. This is development-only and must never
      // be enabled against a production ACME directory.
      process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
    }
    const provider = config.get<string>('ACME_DNS_PROVIDER') ?? 'manual';
    if (provider === 'powerdns') {
      this.dns = new PowerDnsProvider(
        config.get<string>('POWERDNS_API_URL') ?? '',
        config.get<string>('POWERDNS_API_KEY') ?? '',
        config.get<string>('POWERDNS_ZONE') ?? '',
      );
    } else {
      this.dns = new ManualDnsProvider(config.get<boolean>('ACME_ALLOW_MANUAL_DNS') === true);
    }
  }

  enabled(): boolean {
    return this.config.get<boolean>('ACME_ENABLED') === true;
  }

  challengeValue(token: string): string | null {
    const entry = this.challenges.get(token);
    if (!entry || entry.expiresAt < Date.now()) {
      this.challenges.delete(token);
      return null;
    }
    return entry.value;
  }

  async issueCertificate(fqdn: string): Promise<{ certPem: string; keyPem: string }> {
    if (!this.enabled()) {
      throw new AppException(
        ErrorCodes.CERTIFICATE_ISSUANCE_DISABLED,
        'ACME certificate issuance is disabled',
        503,
      );
    }
    const directoryUrl =
      this.config.get<string>('ACME_DIRECTORY_URL') ??
      'https://acme-staging-v02.api.letsencrypt.org/directory';
    const email = this.config.get<string>('ACME_EMAIL') ?? 'admin@abarhost.local';
    const wildcard = fqdn.startsWith('*.');
    const configured = this.config.get<string>('ACME_CHALLENGE_TYPE') ?? 'http';
    const challengeType = wildcard ? 'dns-01' : configured === 'dns' ? 'dns-01' : 'http-01';

    const accountKey = await acme.crypto.createPrivateKey();
    const client = new acme.Client({
      directoryUrl,
      accountKey,
      backoffAttempts: 3,
      backoffMin: 1000,
      backoffMax: 5000,
    });
    const [key, csr] = await acme.crypto.createCsr({
      commonName: fqdn,
      altNames: [fqdn],
    });

    const recordName = `_acme-challenge.${fqdn.replace(/^\*\./, '')}`;
    const certPem = await client.auto({
      csr,
      email,
      termsOfServiceAgreed: true,
      skipChallengeVerification:
        this.config.get<boolean>('ACME_SKIP_CHALLENGE_VERIFICATION') === true,
      challengePriority: [challengeType],
      challengeCreateFn: async (_authz, challenge, keyAuthorization) => {
        if (challenge.type === 'dns-01') {
          await this.dns.create(recordName, keyAuthorization);
          return;
        }
        this.challenges.set(challenge.token, {
          value: keyAuthorization,
          expiresAt: Date.now() + 10 * 60 * 1000,
        });
        this.logger.log(`HTTP-01 challenge ready for ${fqdn}`);
      },
      challengeRemoveFn: async (_authz, challenge) => {
        if (challenge.type === 'dns-01') {
          await this.dns.remove(recordName, '');
          return;
        }
        this.challenges.delete(challenge.token);
      },
    });

    return { certPem: certPem.toString(), keyPem: key.toString() };
  }
}
