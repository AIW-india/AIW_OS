import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { enqueueStorageDeletion, StorageObjectNotFoundError } from '@aiw/storage';
import { createApp } from '../app.js';
import {
  ensureBaselinePermissions,
  provisionOrganisationSuperAdminRole,
  seedOrganisationRoleTemplates,
} from '../common/rbac/permissions-catalog.js';
import { storageService } from '../common/storage/storage.service.js';
import { prisma } from '../database/prisma.js';

function cookieHeaderFromSetCookie(raw: string | string[] | undefined): string {
  const arr = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return arr.map((c) => c.split(';')[0]).join('; ');
}

describe('Phase A2.2 — API Storage Adapter, Upload Compensation & Deletion Outbox Integration', () => {
  const app = createApp();
  const runId = Date.now().toString(36);

  let orgId: string;
  let otherOrgId: string;
  let adminUserId: string;
  let adminCookie: string;
  let otherAdminCookie: string;
  let projectId: string;
  let designVersionId: string;
  let uploadedObjectKeys: string[] = [];

  beforeAll(async () => {
    const orgA = await prisma.organisation.create({
      data: { name: `Storage Org A ${runId}`, slug: `st-a-${runId}`, status: 'ACTIVE' },
    });
    orgId = orgA.id;

    const orgB = await prisma.organisation.create({
      data: { name: `Storage Org B ${runId}`, slug: `st-b-${runId}`, status: 'ACTIVE' },
    });
    otherOrgId = orgB.id;

    await ensureBaselinePermissions();
    await seedOrganisationRoleTemplates(orgId);
    await seedOrganisationRoleTemplates(otherOrgId);
    await provisionOrganisationSuperAdminRole(orgId);
    await provisionOrganisationSuperAdminRole(otherOrgId);

    const password = 'Password@123';
    const adminEmail = `st-admin-${runId}@aiw-test.local`;
    const otherEmail = `st-other-${runId}@aiw-test.local`;

    await request(app)
      .post('/api/v1/auth/sign-up/email')
      .send({ email: adminEmail, password, name: 'Storage Admin A' })
      .expect(200);
    await request(app)
      .post('/api/v1/auth/sign-up/email')
      .send({ email: otherEmail, password, name: 'Storage Admin B' })
      .expect(200);

    const adminUser = await prisma.user.findUniqueOrThrow({ where: { email: adminEmail } });
    const otherUser = await prisma.user.findUniqueOrThrow({ where: { email: otherEmail } });
    adminUserId = adminUser.id;

    const roleA = await prisma.role.findFirstOrThrow({
      where: { organisationId: orgId, code: 'ORGANISATION_SUPER_ADMIN' },
    });
    const roleB = await prisma.role.findFirstOrThrow({
      where: { organisationId: otherOrgId, code: 'ORGANISATION_SUPER_ADMIN' },
    });

    await prisma.user.update({
      where: { id: adminUserId },
      data: { organisationId: orgId, status: 'ACTIVE' },
    });
    await prisma.userRole.create({
      data: { organisationId: orgId, userId: adminUserId, roleId: roleA.id },
    });

    await prisma.user.update({
      where: { id: otherUser.id },
      data: { organisationId: otherOrgId, status: 'ACTIVE' },
    });
    await prisma.userRole.create({
      data: { organisationId: otherOrgId, userId: otherUser.id, roleId: roleB.id },
    });

    const loginA = await request(app)
      .post('/api/v1/auth/sign-in/email')
      .send({ email: adminEmail, password })
      .expect(200);
    adminCookie = cookieHeaderFromSetCookie(loginA.headers['set-cookie']);

    const loginB = await request(app)
      .post('/api/v1/auth/sign-in/email')
      .send({ email: otherEmail, password })
      .expect(200);
    otherAdminCookie = cookieHeaderFromSetCookie(loginB.headers['set-cookie']);

    const project = await prisma.project.create({
      data: {
        organisationId: orgId,
        projectNumber: `PRJ-ST-${runId}`,
        name: 'Storage Integration Site',
        projectCategory: 'COMMERCIAL_INTERIOR',
        status: 'IN_PROGRESS',
        createdByUserId: adminUserId,
      },
    });
    projectId = project.id;

    const pkgRes = await request(app)
      .post('/api/v1/designs')
      .set('Cookie', adminCookie)
      .send({
        projectId,
        title: 'Electrical & Lighting Drawings',
        description: 'Storage integration test design package',
        category: 'ELECTRICAL',
        priority: 'HIGH',
      })
      .expect(201);

    designVersionId = pkgRes.body.data.currentVersion.id;
  }, 60000);

  afterAll(async () => {
    vi.restoreAllMocks();
    for (const key of uploadedObjectKeys) {
      await storageService.deleteObject(key).catch(() => {});
    }
    await prisma.storageDeletionOutbox.deleteMany({
      where: { organisationId: { in: [orgId, otherOrgId] } },
    });
    await prisma.pendingSelfieUpload.deleteMany({
      where: { organisationId: { in: [orgId, otherOrgId] } },
    });
    await prisma.designActivity.deleteMany({
      where: { organisationId: { in: [orgId, otherOrgId] } },
    });
    await prisma.designAttachment.deleteMany({
      where: { organisationId: { in: [orgId, otherOrgId] } },
    });
    await prisma.designVersion.deleteMany({
      where: { organisationId: { in: [orgId, otherOrgId] } },
    });
    await prisma.designPackage.deleteMany({
      where: { organisationId: { in: [orgId, otherOrgId] } },
    });
    await prisma.project.deleteMany({ where: { organisationId: { in: [orgId, otherOrgId] } } });
  });

  it('1. Assigns unique UUID storage keys on repeated design uploads without overwrite and streams download cleanly', async () => {
    const payloadA = Buffer.from('%PDF-1.4\nFirst floor plan revision\n%%EOF');
    const payloadB = Buffer.from('%PDF-1.4\nSecond upload same filename\n%%EOF');

    const up1 = await request(app)
      .post('/api/v1/designs/files/upload')
      .set('Cookie', adminCookie)
      .field('designVersionId', designVersionId)
      .field('category', 'DRAWING')
      .attach('file', payloadA, {
        filename: 'Floor Plan (Final).pdf',
        contentType: 'application/pdf',
      })
      .expect(201);

    const up2 = await request(app)
      .post('/api/v1/designs/files/upload')
      .set('Cookie', adminCookie)
      .field('designVersionId', designVersionId)
      .field('category', 'DRAWING')
      .attach('file', payloadB, {
        filename: 'Floor Plan (Final).pdf',
        contentType: 'application/pdf',
      })
      .expect(201);

    const att1 = up1.body.data;
    const att2 = up2.body.data;
    expect(att1.fileName).toBe('Floor Plan (Final).pdf');
    expect(att2.fileName).toBe('Floor Plan (Final).pdf');
    expect(att1.fileUrl).not.toBe(att2.fileUrl);

    const stored1 = path.basename(att1.fileUrl as string);
    const stored2 = path.basename(att2.fileUrl as string);
    const key1 = `designs/${orgId}/${stored1}`;
    const key2 = `designs/${orgId}/${stored2}`;
    uploadedObjectKeys.push(key1, key2);

    // Download first file — original content intact (was NOT overwritten by second upload)
    const dl1 = await request(app).get(att1.fileUrl).set('Cookie', adminCookie).expect(200);
    expect(dl1.headers['content-type']).toContain('application/pdf');
    expect(dl1.headers['content-disposition']).toContain('Floor Plan (Final).pdf');
    expect(Buffer.compare(dl1.body as Buffer, payloadA)).toBe(0);

    // Download second file
    const dl2 = await request(app).get(att2.fileUrl).set('Cookie', adminCookie).expect(200);
    expect(Buffer.compare(dl2.body as Buffer, payloadB)).toBe(0);

    // Cross-tenant download denied
    await request(app).get(att1.fileUrl).set('Cookie', otherAdminCookie).expect(403);
  });

  it('2. Delete attachment atomically enqueues StorageDeletionOutbox once (partial unique index idempotency) and ignores external JSON attachments', async () => {
    const fileBuf = Buffer.from('%PDF-1.4\nDelete outbox test\n%%EOF');
    const up = await request(app)
      .post('/api/v1/designs/files/upload')
      .set('Cookie', adminCookie)
      .field('designVersionId', designVersionId)
      .field('category', 'SPECIFICATION')
      .attach('file', fileBuf, { filename: 'SpecSheet.pdf', contentType: 'application/pdf' })
      .expect(201);

    const storedName = path.basename(up.body.data.fileUrl as string);
    const expectedKey = `designs/${orgId}/${storedName}`;
    uploadedObjectKeys.push(expectedKey);

    await request(app)
      .delete(`/api/v1/designs/files/${up.body.data.id}`)
      .set('Cookie', adminCookie)
      .expect(200);

    const outboxRows = await prisma.storageDeletionOutbox.findMany({
      where: { organisationId: orgId, objectKey: expectedKey },
    });
    expect(outboxRows).toHaveLength(1);
    expect(outboxRows[0].status).toBe('PENDING');

    // Duplicate enqueue while PENDING is a no-op returning false
    const insertedDup = await enqueueStorageDeletion(prisma, orgId, expectedKey);
    expect(insertedDup).toBe(false);

    // Duplicate enqueue while PROCESSING is also a no-op returning false
    await prisma.storageDeletionOutbox.update({
      where: { id: outboxRows[0].id },
      data: {
        status: 'PROCESSING',
        lockedBy: 'test-worker',
        leaseExpiresAt: new Date(Date.now() + 60_000),
      },
    });
    const insertedWhileProcessing = await enqueueStorageDeletion(prisma, orgId, expectedKey);
    expect(insertedWhileProcessing).toBe(false);

    // Once COMPLETED, a subsequent enqueue is allowed again
    await prisma.storageDeletionOutbox.update({
      where: { id: outboxRows[0].id },
      data: { status: 'COMPLETED', completedAt: new Date(), lockedBy: null, leaseExpiresAt: null },
    });
    const insertedAfterCompleted = await enqueueStorageDeletion(prisma, orgId, expectedKey);
    expect(insertedAfterCompleted).toBe(true);

    // JSON-registered external attachment deletion does NOT enqueue storage deletion
    const ext = await request(app)
      .post('/api/v1/designs/files')
      .set('Cookie', adminCookie)
      .send({
        designVersionId,
        fileName: 'External Drawing.pdf',
        fileSize: 1024,
        mimeType: 'application/pdf',
        category: 'DRAWING',
        fileUrl: 'https://example.com/external-drawing.pdf',
      })
      .expect(201);

    const countBefore = await prisma.storageDeletionOutbox.count({
      where: { organisationId: orgId },
    });
    await request(app)
      .delete(`/api/v1/designs/files/${ext.body.data.id}`)
      .set('Cookie', adminCookie)
      .expect(200);
    const countAfter = await prisma.storageDeletionOutbox.count({
      where: { organisationId: orgId },
    });
    expect(countAfter).toBe(countBefore);
  });

  it('3. Design upload DB failure immediately compensates by deleting object, and falls back to outbox when deleteObject fails', async () => {
    const putSpy = vi.spyOn(storageService, 'putObject');
    const txSpy = vi
      .spyOn(prisma, '$transaction')
      .mockRejectedValueOnce(new Error('Simulated DB failure'));

    await request(app)
      .post('/api/v1/designs/files/upload')
      .set('Cookie', adminCookie)
      .field('designVersionId', designVersionId)
      .field('category', 'DRAWING')
      .attach('file', Buffer.from('compensation-1'), {
        filename: 'comp1.bin',
        contentType: 'application/octet-stream',
      })
      .expect(500);

    txSpy.mockRestore();
    const firstKey = putSpy.mock.calls[0][0].key;
    uploadedObjectKeys.push(firstKey);

    // Object must have been deleted synchronously during compensation
    await expect(storageService.getObjectStream(firstKey)).rejects.toThrow(
      StorageObjectNotFoundError,
    );

    // Now simulate BOTH DB failure AND synchronous deleteObject failure -> fallback outbox row created
    putSpy.mockClear();
    const txSpy2 = vi
      .spyOn(prisma, '$transaction')
      .mockRejectedValueOnce(new Error('Simulated DB failure 2'));
    const delSpy = vi
      .spyOn(storageService, 'deleteObject')
      .mockRejectedValueOnce(new Error('Simulated transient S3 delete outage'));

    await request(app)
      .post('/api/v1/designs/files/upload')
      .set('Cookie', adminCookie)
      .field('designVersionId', designVersionId)
      .field('category', 'DRAWING')
      .attach('file', Buffer.from('compensation-2'), {
        filename: 'comp2.bin',
        contentType: 'application/octet-stream',
      })
      .expect(500);

    txSpy2.mockRestore();
    delSpy.mockRestore();

    const secondKey = putSpy.mock.calls[0][0].key;
    uploadedObjectKeys.push(secondKey);
    putSpy.mockRestore();

    const fallbackRows = await prisma.storageDeletionOutbox.findMany({
      where: { organisationId: orgId, objectKey: secondKey, status: 'PENDING' },
    });
    expect(fallbackRows).toHaveLength(1);
  });

  it('4. Organisation hard-delete is blocked by onDelete: Restrict while active outbox jobs remain', async () => {
    const restrictOrg = await prisma.organisation.create({
      data: { name: `Restrict Guard Org ${runId}`, slug: `st-restrict-${runId}`, status: 'ACTIVE' },
    });
    const outboxKey = `designs/${restrictOrg.id}/00000000-0000-4000-8000-000000000099-lock.pdf`;
    await enqueueStorageDeletion(prisma, restrictOrg.id, outboxKey);

    try {
      await expect(prisma.organisation.delete({ where: { id: restrictOrg.id } })).rejects.toThrow(
        /storage_deletion_outbox/i,
      );
    } finally {
      await prisma.storageDeletionOutbox.deleteMany({ where: { organisationId: restrictOrg.id } });
      await prisma.organisation.delete({ where: { id: restrictOrg.id } });
    }
  });
});
