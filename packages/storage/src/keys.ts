import crypto from 'node:crypto';
import path from 'node:path';
import {
  STORAGE_CATEGORIES,
  StorageValidationError,
  type KeyValidationMode,
  type StorageCategory,
} from './types.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const APP_OBJECT_KEY_REGEX =
  /^(designs|attendance-selfies|attendance-reports|projects|site-visits|procurement|expenses)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[A-Za-z0-9._-]+$/i;
const SMOKE_OBJECT_KEY_REGEX =
  /^_ci-smoke\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[A-Za-z0-9._-]+$/i;

function assertSafeKeyCharacters(key: string): void {
  if (!key || typeof key !== 'string') {
    throw new StorageValidationError('Object key must be a non-empty string.');
  }
  if (key.includes('\0') || key.includes('\\') || key.startsWith('/') || key.includes('..')) {
    throw new StorageValidationError(
      'Invalid object key: path traversal characters are forbidden.',
    );
  }
  const fileName = key.split('/').pop();
  if (!fileName || fileName === '.' || fileName === '..') {
    throw new StorageValidationError('Invalid object key: invalid filename segment.');
  }
}

export function validateAppObjectKey(key: string, expectedOrganisationId?: string): string {
  assertSafeKeyCharacters(key);
  if (!APP_OBJECT_KEY_REGEX.test(key)) {
    throw new StorageValidationError(
      'Invalid application object key: must match <category>/<organisationId>/<filename>.',
    );
  }
  if (expectedOrganisationId !== undefined) {
    if (!UUID_REGEX.test(expectedOrganisationId)) {
      throw new StorageValidationError('Invalid expected organisationId UUID.');
    }
    const orgSegment = key.split('/')[1];
    if (orgSegment.toLowerCase() !== expectedOrganisationId.toLowerCase()) {
      throw new StorageValidationError(
        'Tenant isolation violation: object key does not belong to the expected organisation.',
      );
    }
  }
  return key;
}

export function validateSmokeTestKey(key: string): string {
  assertSafeKeyCharacters(key);
  if (!SMOKE_OBJECT_KEY_REGEX.test(key)) {
    throw new StorageValidationError(
      'Invalid smoke-test object key: must strictly match _ci-smoke/<uuid>/<filename>.',
    );
  }
  return key;
}

export function validateObjectKey(
  key: string,
  mode: KeyValidationMode = 'app',
  expectedOrganisationId?: string,
): string {
  return mode === 'smoke'
    ? validateSmokeTestKey(key)
    : validateAppObjectKey(key, expectedOrganisationId);
}

export function buildAppObjectKey(
  category: StorageCategory,
  organisationId: string,
  originalFileName?: string,
  explicitFileName?: string,
): string {
  if (!STORAGE_CATEGORIES.includes(category)) {
    throw new StorageValidationError(`Unsupported storage category: ${String(category)}`);
  }
  if (!UUID_REGEX.test(organisationId)) {
    throw new StorageValidationError('organisationId must be a valid UUID.');
  }
  const ext = originalFileName ? path.extname(path.basename(originalFileName)) : '';
  const safeExt = /^[A-Za-z0-9.]{0,16}$/.test(ext) ? ext.toLowerCase() : '';
  const fileName = explicitFileName
    ? path.basename(explicitFileName)
    : `${crypto.randomUUID()}${safeExt}`;
  return validateAppObjectKey(`${category}/${organisationId}/${fileName}`, organisationId);
}

export function buildSmokeTestKey(runId: string, fileName: string): string {
  if (!UUID_REGEX.test(runId)) {
    throw new StorageValidationError('Smoke test runId must be a valid UUID.');
  }
  const safeName = path.basename(fileName);
  return validateSmokeTestKey(`_ci-smoke/${runId}/${safeName}`);
}
