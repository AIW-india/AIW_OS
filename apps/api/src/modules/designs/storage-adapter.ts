import path from 'node:path';
import { buildAppObjectKey, validateAppObjectKey, type GetObjectStreamResult } from '@aiw/storage';
import { storageService } from '../../common/storage/storage.service.js';

export interface StorageFile {
  originalName: string;
  mimeType: string;
  size: number;
  buffer?: Buffer;
}

export interface StoredFileResult {
  fileUrl: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  storedFileName: string;
  objectKey: string;
}

export interface StorageAdapter {
  saveFile(organisationId: string, file: StorageFile): Promise<StoredFileResult>;
  getObjectStream(organisationId: string, storedFileName: string): Promise<GetObjectStreamResult>;
}

/**
 * Unified Design Storage Adapter delegating to @aiw/storage (Local or Supabase S3)
 * while preserving legacy /api/v1/designs/files/download/<orgId>/<storedFileName> URLs.
 */
export class UnifiedDesignStorageAdapter implements StorageAdapter {
  async saveFile(organisationId: string, file: StorageFile): Promise<StoredFileResult> {
    const objectKey = buildAppObjectKey('designs', organisationId, file.originalName);
    const storedFileName = path.basename(objectKey);

    await storageService.putObject({
      key: objectKey,
      body: file.buffer ?? Buffer.alloc(0),
      contentType: file.mimeType || 'application/octet-stream',
      contentLength: file.size,
    });

    const fileUrl = `/api/v1/designs/files/download/${organisationId}/${storedFileName}`;

    return {
      fileUrl,
      fileName: file.originalName,
      fileSize: file.size,
      mimeType: file.mimeType,
      storedFileName,
      objectKey,
    };
  }

  async getObjectStream(
    organisationId: string,
    storedFileName: string,
  ): Promise<GetObjectStreamResult> {
    const safeFileName = path.basename(storedFileName);
    const objectKey = validateAppObjectKey(
      `designs/${organisationId}/${safeFileName}`,
      organisationId,
    );
    return storageService.getObjectStream(objectKey);
  }
}

export const defaultStorageAdapter = new UnifiedDesignStorageAdapter();
