import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { validateObjectKey } from './keys.js';
import {
  StorageObjectNotFoundError,
  StorageValidationError,
  type GetObjectStreamResult,
  type KeyValidationMode,
  type ObjectMetadata,
  type ObjectStorageAdapter,
  type PutObjectInput,
} from './types.js';

export interface LocalObjectStorageOptions {
  rootDir: string;
  keyMode?: KeyValidationMode;
}

const NOFOLLOW_FLAG = typeof fs.constants.O_NOFOLLOW === 'number' ? fs.constants.O_NOFOLLOW : 0;

export class LocalObjectStorageAdapter implements ObjectStorageAdapter {
  private readonly rootDir: string;
  private readonly keyMode: KeyValidationMode;

  constructor(options: LocalObjectStorageOptions) {
    if (!options.rootDir || !options.rootDir.trim()) {
      throw new StorageValidationError('STORAGE_LOCAL_ROOT must be a non-empty path.');
    }
    this.rootDir = path.resolve(options.rootDir.trim());
    this.keyMode = options.keyMode ?? 'app';
  }

  private resolveLexicalPath(key: string): { validatedKey: string; filePath: string } {
    const validatedKey = validateObjectKey(key, this.keyMode);
    const filePath = path.resolve(this.rootDir, ...validatedKey.split('/'));
    const rootPrefix = this.rootDir.endsWith(path.sep)
      ? this.rootDir
      : `${this.rootDir}${path.sep}`;
    if (!filePath.startsWith(rootPrefix)) {
      throw new StorageValidationError('Resolved path escapes local storage root.');
    }
    return { validatedKey, filePath };
  }

