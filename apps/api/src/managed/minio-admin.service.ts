import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CreateBucketCommand, DeleteBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { Hash } from '@smithy/hash-node';
import { HttpRequest } from '@smithy/protocol-http';
import { SignatureV4 } from '@smithy/signature-v4';

@Injectable()
export class MinioAdminService {
  private readonly logger = new Logger(MinioAdminService.name);
  private readonly endpoint: URL;
  private readonly region: string;
  private readonly signer: SignatureV4;
  private readonly s3: S3Client;

  constructor(private readonly config: ConfigService) {
    this.endpoint = new URL(config.get<string>('S3_ENDPOINT') ?? 'http://localhost:9000');
    this.region = config.get<string>('S3_REGION') ?? 'us-east-1';
    const accessKey = config.get<string>('S3_ACCESS_KEY') ?? '';
    const secretKey = config.get<string>('S3_SECRET_KEY') ?? '';
    this.signer = new SignatureV4({
      credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
      region: this.region,
      service: 's3',
      sha256: Hash.bind(null, 'sha256'),
    });
    this.s3 = new S3Client({
      region: this.region,
      endpoint: this.endpoint.toString(),
      forcePathStyle: true,
      credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
    });
  }

  private async request(
    method: string,
    path: string,
    query: Record<string, string> = {},
    body?: unknown,
  ): Promise<Response> {
    const payload = body === undefined ? '' : JSON.stringify(body);
    const request = new HttpRequest({
      method,
      protocol: this.endpoint.protocol,
      hostname: this.endpoint.hostname,
      port: this.endpoint.port ? Number(this.endpoint.port) : undefined,
      path,
      query,
      headers: {
        host: this.endpoint.host,
        'content-type': 'application/json',
        'content-length': String(Buffer.byteLength(payload)),
      },
      body: payload,
    });
    const signed = await this.signer.sign(request);
    const target = new URL(this.endpoint.toString());
    target.pathname = path;
    for (const [key, value] of Object.entries(query)) target.searchParams.set(key, value);
    const response = await fetch(target, {
      method,
      headers: signed.headers as Record<string, string>,
      body: body === undefined ? undefined : payload,
    });
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`MinIO admin ${path} failed with HTTP ${response.status}: ${text}`);
    }
    return response;
  }

  async createBucket(bucket: string): Promise<void> {
    try {
      await this.s3.send(new CreateBucketCommand({ Bucket: bucket }));
    } catch (error) {
      const name = (error as { name?: string }).name;
      if (name !== 'BucketAlreadyOwnedByYou' && name !== 'BucketAlreadyExists') throw error;
    }
  }

  async deleteBucket(bucket: string): Promise<void> {
    try {
      await this.s3.send(new DeleteBucketCommand({ Bucket: bucket }));
    } catch (error) {
      this.logger.warn(
        `Could not delete bucket ${bucket}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async createUser(accessKey: string, secretKey: string): Promise<void> {
    await this.request(
      'POST',
      '/minio/admin/v3/add-user',
      { accessKey },
      {
        secretKey,
        status: 'enabled',
      },
    );
  }

  async setUserPolicy(accessKey: string, policyName: string): Promise<void> {
    await this.request('POST', '/minio/admin/v3/set-user-or-group-policy', {
      userOrGroup: accessKey,
      policyName,
    });
  }

  async setUserStatus(accessKey: string, enabled: boolean): Promise<void> {
    await this.request('POST', '/minio/admin/v3/set-user-status', {
      accessKey,
      status: enabled ? 'enabled' : 'disabled',
    });
  }

  async addBucketPolicy(policyName: string, bucket: string): Promise<void> {
    await this.request(
      'POST',
      '/minio/admin/v3/add-canned-policy',
      { name: policyName },
      {
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Action: ['s3:*'],
            Resource: [`arn:aws:s3:::${bucket}`, `arn:aws:s3:::${bucket}/*`],
          },
        ],
      },
    );
  }

  async removeUser(accessKey: string): Promise<void> {
    await this.request('POST', '/minio/admin/v3/remove-user', { accessKey });
  }

  async removePolicy(policyName: string): Promise<void> {
    await this.request('POST', '/minio/admin/v3/remove-canned-policy', { name: policyName });
  }
}
