import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resolver } from 'node:dns/promises';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { RoutingService } from '../routing/routing.service';
import { EntitlementsService } from '../billing/entitlements.service';
import { AppException, ErrorCodes } from '../common/app-exception';
import { randomToken } from '../common/security';
import type { CreateDomainDto } from './domains.dto';

interface Actor {
  userId: string;
  workspaceId: string;
}

const domainSelect = {
  id: true,
  fqdn: true,
  status: true,
  serviceId: true,
  isPlatformSubdomain: true,
  verifiedAt: true,
  createdAt: true,
  updatedAt: true,
  service: { select: { id: true, name: true, slug: true } },
  certificate: {
    select: { status: true, issuer: true, expiresAt: true, lastError: true },
  },
} satisfies Prisma.DomainSelect;

type DomainView = Prisma.DomainGetPayload<{ select: typeof domainSelect }>;

@Injectable()
export class DomainsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
    private readonly routing: RoutingService,
    private readonly entitlements: EntitlementsService,
  ) {}

  private verificationName(fqdn: string): string {
    const prefix = this.config.get<string>('DOMAIN_VERIFICATION_PREFIX') ?? '_abarhost';
    return `${prefix}.${fqdn.replace(/^\*\./, '').replace(/\.$/, '')}`;
  }

  // The token is a public DNS value, not a secret; keep it stable for the
  // lifetime of the pending claim so users can copy it into their zone.
  private view(domain: DomainView & { verificationToken: string }) {
    return {
      ...domain,
      verification: {
        type: 'TXT' as const,
        name: this.verificationName(domain.fqdn),
        value: domain.verificationToken,
      },
    };
  }

  private assertNotPlatformSubdomain(fqdn: string): void {
    const bases = (this.config.get<string>('PLATFORM_BASE_DOMAINS') ?? '')
      .split(',')
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean);
    const normalized = fqdn.replace(/^\*\./, '').replace(/\.$/, '');
    if (bases.some((base) => normalized === base || normalized.endsWith(`.${base}`))) {
      throw new AppException(
        ErrorCodes.VALIDATION_FAILED,
        'Platform base domains are managed automatically',
        400,
      );
    }
  }

  async list(workspaceId: string) {
    const items = await this.prisma.domain.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
      select: { ...domainSelect, verificationToken: true },
    });
    return { items: items.map((domain) => this.view(domain)) };
  }

  async create(actor: Actor, dto: CreateDomainDto) {
    await this.entitlements.assertDomainCreate(actor.workspaceId);
    const fqdn = dto.fqdn.toLowerCase().replace(/\.$/, '');
    this.assertNotPlatformSubdomain(fqdn);

    if (dto.serviceId) {
      const service = await this.prisma.service.findFirst({
        where: { id: dto.serviceId, workspaceId: actor.workspaceId, deletedAt: null },
        select: { id: true },
      });
      if (!service) throw new AppException(ErrorCodes.SERVICE_NOT_FOUND, 'Service not found', 404);
    }

    const existing = await this.prisma.domain.findUnique({
      where: { fqdn },
      select: { id: true, workspaceId: true },
    });
    if (existing) {
      throw new AppException(ErrorCodes.DOMAIN_TAKEN, 'This domain is already claimed', 409);
    }

    const created = await this.prisma.domain.create({
      data: {
        workspaceId: actor.workspaceId,
        serviceId: dto.serviceId ?? null,
        fqdn,
        verificationToken: randomToken(18),
        status: 'PENDING_VERIFICATION',
      },
      select: { ...domainSelect, verificationToken: true },
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'domain.created',
      targetType: 'domain',
      targetId: created.id,
      metadata: { fqdn, serviceId: dto.serviceId ?? null },
    });
    return this.view(created);
  }

  async verify(actor: Actor, domainId: string) {
    const domain = await this.prisma.domain.findFirst({
      where: { id: domainId, workspaceId: actor.workspaceId },
      select: { ...domainSelect, verificationToken: true },
    });
    if (!domain) throw new AppException(ErrorCodes.DOMAIN_NOT_FOUND, 'Domain not found', 404);
    if (domain.status === 'VERIFIED' || domain.status === 'ACTIVE') {
      return this.view(domain);
    }

    const recordName = this.verificationName(domain.fqdn);
    const values = await this.resolveTxt(recordName);
    if (!values.includes(domain.verificationToken)) {
      throw new AppException(
        ErrorCodes.DOMAIN_VERIFICATION_FAILED,
        `TXT record ${recordName} does not contain the verification token`,
        400,
      );
    }

    const updated = await this.prisma.domain.update({
      where: { id: domain.id },
      data: { status: 'VERIFIED', verifiedAt: new Date() },
      select: { ...domainSelect, verificationToken: true },
    });
    if (updated.serviceId) {
      const service = await this.prisma.service.findUnique({
        where: { id: updated.serviceId },
        select: { serverId: true },
      });
      await this.routing.requestReconcile(
        service?.serverId ?? null,
        actor.workspaceId,
        actor.userId,
      );
    }
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'domain.verified',
      targetType: 'domain',
      targetId: domain.id,
      metadata: { fqdn: domain.fqdn, record: recordName },
    });
    return this.view(updated);
  }

  async remove(actor: Actor, domainId: string) {
    const domain = await this.prisma.domain.findFirst({
      where: { id: domainId, workspaceId: actor.workspaceId },
      select: { id: true, fqdn: true, status: true, service: { select: { serverId: true } } },
    });
    if (!domain) throw new AppException(ErrorCodes.DOMAIN_NOT_FOUND, 'Domain not found', 404);
    await this.prisma.domain.delete({ where: { id: domain.id } });
    await this.routing.requestReconcile(
      domain.service?.serverId ?? null,
      actor.workspaceId,
      actor.userId,
    );
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'domain.deleted',
      targetType: 'domain',
      targetId: domain.id,
      metadata: { fqdn: domain.fqdn, status: domain.status },
    });
    return { ok: true };
  }

  private async resolveTxt(name: string): Promise<string[]> {
    const resolver = new Resolver();
    const servers = (this.config.get<string>('DNS_RESOLVER') ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    if (servers.length > 0) resolver.setServers(servers);

    const timeoutMs = this.config.get<number>('DOMAIN_VERIFICATION_TIMEOUT_MS') ?? 5000;
    let timer: NodeJS.Timeout | undefined;
    try {
      const records = await Promise.race([
        resolver.resolveTxt(name),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('DNS lookup timed out')), timeoutMs);
        }),
      ]);
      return records.map((chunks) => chunks.join(''));
    } catch {
      return [];
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