  private async ensureCanonicalRoot(createIfMissing: boolean): Promise<string | null> {
    try {
      const rootLstat = await fsp.lstat(this.rootDir);
      if (rootLstat.isSymbolicLink()) {
        throw new StorageValidationError('STORAGE_LOCAL_ROOT cannot be a symbolic link.');
      }
      if (!rootLstat.isDirectory()) {
        throw new StorageValidationError('STORAGE_LOCAL_ROOT must be a directory.');
      }
      return await fsp.realpath(this.rootDir);
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
        if (!createIfMissing) return null;
        await fsp.mkdir(this.rootDir, { recursive: true });
        return await fsp.realpath(this.rootDir);
      }
      throw err;
    }
  }

  private async assertSafeExistingSegments(
    validatedKey: string,
    createMissingDirs: boolean,
  ): Promise<{ filePath: string; canonicalRoot: string | null }> {
    const { filePath } = this.resolveLexicalPath(validatedKey);
    const canonicalRoot = await this.ensureCanonicalRoot(createMissingDirs);
    if (!canonicalRoot) {
      return { filePath, canonicalRoot: null };
    }

    const canonicalPrefix = canonicalRoot.endsWith(path.sep)
      ? canonicalRoot
      : `${canonicalRoot}${path.sep}`;
    const segments = validatedKey.split('/');
    let current = this.rootDir;

    for (let i = 0; i < segments.length; i += 1) {
      current = path.join(current, segments[i]);
      const isFileSegment = i === segments.length - 1;

      try {
        const stat = await fsp.lstat(current);
        if (stat.isSymbolicLink()) {
          throw new StorageValidationError('Symlink traversal is forbidden in local storage.');
        }
        if (!isFileSegment && !stat.isDirectory()) {
          throw new StorageValidationError('Expected directory segment in storage path.');
        }
        const realCurrent = await fsp.realpath(current);
        if (!realCurrent.startsWith(canonicalPrefix)) {
          throw new StorageValidationError('Canonical path escapes local storage root.');
        }
      } catch (err) {
        if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
          if (!isFileSegment && createMissingDirs) {
            await fsp.mkdir(current);
            const createdReal = await fsp.realpath(current);
            if (!createdReal.startsWith(canonicalPrefix)) {
              throw new StorageValidationError('Created path escapes local storage root.');
            }
            continue;
          }
          return { filePath, canonicalRoot };
        }
        throw err;
      }
    }

    return { filePath, canonicalRoot };
  }

  async putObject(input: PutObjectInput): Promise<ObjectMetadata> {
    if (
      input.contentLength !== undefined &&
      (!Number.isFinite(input.contentLength) || input.contentLength < 0)
    ) {
      throw new StorageValidationError('contentLength must be a non-negative finite number.');
    }

    const { filePath } = await this.assertSafeExistingSegments(input.key, true);
    const tmpPath = `${filePath}.${crypto.randomUUID()}.tmp`;
    let handle: fsp.FileHandle | null = null;

    try {
      handle = await fsp.open(
        tmpPath,
        fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | NOFOLLOW_FLAG,
        0o600,
      );

      if (Buffer.isBuffer(input.body)) {
        await handle.writeFile(input.body);
        await handle.close();
        handle = null;
      } else if (input.body instanceof Readable) {
        const writeStream = handle.createWriteStream({ autoClose: true });
        handle = null; // Owned by createWriteStream autoClose
        await pipeline(input.body, writeStream);
      } else {
        throw new StorageValidationError('Unsupported object body type.');
      }

      // Re-verify destination is not a symlink right before atomic rename
      try {
        const targetStat = await fsp.lstat(filePath);
        if (targetStat.isSymbolicLink()) {
          throw new StorageValidationError('Symlink traversal is forbidden at target object.');
        }
      } catch (err) {
        if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
          throw err;
        }
      }

      await fsp.rename(tmpPath, filePath);
      const finalStat = await fsp.lstat(filePath);
      return {
        key: input.key,
        contentLength: finalStat.size,
        contentType: input.contentType,
        lastModified: finalStat.mtime,
      };
    } catch (err) {
      if (handle) {
        await handle.close().catch(() => {});
      }
      await fsp.unlink(tmpPath).catch(() => {});
      throw err;
    }
  }

  async getObjectStream(key: string): Promise<GetObjectStreamResult> {
    const { filePath, canonicalRoot } = await this.assertSafeExistingSegments(key, false);
    if (!canonicalRoot) {
      throw new StorageObjectNotFoundError(key);
    }

    let handle: fsp.FileHandle | null = null;
    try {
      handle = await fsp.open(filePath, fs.constants.O_RDONLY | NOFOLLOW_FLAG);
      const stat = await handle.stat();
      if (!stat.isFile()) {
        await handle.close();
        throw new StorageObjectNotFoundError(key);
      }
      // On platforms where O_NOFOLLOW is 0 (e.g. Windows), verify lstat after open
      const lstat = await fsp.lstat(filePath);
      if (lstat.isSymbolicLink()) {
        await handle.close();
        throw new StorageValidationError('Symlink traversal is forbidden in local storage.');
      }
      return {
        stream: handle.createReadStream({ autoClose: true }),
        contentLength: stat.size,
        lastModified: stat.mtime,
      };
    } catch (err) {
      if (handle) {
        await handle.close().catch(() => {});
      }
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === 'ENOENT') {
        throw new StorageObjectNotFoundError(key);
      }
      if (code === 'ELOOP') {
        throw new StorageValidationError('Symlink traversal is forbidden in local storage.');
      }
      throw err;
    }
  }

  async deleteObject(key: string): Promise<void> {
    const { filePath, canonicalRoot } = await this.assertSafeExistingSegments(key, false);
    if (!canonicalRoot) return;
    try {
      const lstat = await fsp.lstat(filePath);
      if (lstat.isSymbolicLink()) {
        throw new StorageValidationError('Symlink traversal is forbidden in local storage.');
      }
      await fsp.unlink(filePath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
        return; // Idempotent delete
      }
      throw err;
    }
  }

  async headObject(key: string): Promise<ObjectMetadata | null> {
    const { filePath, canonicalRoot } = await this.assertSafeExistingSegments(key, false);
    if (!canonicalRoot) return null;
    try {
      const lstat = await fsp.lstat(filePath);
      if (lstat.isSymbolicLink()) {
        throw new StorageValidationError('Symlink traversal is forbidden in local storage.');
      }
      if (!lstat.isFile()) return null;
      return {
        key,
        contentLength: lstat.size,
        lastModified: lstat.mtime,
      };
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
        return null;
      }
      throw err;
    }
  }

  async exists(key: string): Promise<boolean> {
    return (await this.headObject(key)) !== null;
  }

  async copyObject(sourceKey: string, destinationKey: string): Promise<void> {
    const source = await this.getObjectStream(sourceKey);
    try {
      await this.putObject({
        key: destinationKey,
        body: source.stream,
        contentType: 'application/octet-stream',
        contentLength: source.contentLength,
      });
    } catch (err) {
      source.stream.destroy();
      throw err;
    }
  }
}
