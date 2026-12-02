import { PassThrough, Readable } from 'node:stream';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { validateObjectKey } from './keys.js';
import {
  StorageObjectNotFoundError,
  StorageOperationError,
  StorageValidationError,
  type GetObjectStreamResult,
  type KeyValidationMode,
  type ObjectMetadata,
  type ObjectStorageAdapter,
  type PutObjectInput,
} from './types.js';

export const MULTIPART_THRESHOLD_BYTES = 5 * 1024 * 1024; // 5 MB
export const MULTIPART_PART_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB minimum S3 part size

export interface SupabaseS3StorageOptions {
  bucket: string;
  region: string;
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  keyMode?: KeyValidationMode;
  client?: S3Client;
}

function isNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } };
  return (
    e.name === 'NotFound' ||
    e.name === 'NoSuchKey' ||
    e.Code === 'NoSuchKey' ||
    e.$metadata?.httpStatusCode === 404
  );
}

function sanitizeS3Error(
  operation: string,
  err: unknown,
  secretsToRedact: string[] = [],
): StorageOperationError {
  const e = err as { name?: string; message?: string; $metadata?: { httpStatusCode?: number } };
  const status = e?.$metadata?.httpStatusCode ? ` (HTTP ${e.$metadata.httpStatusCode})` : '';
  const code = e?.name ? `${e.name}: ` : '';
  let safeMessage = e?.message || 'Unknown S3 error';

  // Redact URLs and signed/auth query parameters first
  safeMessage = safeMessage.replace(/https?:\/\/[^\s]+/g, '[redacted-url]');
  safeMessage = safeMessage.replace(
    /((?:X-Amz-)?Credential|(?:X-Amz-)?Signature|X-Amz-Security-Token|AWSAccessKeyId|Authorization)=[^,\s&;]+/gi,
    '$1=[redacted]',
  );

  // Explicitly strip literal configured credentials if echoed in any error message
  for (const secret of secretsToRedact) {
    if (secret && secret.length > 0) {
      safeMessage = safeMessage.split(secret).join('[redacted]');
    }
  }

  return new StorageOperationError(
    `Supabase S3 ${operation} failed${status}: ${code}${safeMessage}`,
  );
}

export class SupabaseS3StorageAdapter implements ObjectStorageAdapter {
  private readonly bucket: string;
  private readonly keyMode: KeyValidationMode;
  private readonly client: S3Client;
  private readonly secretsToRedact: string[];

  constructor(options: SupabaseS3StorageOptions) {
    if (!options.bucket?.trim()) {
      throw new StorageValidationError('STORAGE_BUCKET is required for s3 storage.');
    }
    if (!options.region?.trim()) {
      throw new StorageValidationError('STORAGE_REGION is required for s3 storage.');
    }
    const normalizedEndpoint = options.endpoint?.trim().replace(/\/+$/, '');
    if (!normalizedEndpoint || !normalizedEndpoint.endsWith('/storage/v1/s3')) {
      throw new StorageValidationError(
        'STORAGE_ENDPOINT must be a valid URL ending with /storage/v1/s3.',
      );
    }
    try {
      new URL(normalizedEndpoint);
    } catch {
      throw new StorageValidationError('STORAGE_ENDPOINT must be a valid URL.');
    }
    if (!options.accessKeyId?.trim() || !options.secretAccessKey?.trim()) {
      throw new StorageValidationError(
        'STORAGE_ACCESS_KEY_ID and STORAGE_SECRET_ACCESS_KEY are required for s3 storage.',
      );
    }

    this.bucket = options.bucket.trim();
    this.keyMode = options.keyMode ?? 'app';
    this.secretsToRedact = [options.accessKeyId.trim(), options.secretAccessKey.trim()];
    this.client =
      options.client ??
      new S3Client({
        forcePathStyle: true,
        region: options.region.trim(),
        endpoint: normalizedEndpoint,
        credentials: {
          accessKeyId: options.accessKeyId.trim(),
          secretAccessKey: options.secretAccessKey.trim(),
        },
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
      });
  }

