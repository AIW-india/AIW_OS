import type { Readable } from 'node:stream';

export const STORAGE_CATEGORIES = [
  'designs',
  'attendance-selfies',
  'attendance-reports',
  'projects',
  'site-visits',
  'procurement',
  'expenses',
] as const;

export type StorageCategory = (typeof STORAGE_CATEGORIES)[number];

export type KeyValidationMode = 'app' | 'smoke';

export interface PutObjectInput {
  key: string;
  body: Buffer | Readable;
  contentType: string;
  contentLength?: number;
}

export interface ObjectMetadata {
  key: string;
  contentLength: number;
  contentType?: string;
  etag?: string;
  lastModified?: Date;
}

export interface GetObjectStreamResult {
  stream: Readable;
  contentType?: string;
  contentLength?: number;
  lastModified?: Date;
}

export interface ObjectStorageAdapter {
  putObject(input: PutObjectInput): Promise<ObjectMetadata>;
  getObjectStream(key: string): Promise<GetObjectStreamResult>;
  deleteObject(key: string): Promise<void>;
  headObject(key: string): Promise<ObjectMetadata | null>;
  exists(key: string): Promise<boolean>;
  copyObject(sourceKey: string, destinationKey: string): Promise<void>;
}

export interface StorageConfig {
  provider: 'local' | 's3';
  localRoot?: string;
  bucket?: string;
  region?: string;
  endpoint?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
}

export class StorageValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorageValidationError';
  }
}

export class StorageObjectNotFoundError extends Error {
  readonly key: string;
  constructor(key: string) {
    super(`Storage object not found: ${key}`);
    this.name = 'StorageObjectNotFoundError';
    this.key = key;
  }
}

export class StorageOperationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorageOperationError';
  }
}
