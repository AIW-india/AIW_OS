import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { createStorageAdapter, type ObjectStorageAdapter } from '@aiw/storage';
import { EnvSchema, type EnvConfig } from '@aiw/validation';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('[Worker] Invalid environment configuration:', parsed.error.format());
  process.exit(1);
}

export const workerEnv: EnvConfig = parsed.data;

export const workerPrisma = new PrismaClient({
  log: workerEnv.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

export const workerStorage: ObjectStorageAdapter = createStorageAdapter({
  provider: workerEnv.STORAGE_PROVIDER,
  localRoot: workerEnv.STORAGE_LOCAL_ROOT,
  bucket: workerEnv.STORAGE_BUCKET,
  region: workerEnv.STORAGE_REGION,
  endpoint: workerEnv.STORAGE_ENDPOINT,
  accessKeyId: workerEnv.STORAGE_ACCESS_KEY_ID,
  secretAccessKey: workerEnv.STORAGE_SECRET_ACCESS_KEY,
});
