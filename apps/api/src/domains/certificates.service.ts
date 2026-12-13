import { Injectable } from '@nestjs/common';
import { X509Certificate, createPrivateKey } from 'node:crypto';
import { createSecureContext } from 'node:tls';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { EncryptionService } from '../security/encryption.service';
import { RoutingService } from '../routing/routing.service';
import { AppException, ErrorCodes } from '../common/app-exception';
import { AcmeService } from './acme.service';

interface Actor {
  userId: string;
  workspaceId: string;
}

@Injectable()
export class CertificatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly acme: AcmeService,
    private readonly encryption: EncryptionService,
    private readonly audit: AuditService,
    private readonly routing: RoutingService,
  ) {}

  async get(workspaceId: string, domainId: string) {
    const certificate = await this.prisma.certificate.findFirst({
      where: { workspaceId, domainId },
      select: {
        id: true,
        status: true,
        issuer: true,
        hostname: true,
        issuedAt: true,
        expiresAt: true,
        lastError: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!certificate) {
      throw new AppException(ErrorCodes.CERTIFICATE_NOT_FOUND, 'Certificate not found', 404);
    }
    return certificate;
  }

  async issue(actor: Actor, domainId: string) {
    const domain = await this.prisma.domain.findFirst({
      where: { id: domainId, workspaceId: actor.workspaceId },
      select: {
        id: true,
        fqdn: true,
        status: true,
        service: { select: { serverId: true } },
      },
    });
    if (!domain) throw new AppException(ErrorCodes.DOMAIN_NOT_FOUND, 'Domain not found', 404);
    if (domain.status === 'PENDING_VERIFICATION') {
      throw new AppException(
        ErrorCodes.DOMAIN_VERIFICATION_FAILED,
        'Domain ownership must be verified before requesting a certificate',
        400,
      );
    }

    const existing = await this.prisma.certificate.findUnique({
      where: { domainId },
      select: { status: true, expiresAt: true, certPem: true, keyEncrypted: true },
    });
    const preserve =
      existing?.status === 'ISSUED' &&
      existing.certPem !== null &&
      existing.keyEncrypted !== null &&
      existing.expiresAt !== null &&
      existing.expiresAt.getTime() > Date.now();
    await this.prisma.certificate.upsert({
      where: { domainId },
      create: {
        workspaceId: actor.workspaceId,
        domainId,
        hostname: domain.fqdn,
        status: 'PENDING',
      },
      update: { status: preserve ? 'RENEWING' : 'PENDING', lastError: null },
    });

    const actorUserId = actor.userId === 'system' ? undefined : actor.userId;
    try {
      const { certPem, keyPem } = await this.acme.issueCertificate(domain.fqdn);
      const parsed = new X509Certificate(certPem);
      const checkName = domain.fqdn.startsWith('*.')
        ? `certificate-check.${domain.fqdn.slice(2)}`
        : domain.fqdn;
      if (parsed.checkHost(checkName) === undefined) {
        throw new Error(`Certificate does not cover ${domain.fqdn}`);
      }
      const certificate = await this.prisma.certificate.update({
        where: { domainId },
        data: {
          status: 'ISSUED',
          issuer: parsed.issuer,
          hostname: domain.fqdn,
          certPem,
          keyEncrypted: this.encryption.encrypt(keyPem),
          issuedAt: new Date(parsed.validFrom),
          expiresAt: new Date(parsed.validTo),
          lastError: null,
        },
        select: {
          id: true,
          status: true,
          issuer: true,
          hostname: true,
          issuedAt: true,
          expiresAt: true,
          lastError: true,
        },
      });
      await this.prisma.domain.update({
        where: { id: domainId },
        data: { status: 'ACTIVE' },
      });
      await this.routing.requestReconcile(
        domain.service?.serverId ?? null,
        actor.workspaceId,
        actorUserId,
      );
      await this.audit.record({
        workspaceId: actor.workspaceId,
        actorUserId,
        action: 'certificate.issued',
        targetType: 'certificate',
        targetId: certificate.id,
        metadata: { domainId, fqdn: domain.fqdn, expiresAt: certificate.expiresAt },
      });
      return certificate;
    } catch (error) {
      const message = (
        error instanceof Error ? error.message : 'Certificate issuance failed'
      ).slice(0, 1000);
      await this.prisma.certificate.update({
        where: { domainId },
        data: { status: preserve ? 'ISSUED' : 'FAILED', lastError: message },
      });
      if (error instanceof AppException) throw error;
      throw new AppException(
        ErrorCodes.CERTIFICATE_ISSUANCE_FAILED,
        `Certificate issuance failed: ${message}`,
        502,
      );
    }
  }

  async installCustom(actor: Actor, domainId: string, input: { certPem: string; keyPem: string }) {
    const domain = await this.prisma.domain.findFirst({
      where: { id: domainId, workspaceId: actor.workspaceId },
      select: { id: true, fqdn: true, status: true, service: { select: { serverId: true } } },
    });
    if (!domain) throw new AppException(ErrorCodes.DOMAIN_NOT_FOUND, 'Domain not found', 404);
    let parsed: X509Certificate;
    try {
      parsed = new X509Certificate(input.certPem);
      createPrivateKey(input.keyPem);
      createSecureContext({ cert: input.certPem, key: input.keyPem });
    } catch {
      throw new AppException(
        ErrorCodes.VALIDATION_FAILED,
        'Certificate and private key could not be parsed or do not match',
        400,
      );
    }
    const checkName = domain.fqdn.startsWith('*.')
      ? `certificate-check.${domain.fqdn.slice(2)}`
      : domain.fqdn;
    if (parsed.checkHost(checkName) === undefined) {
      throw new AppException(
        ErrorCodes.VALIDATION_FAILED,
        `Certificate does not cover ${domain.fqdn}`,
        400,
      );
    }
    if (new Date(parsed.validTo).getTime() <= Date.now()) {
      throw new AppException(ErrorCodes.VALIDATION_FAILED, 'Certificate is already expired', 400);
    }
    const certificate = await this.prisma.certificate.upsert({
      where: { domainId },
      create: {
        workspaceId: actor.workspaceId,
        domainId,
        hostname: domain.fqdn,
        status: 'ISSUED',
        issuer: parsed.issuer,
        certPem: input.certPem,
        keyEncrypted: this.encryption.encrypt(input.keyPem),
        issuedAt: new Date(parsed.validFrom),
        expiresAt: new Date(parsed.validTo),
      },
      update: {
        status: 'ISSUED',
        issuer: parsed.issuer,
        hostname: domain.fqdn,
        certPem: input.certPem,
        keyEncrypted: this.encryption.encrypt(input.keyPem),
        issuedAt: new Date(parsed.validFrom),
        expiresAt: new Date(parsed.validTo),
        lastError: null,
      },
      select: {
        id: true,
        status: true,
        issuer: true,
        hostname: true,
        issuedAt: true,
        expiresAt: true,
        lastError: true,
      },
    });
    await this.prisma.domain.update({ where: { id: domainId }, data: { status: 'ACTIVE' } });
    await this.routing.requestReconcile(
      domain.service?.serverId ?? null,
      actor.workspaceId,
      actor.userId,
    );
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'certificate.custom_installed',
      targetType: 'certificate',
      targetId: certificate.id,
      metadata: { domainId, fqdn: domain.fqdn, expiresAt: certificate.expiresAt },
    });
    return certificate;
  }

  async renewExpiring(limit = 20): Promise<{ renewed: number; failed: number }> {
    if (!this.acme.enabled()) return { renewed: 0, failed: 0 };
    const cutoff = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const certificates = await this.prisma.certificate.findMany({
      where: { status: 'ISSUED', expiresAt: { lte: cutoff } },
      orderBy: { expiresAt: 'asc' },
      take: limit,
      select: { domainId: true, workspaceId: true },
    });
    let renewed = 0;
    let failed = 0;
    for (const certificate of certificates) {
      try {
        await this.issue(
          { userId: 'system', workspaceId: certificate.workspaceId },
          certificate.domainId,
        );
        renewed += 1;
      } catch {
        failed += 1;
      }
    }
    return { renewed, failed };
  }
}
