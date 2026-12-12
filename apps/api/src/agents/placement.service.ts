import { Injectable } from '@nestjs/common';
import { ServerRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';

export interface PlacementRequest {
  cpuMillicores: number;
  memoryMb: number;
  role?: ServerRole;
}

/**
 * Capacity-aware placement foundation. Only online, non-maintenance servers
 * with enough unreserved capacity are eligible. Phase 05 will reserve capacity
 * when a service is created.
 */
@Injectable()
export class PlacementService {
  constructor(private readonly prisma: PrismaService) {}

  async eligible(input: PlacementRequest) {
    const servers = await this.prisma.infrastructureServer.findMany({
      where: {
        status: 'ONLINE',
        maintenanceMode: false,
        ...(input.role ? { roles: { has: input.role } } : {}),
      },
      select: {
        id: true,
        name: true,
        hostname: true,
        cpuMillicores: true,
        memoryMb: true,
        diskMb: true,
        reservedCpuMillicores: true,
        reservedMemoryMb: true,
        roles: true,
        labels: true,
        arch: true,
      },
    });

    return servers
      .map((server) => ({
        ...server,
        availableCpuMillicores: server.cpuMillicores - server.reservedCpuMillicores,
        availableMemoryMb: server.memoryMb - server.reservedMemoryMb,
      }))
      .filter(
        (server) =>
          server.availableCpuMillicores >= input.cpuMillicores &&
          server.availableMemoryMb >= input.memoryMb,
      )
      .sort((a, b) => b.availableMemoryMb - a.availableMemoryMb);
  }
}
