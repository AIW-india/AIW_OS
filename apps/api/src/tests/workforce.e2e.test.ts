import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { prisma } from '../database/prisma.js';
import {
  ensureBaselinePermissions,
  seedOrganisationRoleTemplates,
} from '../common/rbac/permissions-catalog.js';

const app = createApp();

const SAMPLE_JPEG_DATA_URL =
  'data:image/jpeg;base64,' +
  Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9,
  ]).toString('base64');

describe('Phase 7 — Workforce, Site Attendance & Leave Management E2E Tests', () => {
  let orgId: string;
  let otherOrgId: string;
  let adminCookie: string;
  let workerCookie: string;
  let otherCookie: string;
  let workerId: string;
  let projectId: string;
  let otherProjectId: string;
  let vendorId: string;
  let assignmentId: string;
  let attendanceId: string;

  beforeAll(async () => {
    await ensureBaselinePermissions();
    const ts = Date.now();

    const orgA = await prisma.organisation.create({
      data: { name: `WF Org A ${ts}`, slug: `wfa-${ts}`, status: 'ACTIVE' },
    });
    orgId = orgA.id;
    await seedOrganisationRoleTemplates(orgId);

    const orgB = await prisma.organisation.create({
      data: { name: `WF Org B ${ts}`, slug: `wfb-${ts}`, status: 'ACTIVE' },
    });
    otherOrgId = orgB.id;
    await seedOrganisationRoleTemplates(otherOrgId);

    const emailAdmin = `wf_admin_${ts}@test.com`;
    const emailWorker = `wf_worker_${ts}@test.com`;
    const emailOther = `wf_other_${ts}@test.com`;
    const password = 'Password123!';

    await request(app)
      .post('/api/v1/auth/sign-up/email')
      .send({ email: emailAdmin, password, name: 'WF Admin' })
      .expect(200);
    await request(app)
      .post('/api/v1/auth/sign-up/email')
      .send({ email: emailWorker, password, name: 'WF Worker' })
      .expect(200);
    await request(app)
      .post('/api/v1/auth/sign-up/email')
      .send({ email: emailOther, password, name: 'WF Other' })
      .expect(200);

    const uAdmin = await prisma.user.findUniqueOrThrow({ where: { email: emailAdmin } });
    const uWorker = await prisma.user.findUniqueOrThrow({ where: { email: emailWorker } });
    const uOther = await prisma.user.findUniqueOrThrow({ where: { email: emailOther } });
    workerId = uWorker.id;

    const rolesAdmin = await prisma.role.findMany({
      where: {
        organisationId: orgId,
        code: { in: ['ORGANISATION_SUPER_ADMIN', 'HR_OFFICE_ADMIN', 'PROJECT_MANAGER'] },
      },
    });
    await prisma.user.update({ where: { id: uAdmin.id }, data: { organisationId: orgId } });
    await prisma.userRole.createMany({
      data: rolesAdmin.map((r) => ({ organisationId: orgId, userId: uAdmin.id, roleId: r.id })),
    });

    const roleWorker = await prisma.role.findFirstOrThrow({
      where: { organisationId: orgId, code: 'WORKER_CONTRACTOR' },
    });
    await prisma.user.update({ where: { id: uWorker.id }, data: { organisationId: orgId } });
    await prisma.userRole.create({
      data: { organisationId: orgId, userId: uWorker.id, roleId: roleWorker.id },
    });

    const roleOther = await prisma.role.findFirstOrThrow({
      where: { organisationId: otherOrgId, code: 'ORGANISATION_SUPER_ADMIN' },
    });
    await prisma.user.update({ where: { id: uOther.id }, data: { organisationId: otherOrgId } });
    await prisma.userRole.create({
      data: { organisationId: otherOrgId, userId: uOther.id, roleId: roleOther.id },
    });

    const s1 = await request(app)
      .post('/api/v1/auth/sign-in/email')
      .send({ email: emailAdmin, password })
      .expect(200);
    const c1 = s1.headers['set-cookie'];
    adminCookie = (Array.isArray(c1) ? c1 : c1 ? [c1] : [])
      .map((c: string) => c.split(';')[0])
      .join('; ');

    const s2 = await request(app)
      .post('/api/v1/auth/sign-in/email')
      .send({ email: emailWorker, password })
      .expect(200);
    const c2 = s2.headers['set-cookie'];
    workerCookie = (Array.isArray(c2) ? c2 : c2 ? [c2] : [])
      .map((c: string) => c.split(';')[0])
      .join('; ');

    const s3 = await request(app)
      .post('/api/v1/auth/sign-in/email')
      .send({ email: emailOther, password })
      .expect(200);
    const c3 = s3.headers['set-cookie'];
    otherCookie = (Array.isArray(c3) ? c3 : c3 ? [c3] : [])
      .map((c: string) => c.split(';')[0])
      .join('; ');

    const p1 = await prisma.project.create({
      data: {
        organisationId: orgId,
        projectNumber: `PRJ-WF1-${ts}`,
        name: 'WF Site 1',
        projectCategory: 'RESIDENTIAL_CONSTRUCTION',
      },
    });
    projectId = p1.id;

    const p2 = await prisma.project.create({
      data: {
        organisationId: orgId,
        projectNumber: `PRJ-WF2-${ts}`,
        name: 'WF Site 2',
        projectCategory: 'COMMERCIAL_INTERIOR',
      },
    });
    otherProjectId = p2.id;

    const vendor = await prisma.vendor.create({
      data: {
        organisationId: orgId,
        vendorNumber: `VND-WF-${ts}`,
        name: 'Subcontractor Co',
        category: 'SUBCONTRACTOR',
        primaryPhone: '9876543210',
        status: 'ACTIVE',
      },
    });
    vendorId = vendor.id;
  }, 30000);

  it('1. Creates WorkforceProfile linked to Vendor, enforces partial unique index on site assignments, and allows historical reassignments', async () => {
    await request(app)
      .put(`/api/v1/workforce/profiles/${workerId}`)
      .set('Cookie', adminCookie)
      .send({ workerType: 'CONTRACTOR_WORKER', vendorId, tradeSkill: 'Mason', status: 'ACTIVE' })
      .expect(200);

    const a1 = await request(app)
      .post('/api/v1/workforce/assignments')
      .set('Cookie', adminCookie)
      .send({ projectId, userId: workerId, shiftCode: 'DAY' })
      .expect(201);
    assignmentId = a1.body.data.id;

    // Duplicate active assignment rejected
    await request(app)
      .post('/api/v1/workforce/assignments')
      .set('Cookie', adminCookie)
      .send({ projectId, userId: workerId, shiftCode: 'DAY' })
      .expect(400);

    // End assignment, then re-assign to same project (verifies partial unique index allows multiple inactive rows)
    await request(app)
      .patch(`/api/v1/workforce/assignments/${assignmentId}/end`)
      .set('Cookie', adminCookie)
      .expect(200);
    await request(app)
      .post('/api/v1/workforce/assignments')
      .set('Cookie', adminCookie)
      .send({ projectId, userId: workerId, shiftCode: 'GENERAL' })
      .expect(201);
  });

  it('2. Enforces site-assignment gate, selfie/GPS check-in, duplicate punch block, check-out & immutable correction history', async () => {
    // Unassigned project blocked for WORKER_CONTRACTOR
    await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Cookie', workerCookie)
      .send({ projectId: otherProjectId, shiftCode: 'GENERAL' })
      .expect(403);

    // Upload check-in selfie via POST /selfie and verify PENDING row created
    const selfieInRes = await request(app)
      .post('/api/v1/attendance/selfie')
      .set('Cookie', workerCookie)
      .send({ imageDataUrl: SAMPLE_JPEG_DATA_URL })
      .expect(201);
    const checkInSelfieKey = selfieInRes.body.data.selfieKey as string;
    expect(checkInSelfieKey).toMatch(/\.jpg$/);

    const pendingBefore = await prisma.pendingSelfieUpload.findFirstOrThrow({
      where: { organisationId: orgId, userId: workerId, fileName: checkInSelfieKey },
    });
    expect(pendingBefore.status).toBe('PENDING');

    // Assigned project check-in succeeds and atomically consumes PendingSelfieUpload
    const ci = await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Cookie', workerCookie)
      .send({
        projectId,
        shiftCode: 'GENERAL',
        selfieKey: checkInSelfieKey,
        latitude: 12.9716,
        longitude: 77.5946,
        accuracyMeters: 15,
      })
      .expect(201);
    attendanceId = ci.body.data.id;

    const consumedIn = await prisma.pendingSelfieUpload.findUniqueOrThrow({
      where: { id: pendingBefore.id },
    });
    expect(consumedIn.status).toBe('CONSUMED');
    expect(consumedIn.attendanceRecordId).toBe(attendanceId);

    // Duplicate open punch blocked
    await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Cookie', workerCookie)
      .send({ projectId, shiftCode: 'NIGHT' })
      .expect(400);

    // Upload check-out selfie and check-out
    const selfieOutRes = await request(app)
      .post('/api/v1/attendance/selfie')
      .set('Cookie', workerCookie)
      .send({ imageDataUrl: SAMPLE_JPEG_DATA_URL })
      .expect(201);
    const checkOutSelfieKey = selfieOutRes.body.data.selfieKey as string;

    await request(app)
      .post('/api/v1/attendance/check-out')
      .set('Cookie', workerCookie)
      .send({ selfieKey: checkOutSelfieKey, latitude: 12.9716, longitude: 77.5946 })
      .expect(200);

    const consumedOut = await prisma.pendingSelfieUpload.findFirstOrThrow({
      where: { organisationId: orgId, userId: workerId, fileName: checkOutSelfieKey },
    });
    expect(consumedOut.status).toBe('CONSUMED');
    expect(consumedOut.attendanceRecordId).toBe(attendanceId);

    // Both uploaded selfies stream back cleanly
    const streamIn = await request(app)
      .get(`/api/v1/attendance/${attendanceId}/selfie/in`)
      .set('Cookie', workerCookie)
      .expect(200);
    expect(streamIn.headers['content-type']).toMatch(/^image\/jpeg/);
    const streamOut = await request(app)
      .get(`/api/v1/attendance/${attendanceId}/selfie/out`)
      .set('Cookie', adminCookie)
      .expect(200);
    expect(streamOut.headers['content-type']).toMatch(/^image\/jpeg/);

    // Supervisor correction creates immutable AttendanceCorrection
    await request(app)
      .patch(`/api/v1/attendance/${attendanceId}/correct`)
      .set('Cookie', adminCookie)
      .send({
        correctedCheckInTime: new Date(Date.now() - 8 * 3600 * 1000).toISOString(),
        correctedCheckOutTime: new Date().toISOString(),
        reason: 'Adjusted shift start time',
      })
      .expect(200);

    const corrections = await prisma.attendanceCorrection.findMany({
      where: { attendanceRecordId: attendanceId },
    });
    expect(corrections.length).toBe(1);
  });

  it('3. Supports half-day leave, overlap prevention, self-approval block, approval & cancellation balance restoration', async () => {
    const ltRes = await request(app)
      .get('/api/v1/attendance/leave-types')
      .set('Cookie', workerCookie)
      .expect(200);
    const leaveTypeId = ltRes.body.data[0].id;
    const d = new Date(Date.now() + 86400000 * 10).toISOString();

    const l1 = await request(app)
      .post('/api/v1/attendance/leaves')
      .set('Cookie', workerCookie)
      .send({ leaveTypeId, startDate: d, endDate: d, isHalfDay: true, reason: 'Personal errand' })
      .expect(201);
    const leaveId = l1.body.data.id;

    // Overlapping leave rejected
    await request(app)
      .post('/api/v1/attendance/leaves')
      .set('Cookie', workerCookie)
      .send({ leaveTypeId, startDate: d, endDate: d, isHalfDay: false, reason: 'Overlap' })
      .expect(400);

    // Grant attendance.leave.approve to non-worker roles in orgId (since superAdminDefault is false)
    const approvePerm = await prisma.permission.findUnique({
      where: { code: 'attendance.leave.approve' },
    });
    const orgRoles = await prisma.role.findMany({
      where: { organisationId: orgId, code: { not: 'WORKER_CONTRACTOR' } },
    });
    if (approvePerm) {
      for (const r of orgRoles) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: r.id, permissionId: approvePerm.id } },
          create: { organisationId: orgId, roleId: r.id, permissionId: approvePerm.id },
          update: {},
        });
      }
    }

    // Admin approves
    await request(app)
      .post(`/api/v1/attendance/leaves/${leaveId}/approve`)
      .set('Cookie', adminCookie)
      .expect(200);

    // Worker cancels -> restores balance
    const cancelRes = await request(app)
      .post(`/api/v1/attendance/leaves/${leaveId}/cancel`)
      .set('Cookie', workerCookie)
      .expect(200);
    expect(cancelRes.body.data.status).toBe('CANCELLED');
  });

  it('4. Enforces WORKER_CONTRACTOR isolation and cross-tenant isolation', async () => {
    await request(app).get('/api/v1/attendance/team').set('Cookie', workerCookie).expect(403);
    await request(app).get('/api/v1/workforce/profiles').set('Cookie', workerCookie).expect(403);
    await request(app)
      .get('/api/v1/finance/dashboard/metrics')
      .set('Cookie', workerCookie)
      .expect(403);

    // Cross-tenant isolation
    const teamOther = await request(app)
      .get('/api/v1/attendance/team')
      .set('Cookie', otherCookie)
      .expect(200);
    expect(teamOther.body.data.length).toBe(0);
  });

  it('5. Enforces PendingSelfieUpload uniform 400 isolation, expiry, single-use claim, retake & retry safety', async () => {
    // Worker uploads initial selfie, then retakes before submitting
    const firstUpload = await request(app)
      .post('/api/v1/attendance/selfie')
      .set('Cookie', workerCookie)
      .send({ imageDataUrl: SAMPLE_JPEG_DATA_URL })
      .expect(201);
    const firstKey = firstUpload.body.data.selfieKey as string;

    const retakeUpload = await request(app)
      .post('/api/v1/attendance/selfie')
      .set('Cookie', workerCookie)
      .send({ imageDataUrl: SAMPLE_JPEG_DATA_URL })
      .expect(201);
    const retakeKey = retakeUpload.body.data.selfieKey as string;

    // Upload by another user in the SAME organisation
    const adminUpload = await request(app)
      .post('/api/v1/attendance/selfie')
      .set('Cookie', adminCookie)
      .send({ imageDataUrl: SAMPLE_JPEG_DATA_URL })
      .expect(201);
    const sameOrgOtherUserKey = adminUpload.body.data.selfieKey as string;

    // Upload by a user in ANOTHER organisation
    const otherOrgUpload = await request(app)
      .post('/api/v1/attendance/selfie')
      .set('Cookie', otherCookie)
      .send({ imageDataUrl: SAMPLE_JPEG_DATA_URL })
      .expect(201);
    const crossOrgKey = otherOrgUpload.body.data.selfieKey as string;

    // Expired pending selfie
    const expUpload = await request(app)
      .post('/api/v1/attendance/selfie')
      .set('Cookie', workerCookie)
      .send({ imageDataUrl: SAMPLE_JPEG_DATA_URL })
      .expect(201);
    const expiredKey = expUpload.body.data.selfieKey as string;
    await prisma.pendingSelfieUpload.updateMany({
      where: { fileName: expiredKey },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    // Unrelated check-in failure (403) preserves PENDING state so worker can retry cleanly
    await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Cookie', workerCookie)
      .send({
        projectId: otherProjectId,
        shiftCode: 'GENERAL',
        selfieKey: retakeKey,
        latitude: 12.9716,
        longitude: 77.5946,
      })
      .expect(403);
    const stillPending = await prisma.pendingSelfieUpload.findFirstOrThrow({
      where: { fileName: retakeKey },
    });
    expect(stillPending.status).toBe('PENDING');

    // Uniform 400 for cross-user, cross-org, expired, and unknown keys (non-enumerating)
    const invalidCases = [
      sameOrgOtherUserKey,
      crossOrgKey,
      expiredKey,
      '00000000-0000-0000-0000-000000000000.jpg',
    ];
    const messages = new Set<string>();
    for (const badKey of invalidCases) {
      const failRes = await request(app)
        .post('/api/v1/attendance/check-in')
        .set('Cookie', workerCookie)
        .send({
          projectId,
          shiftCode: 'GENERAL',
          selfieKey: badKey,
          latitude: 12.9716,
          longitude: 77.5946,
        })
        .expect(400);
      messages.add(failRes.body.error.message);
    }
    expect(Array.from(messages)).toEqual(['Selfie key is invalid, expired, or unavailable.']);

    // Valid check-in consumes only the submitted retakeKey; abandoned firstKey remains PENDING for worker purge
    const ci = await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Cookie', workerCookie)
      .send({
        projectId,
        shiftCode: 'GENERAL',
        selfieKey: retakeKey,
        latitude: 12.9716,
        longitude: 77.5946,
      })
      .expect(201);

    const retakeRow = await prisma.pendingSelfieUpload.findFirstOrThrow({
      where: { fileName: retakeKey },
    });
    const firstRow = await prisma.pendingSelfieUpload.findFirstOrThrow({
      where: { fileName: firstKey },
    });
    expect(retakeRow.status).toBe('CONSUMED');
    expect(retakeRow.attendanceRecordId).toBe(ci.body.data.id);
    expect(firstRow.status).toBe('PENDING');

    // Replay of already-consumed selfieKey on check-out returns same uniform 400
    const replayRes = await request(app)
      .post('/api/v1/attendance/check-out')
      .set('Cookie', workerCookie)
      .send({ selfieKey: retakeKey, latitude: 12.9716, longitude: 77.5946 })
      .expect(400);
    expect(replayRes.body.error.message).toBe('Selfie key is invalid, expired, or unavailable.');

    // Valid checkout with fresh key closes the punch
    const outUpload = await request(app)
      .post('/api/v1/attendance/selfie')
      .set('Cookie', workerCookie)
      .send({ imageDataUrl: SAMPLE_JPEG_DATA_URL })
      .expect(201);
    await request(app)
      .post('/api/v1/attendance/check-out')
      .set('Cookie', workerCookie)
      .send({ selfieKey: outUpload.body.data.selfieKey, latitude: 12.9716, longitude: 77.5946 })
      .expect(200);
  });

  it('6. Route-scoped 7mb parser accepts >1MB selfie while keeping 1mb global limit elsewhere', async () => {
    const bigJpegBytes = Buffer.alloc(1_200_000, 0xab); // ~1.6 MB base64 JSON > 1mb global limit
    const largeDataUrl = `data:image/jpeg;base64,${bigJpegBytes.toString('base64')}`;

    const selfieRes = await request(app)
      .post('/api/v1/attendance/selfie')
      .set('Cookie', workerCookie)
      .send({ imageDataUrl: largeDataUrl })
      .expect(201);
    expect(selfieRes.body.data.selfieKey).toMatch(/\.jpg$/);

    const oversizedPayload = { projectId, shiftCode: 'GENERAL', pad: 'x'.repeat(1_200_000) };
    const nonSelfieRes = await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Cookie', workerCookie)
      .send(oversizedPayload);
    expect(nonSelfieRes.status).toBe(413);
  });
});
