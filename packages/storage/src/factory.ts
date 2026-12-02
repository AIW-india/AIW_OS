import { LocalObjectStorageAdapter } from './local-adapter.js';
import { SupabaseS3StorageAdapter } from './supabase-s3-adapter.js';
import {
  StorageValidationError,
  type KeyValidationMode,
  type ObjectStorageAdapter,
  type StorageConfig,
} from './types.js';

export function createStorageAdapter(
  config: StorageConfig,
  options?: { keyMode?: KeyValidationMode },
): ObjectStorageAdapter {
  const keyMode = options?.keyMode ?? 'app';

  if (config.provider === 'local') {
    return new LocalObjectStorageAdapter({
      rootDir: config.localRoot || './uploads',
      keyMode,
    });
  }

  if (config.provider === 's3') {
    // Strictly validate S3 configuration — never silently fall back to local storage
    return new SupabaseS3StorageAdapter({
      bucket: config.bucket ?? '',
      region: config.region ?? '',
      endpoint: config.endpoint ?? '',
      accessKeyId: config.accessKeyId ?? '',
      secretAccessKey: config.secretAccessKey ?? '',
      keyMode,
    });
  }

  throw new StorageValidationError(`Unsupported STORAGE_PROVIDER: ${String(config.provider)}`);
}