  async putObject(input: PutObjectInput): Promise<ObjectMetadata> {
    if (
      input.contentLength !== undefined &&
      (!Number.isFinite(input.contentLength) || input.contentLength < 0)
    ) {
      throw new StorageValidationError('contentLength must be a non-negative finite number.');
    }

    const key = validateObjectKey(input.key, this.keyMode);
    const knownLength = Buffer.isBuffer(input.body) ? input.body.length : input.contentLength;
    const useMultipart = knownLength === undefined || knownLength >= MULTIPART_THRESHOLD_BYTES;

    try {
      if (useMultipart) {
        let uploadBody: Buffer | Readable = input.body;
        let measuredStreamBytes = 0;

        if (!Buffer.isBuffer(input.body) && knownLength === undefined) {
          const sourceStream = input.body;
          const tap = new PassThrough();
          tap.on('data', (chunk: Buffer) => {
            measuredStreamBytes += chunk.length;
          });
          sourceStream.on('error', (streamErr) => tap.destroy(streamErr));
          sourceStream.pipe(tap);
          uploadBody = tap;
        }

        const upload = new Upload({
          client: this.client,
          params: {
            Bucket: this.bucket,
            Key: key,
            Body: uploadBody,
            ContentType: input.contentType,
          },
          partSize: MULTIPART_PART_SIZE_BYTES,
          queueSize: 2,
          leavePartsOnError: false,
        });
        const result = await upload.done();

        // Optional metadata enrichment: a transient headObject failure must not reject a succeeded upload
        let meta: ObjectMetadata | null = null;
        try {
          meta = await this.headObject(key);
        } catch {
          meta = null;
        }

        const resolvedLength =
          meta?.contentLength ?? knownLength ?? (measuredStreamBytes > 0 ? measuredStreamBytes : 0);

        return {
          key,
          contentLength: resolvedLength,
          contentType: input.contentType,
          etag: result.ETag ?? meta?.etag,
          lastModified: meta?.lastModified ?? new Date(),
        };
      }

      const response = await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: input.body,
          ContentType: input.contentType,
          ContentLength: knownLength,
        }),
      );
      return {
        key,
        contentLength: knownLength,
        contentType: input.contentType,
        etag: response.ETag,
        lastModified: new Date(),
      };
    } catch (err) {
      if (err instanceof StorageValidationError) throw err;
      throw sanitizeS3Error('putObject', err, this.secretsToRedact);
    }
  }

  async getObjectStream(key: string): Promise<GetObjectStreamResult> {
    const validKey = validateObjectKey(key, this.keyMode);
    try {
      const response = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: validKey,
        }),
      );
      if (!response.Body) {
        throw new StorageObjectNotFoundError(validKey);
      }
      const stream =
        response.Body instanceof Readable
          ? response.Body
          : Readable.from(response.Body as AsyncIterable<Uint8Array>);
      return {
        stream,
        contentType: response.ContentType,
        contentLength: response.ContentLength,
        lastModified: response.LastModified,
      };
    } catch (err) {
      if (err instanceof StorageObjectNotFoundError) throw err;
      if (isNotFoundError(err)) throw new StorageObjectNotFoundError(validKey);
      throw sanitizeS3Error('getObjectStream', err, this.secretsToRedact);
    }
  }

  async deleteObject(key: string): Promise<void> {
    const validKey = validateObjectKey(key, this.keyMode);
    try {
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: validKey,
        }),
      );
    } catch (err) {
      if (isNotFoundError(err)) return; // Idempotent delete
      throw sanitizeS3Error('deleteObject', err, this.secretsToRedact);
    }
  }

  async headObject(key: string): Promise<ObjectMetadata | null> {
    const validKey = validateObjectKey(key, this.keyMode);
    try {
      const response = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: validKey,
        }),
      );
      return {
        key: validKey,
        contentLength: response.ContentLength ?? 0,
        contentType: response.ContentType,
        etag: response.ETag,
        lastModified: response.LastModified,
      };
    } catch (err) {
      if (isNotFoundError(err)) return null;
      throw sanitizeS3Error('headObject', err, this.secretsToRedact);
    }
  }

  async exists(key: string): Promise<boolean> {
    return (await this.headObject(key)) !== null;
  }

  async copyObject(sourceKey: string, destinationKey: string): Promise<void> {
    const validSource = validateObjectKey(sourceKey, this.keyMode);
    const validDest = validateObjectKey(destinationKey, this.keyMode);
    const encodedSource = validSource.split('/').map(encodeURIComponent).join('/');
    try {
      await this.client.send(
        new CopyObjectCommand({
          Bucket: this.bucket,
          Key: validDest,
          CopySource: `${this.bucket}/${encodedSource}`,
        }),
      );
    } catch (err) {
      if (isNotFoundError(err)) throw new StorageObjectNotFoundError(validSource);
      throw sanitizeS3Error('copyObject', err, this.secretsToRedact);
    }
  }
}
