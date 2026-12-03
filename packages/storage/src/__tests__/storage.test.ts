import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PassThrough, Readable } from 'node:stream';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  buildAppObjectKey,
  buildSmokeTestKey,
  createStorageAdapter,
  LocalObjectStorageAdapter,
  MULTIPART_THRESHOLD_BYTES,
  StorageObjectNotFoundError,
  StorageOperationError,
  StorageValidationError,
  SupabaseS3StorageAdapter,
  validateAppObjectKey,
  validateSmokeTestKey,
} from '../index.js';

const ORG_A = '6ec9aabc-1f42-4bbc-94fb-bf620bee2e2d';
const ORG_B = '11111111-2222-3333-4444-555555555555';

async function streamToBuffer(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

describe('@aiw/storage — Key Validation & Namespace Isolation', () => {
  it('accepts valid organisation-prefixed application keys and enforces org isolation', () => {
    const key = buildAppObjectKey('designs', ORG_A, 'floorplan.PDF');
    expect(key).toMatch(new RegExp(`^designs/${ORG_A}/[0-9a-f-]+\\.pdf$`));
    expect(validateAppObjectKey(key, ORG_A)).toBe(key);
    expect(() => validateAppObjectKey(key, ORG_B)).toThrow(StorageValidationError);
  });

  it('rejects malformed organisation UUIDs in validateAppObjectKey and buildAppObjectKey', () => {
    const validKey = buildAppObjectKey('designs', ORG_A, 'drawing.pdf');
    expect(() => validateAppObjectKey(validKey, 'not-a-uuid')).toThrow(StorageValidationError);
    expect(() => buildAppObjectKey('designs', 'bad-org-id', 'drawing.pdf')).toThrow(
      StorageValidationError,
    );
    expect(() => validateAppObjectKey('designs/12345/drawing.pdf')).toThrow(StorageValidationError);
  });

  it('rejects path traversal, leading slash, backslashes, null bytes, and unprefixed keys', () => {
    const badKeys = [
      '',
      '../secret.txt',
      `designs/${ORG_A}/../other.pdf`,
      `/designs/${ORG_A}/file.pdf`,
      `designs\\${ORG_A}\\file.pdf`,
      `designs/${ORG_A}/file\0.pdf`,
      `designs/${ORG_A}/.`,
      `designs/${ORG_A}/..`,
      'designs/not-a-uuid/file.pdf',
      `unknown/${ORG_A}/file.pdf`,
    ];
    for (const bad of badKeys) {
      expect(() => validateAppObjectKey(bad)).toThrow(StorageValidationError);
    }
  });

  it('keeps _ci-smoke/ isolated from application keys and vice versa', () => {
    const smokeKey = buildSmokeTestKey(ORG_A, 'smoke.txt');
    expect(validateSmokeTestKey(smokeKey)).toBe(smokeKey);
    expect(() => validateAppObjectKey(smokeKey)).toThrow(StorageValidationError);

    const appKey = buildAppObjectKey('attendance-selfies', ORG_A, 'selfie.jpg');
    expect(() => validateSmokeTestKey(appKey)).toThrow(StorageValidationError);
  });
});

describe('@aiw/storage — LocalObjectStorageAdapter', () => {
  let tempDir: string;
  let rootDir: string;
  let outsideDir: string;
  let adapter: LocalObjectStorageAdapter;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'aiw-storage-test-'));
    rootDir = path.join(tempDir, 'root');
    outsideDir = path.join(tempDir, 'outside');
    await fs.mkdir(rootDir, { recursive: true });
    await fs.mkdir(outsideDir, { recursive: true });
    adapter = new LocalObjectStorageAdapter({ rootDir });
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('rejects whitespace-only STORAGE_LOCAL_ROOT and negative contentLength', async () => {
    expect(() => new LocalObjectStorageAdapter({ rootDir: '   ' })).toThrow(StorageValidationError);
    const key = buildAppObjectKey('designs', ORG_A, 'test.pdf');
    await expect(
      adapter.putObject({
        key,
        body: Buffer.from('x'),
        contentType: 'application/pdf',
        contentLength: -1,
      }),
    ).rejects.toThrow(StorageValidationError);
  });

  it('uploads Buffer and Readable stream, heads, streams back, copies, and idempotently deletes', async () => {
    const key = buildAppObjectKey('attendance-selfies', ORG_A, 'checkin.jpg');
    const payload = Buffer.from('selfie-binary-content');

    const meta = await adapter.putObject({
      key,
      body: payload,
      contentType: 'image/jpeg',
    });
    expect(meta.contentLength).toBe(payload.length);
    expect(await adapter.exists(key)).toBe(true);

    const head = await adapter.headObject(key);
    expect(head?.contentLength).toBe(payload.length);

    const dl = await adapter.getObjectStream(key);
    expect((await streamToBuffer(dl.stream)).equals(payload)).toBe(true);

    const streamKey = buildAppObjectKey('attendance-reports', ORG_A, 'report.csv');
    const csvPayload = Buffer.from('Date,Hours\n2026-12-01,8.00\n');
    await adapter.putObject({
      key: streamKey,
      body: Readable.from(csvPayload),
      contentType: 'text/csv',
    });
    const copyKey = buildAppObjectKey('projects', ORG_A, 'copy.csv');
    await adapter.copyObject(streamKey, copyKey);
    expect(await adapter.exists(copyKey)).toBe(true);

    await adapter.deleteObject(key);
    await adapter.deleteObject(key); // Idempotent second delete
    expect(await adapter.exists(key)).toBe(false);
    expect(await adapter.headObject(key)).toBeNull();
  });

  it('replaces existing object atomically on Readable stream success and preserves original on mid-stream failure', async () => {
    const key = buildAppObjectKey('designs', ORG_A, 'atomic.pdf');
    const original = Buffer.from('original-valid-content');
    await adapter.putObject({ key, body: original, contentType: 'application/pdf' });

    // Failing stream mid-transfer
    const failingStream = new Readable({
      read() {
        this.push(Buffer.from('partial-corrupt'));
        this.destroy(new Error('Network interrupted mid-stream'));
      },
    });

    await expect(
      adapter.putObject({ key, body: failingStream, contentType: 'application/pdf' }),
    ).rejects.toThrow('Network interrupted mid-stream');

    // Original content must remain intact and no .tmp files left behind
    const dl = await adapter.getObjectStream(key);
    expect((await streamToBuffer(dl.stream)).equals(original)).toBe(true);
    const parentFiles = await fs.readdir(path.join(rootDir, 'designs', ORG_A));
    expect(parentFiles.some((f) => f.endsWith('.tmp'))).toBe(false);

    // Successful stream replacement
    const replacement = Buffer.from('updated-valid-content');
    await adapter.putObject({
      key,
      body: Readable.from(replacement),
      contentType: 'application/pdf',
    });
    const dl2 = await adapter.getObjectStream(key);
    expect((await streamToBuffer(dl2.stream)).equals(replacement)).toBe(true);
  });

  it('prevents reads, writes, heads, and deletes through symlinked directories pointing outside STORAGE_LOCAL_ROOT', async () => {
    const outsideSecret = path.join(outsideDir, 'secret.txt');
    await fs.writeFile(outsideSecret, 'top-secret-outside-root');

    await fs.mkdir(path.join(rootDir, 'designs'), { recursive: true });
    const symlinkOrgDir = path.join(rootDir, 'designs', ORG_A);
    // Directory junction works on Windows without admin privileges and is a symlink on POSIX
    await fs.symlink(outsideDir, symlinkOrgDir, process.platform === 'win32' ? 'junction' : 'dir');

    const escapedKey = `designs/${ORG_A}/secret.txt`;
    await expect(adapter.getObjectStream(escapedKey)).rejects.toThrow(StorageValidationError);
    await expect(adapter.headObject(escapedKey)).rejects.toThrow(StorageValidationError);
    await expect(
      adapter.putObject({
        key: escapedKey,
        body: Buffer.from('overwrite'),
        contentType: 'text/plain',
      }),
    ).rejects.toThrow(StorageValidationError);
    await expect(adapter.deleteObject(escapedKey)).rejects.toThrow(StorageValidationError);

    // Outside secret must remain completely untouched
    expect(await fs.readFile(outsideSecret, 'utf8')).toBe('top-secret-outside-root');
  });

  it('throws StorageObjectNotFoundError for missing object stream or copy source', async () => {
    const missingKey = `designs/${ORG_A}/missing.pdf`;
    await expect(adapter.getObjectStream(missingKey)).rejects.toThrow(StorageObjectNotFoundError);
    await expect(adapter.copyObject(missingKey, `designs/${ORG_A}/dest.pdf`)).rejects.toThrow(
      StorageObjectNotFoundError,
    );
  });

  it('rejects _ci-smoke keys in app mode and allows them in smoke mode', async () => {
    const smokeKey = buildSmokeTestKey(ORG_A, 'test.txt');
    await expect(
      adapter.putObject({ key: smokeKey, body: Buffer.from('x'), contentType: 'text/plain' }),
    ).rejects.toThrow(StorageValidationError);

    const smokeAdapter = new LocalObjectStorageAdapter({ rootDir, keyMode: 'smoke' });
    await smokeAdapter.putObject({
      key: smokeKey,
      body: Buffer.from('smoke-ok'),
      contentType: 'text/plain',
    });
    expect(await smokeAdapter.exists(smokeKey)).toBe(true);
  });
});

