import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';

@Injectable()
export class BackupStorageService {
  private readonly logger = new Logger(BackupStorageService.name);
  private readonly internal: S3Client;
  private readonly publicClient: S3Client;
  private readonly bucket: string;
  private bucketReady = false;

  constructor(private readonly config: ConfigService) {
    const region = config.get<string>('S3_REGION') ?? 'us-east-1';
    const credentials = {
      accessKeyId: config.get<string>('S3_ACCESS_KEY') ?? '',
      secretAccessKey: config.get<string>('S3_SECRET_KEY') ?? '',
    };
    const internalEndpoint = config.get<string>('S3_ENDPOINT') ?? 'http://localhost:9000';
    const publicEndpoint = config.get<string>('S3_PUBLIC_ENDPOINT') ?? internalEndpoint;
    this.bucket = config.get<string>('S3_BUCKET') ?? 'abarhost-backups';
    this.internal = new S3Client({
      region,
      endpoint: internalEndpoint,
      forcePathStyle: true,
      credentials,
    });
    this.publicClient = new S3Client({
      region,
      endpoint: publicEndpoint,
      forcePathStyle: true,
      credentials,
    });
  }

  private async ensureBucket(): Promise<void> {
    if (this.bucketReady) return;
    try {
      await this.internal.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      try {
        await this.internal.send(new CreateBucketCommand({ Bucket: this.bucket }));
      } catch (error) {
        this.logger.warn(
          `Could not create backup bucket: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }
    this.bucketReady = true;
  }

  async presignPut(key: string, expiresIn = 900): Promise<string> {
    await this.ensureBucket();
    return getSignedUrl(
      this.publicClient,
      new PutObjectCommand({ Bucket: this.bucket, Key: key }),
      { expiresIn },
    );
  }

  async presignGet(key: string, expiresIn = 900): Promise<string> {
    await this.ensureBucket();
    return getSignedUrl(
      this.publicClient,
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      { expiresIn },
    );
  }

  async put(key: string, data: Buffer, metadata?: Record<string, string>): Promise<void> {
    await this.ensureBucket();
    await this.internal.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: data,
        ContentType: 'application/octet-stream',
        Metadata: metadata,
      }),
    );
  }

  async get(key: string): Promise<Buffer> {
    const result = await this.internal.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    const chunks: Buffer[] = [];
    if (!result.Body) return Buffer.alloc(0);
    for await (const chunk of result.Body as AsyncIterable<Uint8Array>) {
      chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  async head(key: string): Promise<{ sizeBytes: number; checksum?: string } | null> {
    try {
      const result = await this.internal.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      return {
        sizeBytes: Number(result.ContentLength ?? 0),
        checksum: result.Metadata?.sha256,
      };
    } catch {
      return null;
    }
  }

  async delete(key: string): Promise<void> {
    try {
      await this.internal.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
    } catch (error) {
      this.logger.warn(
        `Could not delete backup object ${key}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
