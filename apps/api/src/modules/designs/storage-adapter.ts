import path from 'path';
import fs from 'fs';
import crypto from 'crypto';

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
}

export interface StorageAdapter {
  saveFile(
    organisationId: string,
    file: StorageFile,
  ): Promise<StoredFileResult>;
  getFilePath(organisationId: string, storedFileName: string): string | null;
}

/**
 * Local Disk Storage Adapter for development and staging environments.
 * Stores files securely under a private uploads folder and generates safe access endpoints.
 */
export class LocalStorageAdapter implements StorageAdapter {
  private baseDir: string;

  constructor() {
    this.baseDir = path.resolve(process.cwd(), 'uploads', 'designs');
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
  }

  async saveFile(organisationId: string, file: StorageFile): Promise<StoredFileResult> {
    const orgFolder = path.join(this.baseDir, organisationId);
    if (!fs.existsSync(orgFolder)) {
      fs.mkdirSync(orgFolder, { recursive: true });
    }

    const ext = path.extname(file.originalName) || '.dat';
    const randomName = `${crypto.randomBytes(16).toString('hex')}${ext}`;
    const filePath = path.join(orgFolder, randomName);

    if (file.buffer) {
      await fs.promises.writeFile(filePath, file.buffer);
    }

    const fileUrl = `/api/v1/designs/files/download/${organisationId}/${randomName}`;

    return {
      fileUrl,
      fileName: file.originalName,
      fileSize: file.size,
      mimeType: file.mimeType,
      storedFileName: randomName,
    };
  }

  getFilePath(organisationId: string, storedFileName: string): string | null {
    // Sanitize to prevent path traversal
    const safeFileName = path.basename(storedFileName);
    const filePath = path.join(this.baseDir, organisationId, safeFileName);
    if (fs.existsSync(filePath)) {
      return filePath;
    }
    return null;
  }
}

export const defaultStorageAdapter = new LocalStorageAdapter();
