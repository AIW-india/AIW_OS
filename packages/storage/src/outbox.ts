import crypto from 'node:crypto';
import { validateAppObjectKey } from './keys.js';

export interface StorageOutboxSqlExecutor {
  $executeRawUnsafe(query: string, ...values: unknown[]): Promise<number>;
}

const ENQUEUE_STORAGE_DELETION_SQL = `
INSERT INTO "storage_deletion_outbox" ("id", "organisation_id", "object_key", "status", "next_retry_at")
VALUES ($1::uuid, $2::uuid, $3, 'PENDING', NOW())
ON CONFLICT ("object_key") WHERE "status" IN ('PENDING', 'PROCESSING') DO NOTHING
`.trim();

/**
 * Shared idempotent helper to enqueue an object deletion into StorageDeletionOutbox.
 * Validates the object key and enforces organisation ownership before inserting,
 * relying on partial unique index uq_active_storage_deletion_object_key to prevent
 * duplicate active (PENDING/PROCESSING) jobs for the same key.
 */
export async function enqueueStorageDeletion(
  executor: StorageOutboxSqlExecutor,
  organisationId: string,
  objectKey: string,
): Promise<boolean> {
  const validatedKey = validateAppObjectKey(objectKey, organisationId);
  const id = crypto.randomUUID();
  const inserted = await executor.$executeRawUnsafe(
    ENQUEUE_STORAGE_DELETION_SQL,
    id,
    organisationId,
    validatedKey,
  );
  return inserted > 0;
}
