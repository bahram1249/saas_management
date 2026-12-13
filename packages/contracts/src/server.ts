export type ServerRole = 'APPLICATION' | 'DATABASE' | 'BUILD' | 'BACKUP' | 'DEDICATED';
export type ServerStatus = 'ONLINE' | 'OFFLINE' | 'MAINTENANCE' | 'DRAINING';

export interface ServerAgentInfo {
  id: string;
  version: string | null;
  lastSeenAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface InfrastructureServer {
  id: string;
  name: string;
  hostname: string;
  status: ServerStatus;
  roles: ServerRole[];
  labels: string[];
  cpuMillicores: number;
  memoryMb: number;
  diskMb: number;
  reservedCpuMillicores: number;
  reservedMemoryMb: number;
  arch: string;
  os: string | null;
  agentVersion: string | null;
  lastHeartbeatAt: string | null;
  maintenanceMode: boolean;
  createdAt: string;
  serviceCount: number;
  volumeCount: number;
  agent: ServerAgentInfo | null;
}

export interface EnrollmentTokenResponse {
  token: string;
  expiresAt: string;
  installCommand: string;
  note: string;
  server: { id: string; name: string; hostname: string };
}

export interface OperationSummary {
  id: string;
  type: string;
  status: string;
  progress: number;
  attempts: number;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  server: { id: string; name: string } | null;
}

export type RuntimeStatus =
  | 'PROVISIONING'
  | 'RUNNING'
  | 'STOPPED'
  | 'UNHEALTHY'
  | 'FAILED'
  | 'SUSPENDED';

export interface ServiceSummary {
  id: string;
  name: string;
  slug: string;
  kind: string;
  ownership: string;
  runtimeStatus: RuntimeStatus;
  image: string | null;
  imageDigest: string | null;
  cpuMillicores: number;
  memoryMb: number;
  internalPort: number | null;
  runAsUser: string | null;
  healthPath: string | null;
  publiclyExposed: boolean;
  containerId: string | null;
  containerName: string | null;
  lastError: string | null;
  lastStartedAt: string | null;
  configVersion: number;
  appliedConfigVersion: number;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  projectId: string;
  environmentId: string;
  serverId: string | null;
  environment: { id: string; name: string; slug: string; kind: string };
  server: {
    id: string;
    name: string;
    status: string;
    volumeQuotaBackend?: string | null;
  } | null;
  operationId?: string;
  currentDeploymentId?: string | null;
  volumeCount?: number;
}

export interface ServiceTemplateVersion {
  version: string;
  image: string;
  port?: number;
  deprecated?: boolean;
  license?: string;
}

export interface ServiceTemplate {
  id: string;
  key: string;
  name: string;
  category: string;
  description: string;
  parsedVersions: ServiceTemplateVersion[];
  defaultPort: number | null;
  defaultCpuMillicores: number;
  defaultMemoryMb: number;
  defaultStorageMb: number;
  configSchema: {
    requiresDeployment?: boolean;
    volume?: { mountPath: string; sizeMb: number };
  } & Record<string, unknown>;
  enabled: boolean;
}
