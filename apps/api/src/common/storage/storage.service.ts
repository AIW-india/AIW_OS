import { createStorageAdapter, type ObjectStorageAdapter } from '@aiw/storage';
import { env } from '../../config/env.js';

export const storageService: ObjectStorageAdapter = createStorageAdapter({
  provider: env.STORAGE_PROVIDER,
  localRoot: env.STORAGE_LOCAL_ROOT,
  bucket: env.STORAGE_BUCKET,
  region: env.STORAGE_REGION,
  endpoint: env.STORAGE_ENDPOINT,
  accessKeyId: env.STORAGE_ACCESS_KEY_ID,
  secretAccessKey: env.STORAGE_SECRET_ACCESS_KEY,
});