describe('@aiw/storage — SupabaseS3StorageAdapter & Factory Validation', () => {
  const validS3Config = {
    provider: 's3' as const,
    bucket: 'aiw-os-files',
    region: 'ap-south-1',
    endpoint: 'https://example-ref.storage.supabase.co/storage/v1/s3',
    accessKeyId: 'AKIA_SECRET_KEY_ID_VALUE',
    secretAccessKey: 'SUPER_SECRET_ACCESS_KEY_VALUE',
  };

  function createSpyClient() {
    return new S3Client({
      forcePathStyle: true,
      region: validS3Config.region,
      endpoint: validS3Config.endpoint,
      credentials: {
        accessKeyId: validS3Config.accessKeyId,
        secretAccessKey: validS3Config.secretAccessKey,
      },
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }

  it('configures S3Client with forcePathStyle and WHEN_REQUIRED checksums', async () => {
    const adapter = new SupabaseS3StorageAdapter(validS3Config);
    const client = (adapter as unknown as { client: S3Client }).client;
    expect(client.config.forcePathStyle).toBe(true);
    expect(await client.config.region()).toBe('ap-south-1');
    expect(await client.config.requestChecksumCalculation()).toBe('WHEN_REQUIRED');
    expect(await client.config.responseChecksumValidation()).toBe('WHEN_REQUIRED');
  });

  it('strictly validates S3 configuration and never falls back to local on invalid S3 config', () => {
    expect(() =>
      createStorageAdapter({
        provider: 's3',
        bucket: 'aiw-os-files',
        region: 'ap-south-1',
        endpoint: 'https://example-ref.storage.supabase.co',
        accessKeyId: 'ak',
        secretAccessKey: 'sk',
      }),
    ).toThrow(StorageValidationError);

    expect(() =>
      createStorageAdapter({
        provider: 's3',
        bucket: '',
        region: 'ap-south-1',
        endpoint: validS3Config.endpoint,
        accessKeyId: 'ak',
        secretAccessKey: 'sk',
      }),
    ).toThrow(StorageValidationError);

    const local = createStorageAdapter({ provider: 'local' });
    expect(local).toBeInstanceOf(LocalObjectStorageAdapter);
  });

  it('rejects negative contentLength on SupabaseS3StorageAdapter', async () => {
    const adapter = new SupabaseS3StorageAdapter(validS3Config);
    await expect(
      adapter.putObject({
        key: buildAppObjectKey('designs', ORG_A, 'bad.pdf'),
        body: Buffer.from('abc'),
        contentType: 'application/pdf',
        contentLength: -10,
      }),
    ).rejects.toThrow(StorageValidationError);
  });

  it('uses PutObjectCommand for < 5 MB objects, handles empty GetObject body, stream errors, and idempotent delete', async () => {
    const failingDownloadStream = new Readable({
      read() {
        this.destroy(new Error('S3 download stream interrupted'));
      },
    });
    let downloadCall = 0;

    const sendMock = vi.fn(async (cmd: unknown) => {
      if (cmd instanceof PutObjectCommand) return { ETag: '"etag-1"' };
      if (cmd instanceof HeadObjectCommand) {
        return { ContentLength: 5, ContentType: 'image/jpeg', ETag: '"etag-1"' };
      }
      if (cmd instanceof GetObjectCommand) {
        downloadCall += 1;
        if (downloadCall === 1) {
          return {
            Body: Readable.from(Buffer.from('hello')),
            ContentLength: 5,
            ContentType: 'image/jpeg',
          };
        }
        if (downloadCall === 2) {
          return { Body: undefined };
        }
        return { Body: failingDownloadStream };
      }
      if (cmd instanceof CopyObjectCommand) return {};
      if (cmd instanceof DeleteObjectCommand) {
        const err = new Error('NoSuchKey');
        (err as { name: string }).name = 'NoSuchKey';
        throw err;
      }
      return {};
    });

    const adapter = new SupabaseS3StorageAdapter({
      ...validS3Config,
      client: { send: sendMock } as unknown as S3Client,
    });

    const key = buildAppObjectKey('attendance-selfies', ORG_A, 'face.jpg');
    const uploaded = await adapter.putObject({
      key,
      body: Buffer.from('hello'),
      contentType: 'image/jpeg',
    });
    expect(uploaded.etag).toBe('"etag-1"');
    expect(sendMock.mock.calls[0][0]).toBeInstanceOf(PutObjectCommand);

    const dl = await adapter.getObjectStream(key);
    expect((await streamToBuffer(dl.stream)).toString()).toBe('hello');

    await expect(adapter.getObjectStream(key)).rejects.toThrow(StorageObjectNotFoundError);

    const badDl = await adapter.getObjectStream(key);
    await expect(streamToBuffer(badDl.stream)).rejects.toThrow('S3 download stream interrupted');

    expect(await adapter.exists(key)).toBe(true);
    await adapter.copyObject(key, buildAppObjectKey('designs', ORG_A, 'copied.jpg'));
    await expect(adapter.deleteObject(key)).resolves.toBeUndefined();
  });

  it('uses multipart Upload for > 5 MB and unknown-length streams, and survives transient headObject failure', async () => {
    const commandsSeen: string[] = [];
    const realClient = createSpyClient();

    vi.spyOn(realClient, 'send').mockImplementation((async (cmd: {
      constructor: { name: string };
    }) => {
      commandsSeen.push(cmd.constructor.name);
      if (cmd.constructor.name === 'CreateMultipartUploadCommand') return { UploadId: 'u-1' };
      if (cmd.constructor.name === 'UploadPartCommand') return { ETag: '"part-1"' };
      if (cmd.constructor.name === 'CompleteMultipartUploadCommand') return { ETag: '"mp-etag"' };
      if (cmd.constructor.name === 'HeadObjectCommand') {
        throw new Error('Transient HeadObject 503');
      }
      return {};
    }) as never);

    const adapter = new SupabaseS3StorageAdapter({
      ...validS3Config,
      client: realClient,
    });

    // > 5 MB Buffer multipart upload + transient headObject fallback
    const bigSize = MULTIPART_THRESHOLD_BYTES + 1024;
    const key = buildAppObjectKey('designs', ORG_A, 'model.blend');
    const res = await adapter.putObject({
      key,
      body: Buffer.alloc(bigSize, 1),
      contentType: 'application/octet-stream',
    });
    expect(res.contentLength).toBe(bigSize);
    expect(commandsSeen).toContain('CreateMultipartUploadCommand');
    expect(commandsSeen).toContain('UploadPartCommand');
    expect(commandsSeen).toContain('CompleteMultipartUploadCommand');

    // Unknown-length stream upload measures exact transferred bytes even when headObject fails
    const unknownStreamPayload = Buffer.from('unknown-length-stream-data-12345');
    const pass = new PassThrough();
    const unknownKey = buildAppObjectKey('designs', ORG_A, 'stream.pdf');
    const streamUploadPromise = adapter.putObject({
      key: unknownKey,
      body: pass,
      contentType: 'application/pdf',
    });
    pass.end(unknownStreamPayload);
    const unknownRes = await streamUploadPromise;
    expect(unknownRes.contentLength).toBe(unknownStreamPayload.length);
  });

  it('aborts multipart upload on part failure and redacts credentials/auth tokens from StorageOperationError', async () => {
    const commandsSeen: string[] = [];
    const realClient = createSpyClient();

    vi.spyOn(realClient, 'send').mockImplementation((async (cmd: {
      constructor: { name: string };
    }) => {
      commandsSeen.push(cmd.constructor.name);
      if (cmd.constructor.name === 'CreateMultipartUploadCommand') return { UploadId: 'u-abort' };
      if (cmd.constructor.name === 'UploadPartCommand') {
        const err = new Error(
          `Upload failed at https://secret-endpoint.storage.supabase.co/storage/v1/s3?X-Amz-Credential=abc&X-Amz-Signature=xyz using ${validS3Config.accessKeyId} and ${validS3Config.secretAccessKey}`,
        );
        (err as { name: string }).name = 'NetworkingError';
        throw err;
      }
      if (cmd.constructor.name === 'AbortMultipartUploadCommand') return {};
      return {};
    }) as never);

    const adapter = new SupabaseS3StorageAdapter({
      ...validS3Config,
      client: realClient,
    });

    const key = buildAppObjectKey('designs', ORG_A, 'abort.blend');
    let caught: unknown;
    try {
      await adapter.putObject({
        key,
        body: Buffer.alloc(MULTIPART_THRESHOLD_BYTES + 1024, 2),
        contentType: 'application/octet-stream',
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(StorageOperationError);
    const msg = (caught as Error).message;
    expect(msg).not.toContain(validS3Config.accessKeyId);
    expect(msg).not.toContain(validS3Config.secretAccessKey);
    expect(msg).not.toContain('secret-endpoint.storage.supabase.co');
    expect(commandsSeen).toContain('AbortMultipartUploadCommand');

    // Direct error redaction check for query/header parameters without URL prefix
    const errClient = {
      send: vi.fn(async () => {
        throw new Error(
          `Auth rejected: Credential=${validS3Config.accessKeyId}/20261202/ap-south-1/s3/aws4_request Signature=deadbeef1234 secret=${validS3Config.secretAccessKey}`,
        );
      }),
    } as unknown as S3Client;
    const errAdapter = new SupabaseS3StorageAdapter({ ...validS3Config, client: errClient });
    let errMsg = '';
    try {
      await errAdapter.headObject(key);
    } catch (e) {
      errMsg = (e as Error).message;
    }
    expect(errMsg).not.toContain(validS3Config.accessKeyId);
    expect(errMsg).not.toContain(validS3Config.secretAccessKey);
    expect(errMsg).not.toContain('deadbeef1234');
  });
});
