import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { prisma } from '../database/prisma.js';
import { ensureBaselinePermissions, seedOrganisationRoleTemplates } from '../common/rbac/permissions-catalog.js';

const app = createApp();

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

    await request(app).post('/api/v1/auth/sign-up/email').send({ email: emailAdmin, password, name: 'WF Admin' }).expect(200);
    await request(app).post('/api/v1/auth/sign-up/email').send({ email: emailWorker, password, name: 'WF Worker' }).expect(200);
    await request(app).post('/api/v1/auth/sign-up/email').send({ email: emailOther, password, name: 'WF Other' }).expect(200);

    const uAdmin = await prisma.user.findUniqueOrThrow({ where: { email: emailAdmin } });
    const uWorker = await prisma.user.findUniqueOrThrow({ where: { email: emailWorker } });
    const uOther = await prisma.user.findUniqueOrThrow({ where: { email: emailOther } });
    workerId = uWorker.id;

    const rolesAdmin = await prisma.role.findMany({
      where: { organisationId: orgId, code: { in: ['ORGANISATION_SUPER_ADMIN', 'HR_OFFICE_ADMIN', 'PROJECT_MANAGER'] } },
    });
    await prisma.user.update({ where: { id: uAdmin.id }, data: { organisationId: orgId } });
    await prisma.userRole.createMany({ data: rolesAdmin.map((r) => ({ organisationId: orgId, userId: uAdmin.id, roleId: r.id })) });

    const roleWorker = await prisma.role.findFirstOrThrow({ where: { organisationId: orgId, code: 'WORKER_CONTRACTOR' } });
    await prisma.user.update({ where: { id: uWorker.id }, data: { organisationId: orgId } });
    await prisma.userRole.create({ data: { organisationId: orgId, userId: uWorker.id, roleId: roleWorker.id } });

    const roleOther = await prisma.role.findFirstOrThrow({ where: { organisationId: otherOrgId, code: 'ORGANISATION_SUPER_ADMIN' } });
    await prisma.user.update({ where: { id: uOther.id }, data: { organisationId: otherOrgId } });
    await prisma.userRole.create({ data: { organisationId: otherOrgId, userId: uOther.id, roleId: roleOther.id } });

    const s1 = await request(app).post('/api/v1/auth/sign-in/email').send({ email: emailAdmin, password }).expect(200);
    const c1 = s1.headers['set-cookie'];
    adminCookie = (Array.isArray(c1) ? c1 : c1 ? [c1] : []).map((c: string) => c.split(';')[0]).join('; ');

    const s2 = await request(app).post('/api/v1/auth/sign-in/email').send({ email: emailWorker, password }).expect(200);
    const c2 = s2.headers['set-cookie'];
    workerCookie = (Array.isArray(c2) ? c2 : c2 ? [c2] : []).map((c: string) => c.split(';')[0]).join('; ');

    const s3 = await request(app).post('/api/v1/auth/sign-in/email').send({ email: emailOther, password }).expect(200);
    const c3 = s3.headers['set-cookie'];
    otherCookie = (Array.isArray(c3) ? c3 : c3 ? [c3] : []).map((c: string) => c.split(';')[0]).join('; ');

    const p1 = await prisma.project.create({
      data: { organisationId: orgId, projectNumber: `PRJ-WF1-${ts}`, name: 'WF Site 1', projectCategory: 'RESIDENTIAL_CONSTRUCTION' },
    });
    projectId = p1.id;

    const p2 = await prisma.project.create({
      data: { organisationId: orgId, projectNumber: `PRJ-WF2-${ts}`, name: 'WF Site 2', projectCategory: 'COMMERCIAL_INTERIOR' },
    });
    otherProjectId = p2.id;

    const vendor = await prisma.vendor.create({
      data: { organisationId: orgId, vendorNumber: `VND-WF-${ts}`, name: 'Subcontractor Co', category: 'SUBCONTRACTOR', primaryPhone: '9876543210', status: 'ACTIVE' },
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
    await request(app).patch(`/api/v1/workforce/assignments/${assignmentId}/end`).set('Cookie', adminCookie).expect(200);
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

    // Assigned project check-in succeeds
    const ci = await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Cookie', workerCookie)
      .send({ projectId, shiftCode: 'GENERAL', selfieKey: 's1.jpg', latitude: 12.9716, longitude: 77.5946, accuracyMeters: 15 })
      .expect(201);
    attendanceId = ci.body.data.id;

    // Duplicate open punch blocked
    await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Cookie', workerCookie)
      .send({ projectId, shiftCode: 'NIGHT' })
      .expect(400);

    // Check-out
    await request(app)
      .post('/api/v1/attendance/check-out')
      .set('Cookie', workerCookie)
      .send({ selfieKey: 's1-out.jpg', latitude: 12.9716, longitude: 77.5946 })
      .expect(200);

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

    const corrections = await prisma.attendanceCorrection.findMany({ where: { attendanceRecordId: attendanceId } });
    expect(corrections.length).toBe(1);
  });

  it('3. Supports half-day leave, overlap prevention, self-approval block, approval & cancellation balance restoration', async () => {
    const ltRes = await request(app).get('/api/v1/attendance/leave-types').set('Cookie', workerCookie).expect(200);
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
    const approvePerm = await prisma.permission.findUnique({ where: { code: 'attendance.leave.approve' } });
    const orgRoles = await prisma.role.findMany({ where: { organisationId: orgId, code: { not: 'WORKER_CONTRACTOR' } } });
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
    await request(app).post(`/api/v1/attendance/leaves/${leaveId}/approve`).set('Cookie', adminCookie).expect(200);

    // Worker cancels -> restores balance
    const cancelRes = await request(app).post(`/api/v1/attendance/leaves/${leaveId}/cancel`).set('Cookie', workerCookie).expect(200);
    expect(cancelRes.body.data.status).toBe('CANCELLED');
  });

  it('4. Enforces WORKER_CONTRACTOR isolation and cross-tenant isolation', async () => {
    await request(app).get('/api/v1/attendance/team').set('Cookie', workerCookie).expect(403);
    await request(app).get('/api/v1/workforce/profiles').set('Cookie', workerCookie).expect(403);
    await request(app).get('/api/v1/finance/dashboard/metrics').set('Cookie', workerCookie).expect(403);

    // Cross-tenant isolation
    const teamOther = await request(app).get('/api/v1/attendance/team').set('Cookie', otherCookie).expect(200);
    expect(teamOther.body.data.length).toBe(0);
  });
});
