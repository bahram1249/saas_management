import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.module';
import { EncryptionService } from '../security/encryption.service';
import { randomToken } from '../common/security';

export interface AgentRouteCertificate {
  certPem: string;
  keyPem: string;
  expiresAt: string | null;
}

export interface AgentRoute {
  domainId: string;
  fqdn: string;
  wildcard: boolean;
  serviceId: string;
  containerId: string | null;
  containerName: string | null;
  internalPort: number;
  certificate: AgentRouteCertificate | null;
}

export interface AgentRoutes {
  revision: string;
  routes: AgentRoute[];
  acmeChallengeTarget: string | null;
  platformBaseDomains: string[];
}

@Injectable()
export class RoutingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly encryption: EncryptionService,
  ) {}

  platformBaseDomains(): string[] {
    return (this.config.get<string>('PLATFORM_BASE_DOMAINS') ?? '')
      .split(',')
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean);
  }

  async routesForAgent(serverId: string): Promise<AgentRoutes> {
    const domains = await this.prisma.domain.findMany({
      where: {
        status: { in: ['VERIFIED', 'ACTIVE'] },
        service: { serverId, deletedAt: null, publiclyExposed: true },
      },
      orderBy: { fqdn: 'asc' },
      select: {
        id: true,
        fqdn: true,
        serviceId: true,
        certificate: {
          select: {
            status: true,
            certPem: true,
            keyEncrypted: true,
            expiresAt: true,
          },
        },
        service: {
          select: {
            id: true,
            containerId: true,
            containerName: true,
            internalPort: true,
          },
        },
      },
    });

    const routes: AgentRoute[] = [];
    for (const domain of domains) {
      if (!domain.serviceId || !domain.service?.internalPort) continue;
      let certificate: AgentRouteCertificate | null = null;
      if (
        (domain.certificate?.status === 'ISSUED' || domain.certificate?.status === 'RENEWING') &&
        domain.certificate.certPem &&
        domain.certificate.keyEncrypted
      ) {
        try {
          certificate = {
            certPem: domain.certificate.certPem,
            keyPem: this.encryption.decrypt(domain.certificate.keyEncrypted),
            expiresAt: domain.certificate.expiresAt?.toISOString() ?? null,
          };
        } catch {
          certificate = null;
        }
      }
      routes.push({
        domainId: domain.id,
        fqdn: domain.fqdn,
        wildcard: domain.fqdn.startsWith('*.'),
        serviceId: domain.serviceId,
        containerId: domain.service.containerId,
        containerName: domain.service.containerName,
        internalPort: domain.service.internalPort,
        certificate,
      });
    }
    const revision = randomToken(8);
    return {
      revision,
      routes,
      acmeChallengeTarget: this.config.get<string>('ACME_CHALLENGE_TARGET') ?? null,
      platformBaseDomains: this.platformBaseDomains(),
    };
  }

  /**
   * Ask the owning agent to reconcile Traefik routes. Duplicate pending
   * reconciliations for the same server are collapsed.
   */
  async requestReconcile(serverId: string | null, workspaceId: string, actorUserId?: string) {
    if (!serverId) return null;
    const existing = await this.prisma.operation.findFirst({
      where: {
        serverId,
        type: 'APPLY_ROUTE',
        status: { in: ['PENDING', 'RUNNING'] },
      },
      select: { id: true },
    });
    if (existing) return existing;
    return this.prisma.operation.create({
      data: {
        workspaceId,
        serverId,
        actorUserId: actorUserId ?? null,
        type: 'APPLY_ROUTE',
        status: 'PENDING',
        targetType: 'server',
        targetId: serverId,
        idempotencyKey: `routes:${serverId}:${Date.now()}`,
        correlationId: randomToken(12),
        payload: {},
      },
      select: { id: true },
    });
  }
}
