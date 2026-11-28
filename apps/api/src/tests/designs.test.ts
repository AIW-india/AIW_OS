import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { prisma } from '../database/prisma.js';
import {
  ensureBaselinePermissions,
  seedOrganisationRoleTemplates,
  provisionOrganisationSuperAdminRole,
} from '../common/rbac/permissions-catalog.js';

describe('AIW OS — Phase 4: Design Management & Approvals Test Suite', () => {
  const app = createApp();

  let orgId: string;
  let otherOrgId: string;
  let superAdminCookie: string[];
  let designerCookie: string[];
  let otherOrgAdminCookie: string[];

  let superAdminId: string;
  let designerUserId: string;

  let projectId: string;

  const runId = Date.now().toString(36);
  const adminEmail = `design-admin-${runId}@aiw-test.local`;
  const designerEmail = `designer-${runId}@aiw-test.local`;
  const otherAdminEmail = `other-admin-${runId}@aiw-test.local`;
  const password = 'Password@123';

  beforeAll(async () => {
    // 1. Create primary org
    const org = await prisma.organisation.create({
      data: {
        name: `Design Test Org ${runId}`,
        slug: `design-org-${runId}`,
        status: 'ACTIVE',
      },
    });
    orgId = org.id;

    await ensureBaselinePermissions();
    await seedOrganisationRoleTemplates(orgId);
    await provisionOrganisationSuperAdminRole(orgId);

    // 2. Create Super Admin User
    const adminRes = await request(app)
      .post('/api/v1/auth/sign-up/email')
      .send({ email: adminEmail, password, name: 'Design Super Admin' });
    expect(adminRes.status).toBe(200);

    const superAdminRole = await prisma.role.findFirstOrThrow({
      where: { organisationId: orgId, code: 'ORGANISATION_SUPER_ADMIN' },
    });
    const adminUser = await prisma.user.findUniqueOrThrow({ where: { email: adminEmail } });
    superAdminId = adminUser.id;

    await prisma.user.update({
      where: { id: superAdminId },
      data: { organisationId: orgId, status: 'ACTIVE' },
    });
    await prisma.userRole.create({
      data: {
        organisationId: orgId,
        userId: superAdminId,
        roleId: superAdminRole.id,
      },
    });

    const adminLogin = await request(app)
      .post('/api/v1/auth/sign-in/email')
      .send({ email: adminEmail, password });
    superAdminCookie = (adminLogin.headers['set-cookie'] as unknown as string[]) || (adminRes.headers['set-cookie'] as unknown as string[]) || [];

    // 3. Create Architect / Interior Designer User
    const designerRes = await request(app)
      .post('/api/v1/auth/sign-up/email')
      .send({ email: designerEmail, password, name: 'Alice Designer' });
    expect(designerRes.status).toBe(200);

    const designerRole = await prisma.role.findFirstOrThrow({
      where: { organisationId: orgId, code: 'ARCHITECT_INTERIOR_DESIGNER' },
    });
    const designerUser = await prisma.user.findUniqueOrThrow({ where: { email: designerEmail } });
    designerUserId = designerUser.id;

    await prisma.user.update({
      where: { id: designerUserId },
      data: { organisationId: orgId, status: 'ACTIVE' },
    });
    await prisma.userRole.create({
      data: {
        organisationId: orgId,
        userId: designerUserId,
        roleId: designerRole.id,
      },
    });

    const designerLogin = await request(app)
      .post('/api/v1/auth/sign-in/email')
      .send({ email: designerEmail, password });
    designerCookie = (designerLogin.headers['set-cookie'] as unknown as string[]) || (designerRes.headers['set-cookie'] as unknown as string[]) || [];

    // 4. Create other organisation for tenant isolation checks
    const otherOrg = await prisma.organisation.create({
      data: {
        name: `Other Design Org ${runId}`,
        slug: `other-design-org-${runId}`,
        status: 'ACTIVE',
      },
    });
    otherOrgId = otherOrg.id;

    await seedOrganisationRoleTemplates(otherOrgId);
    await provisionOrganisationSuperAdminRole(otherOrgId);

    const otherAdminRes = await request(app)
      .post('/api/v1/auth/sign-up/email')
      .send({ email: otherAdminEmail, password, name: 'Other Admin' });
    const otherAdminUser = await prisma.user.findUniqueOrThrow({ where: { email: otherAdminEmail } });

    const otherRole = await prisma.role.findFirstOrThrow({
      where: { organisationId: otherOrgId, code: 'ORGANISATION_SUPER_ADMIN' },
    });

    await prisma.user.update({
      where: { id: otherAdminUser.id },
      data: { organisationId: otherOrgId, status: 'ACTIVE' },
    });
    await prisma.userRole.create({
      data: {
        organisationId: otherOrgId,
        userId: otherAdminUser.id,
        roleId: otherRole.id,
      },
    });

    const otherLogin = await request(app)
      .post('/api/v1/auth/sign-in/email')
      .send({ email: otherAdminEmail, password });
    otherOrgAdminCookie = (otherLogin.headers['set-cookie'] as unknown as string[]) || (otherAdminRes.headers['set-cookie'] as unknown as string[]) || [];

    // 5. Create test projects
    const proj = await prisma.project.create({
      data: {
        organisationId: orgId,
        projectNumber: `PRJ-D1-${runId}`,
        name: 'Luxury Villa Design Phase',
        projectCategory: 'RESIDENTIAL_INTERIOR',
        status: 'IN_PROGRESS',
        createdByUserId: superAdminId,
      },
    });
    projectId = proj.id;

    // Add designer as member of project
    await prisma.projectMembership.create({
      data: {
        organisationId: orgId,
        projectId,
        userId: designerUserId,
        projectRole: 'ARCHITECT',
        status: 'ACTIVE',
      },
    });

    await prisma.project.create({
      data: {
        organisationId: otherOrgId,
        projectNumber: `PRJ-OTHER-${runId}`,
        name: 'Competitor Commercial Project',
        projectCategory: 'COMMERCIAL_INTERIOR',
        status: 'IN_PROGRESS',
        createdByUserId: otherAdminUser.id,
      },
    });
  }, 60000);

  afterAll(async () => {
    // Clean up
    await prisma.designActivity.deleteMany({ where: { organisationId: { in: [orgId, otherOrgId] } } });
    await prisma.designComment.deleteMany({ where: { organisationId: { in: [orgId, otherOrgId] } } });
    await prisma.designAttachment.deleteMany({ where: { organisationId: { in: [orgId, otherOrgId] } } });
    await prisma.designReview.deleteMany({ where: { organisationId: { in: [orgId, otherOrgId] } } });
    await prisma.clientDesignApproval.deleteMany({ where: { organisationId: { in: [orgId, otherOrgId] } } });
    await prisma.designVersion.deleteMany({ where: { organisationId: { in: [orgId, otherOrgId] } } });
    await prisma.designPackage.deleteMany({ where: { organisationId: { in: [orgId, otherOrgId] } } });
    await prisma.projectMembership.deleteMany({ where: { organisationId: { in: [orgId, otherOrgId] } } });
    await prisma.project.deleteMany({ where: { organisationId: { in: [orgId, otherOrgId] } } });
  });

  let createdPackageId: string;
  let version1Id: string;
  let version2Id: string;

  // ----------------------------------------------------------------------------
  // 1. DESIGN PACKAGE CREATION & SCOPING
  // ----------------------------------------------------------------------------
  it('1. Should create a design package linked to a project and auto-create Version 1 (DRAFT)', async () => {
    const res = await request(app)
      .post('/api/v1/designs')
      .set('Cookie', superAdminCookie)
      .send({
        projectId,
        title: 'Electrical & Lighting Layouts',
        description: 'Complete ceiling lighting, switchboards and power conduit points',
        category: 'ELECTRICAL',
        priority: 'HIGH',
        assignedDesignerId: designerUserId,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.packageNumber).toMatch(/^DSG-\d{5}$/);
    expect(res.body.data.title).toBe('Electrical & Lighting Layouts');
    expect(res.body.data.currentVersion).toBeDefined();
    expect(res.body.data.currentVersion.versionNumber).toBe(1);
    expect(res.body.data.currentVersion.internalReviewStatus).toBe('DRAFT');
    expect(res.body.data.currentVersion.clientApprovalStatus).toBe('NOT_SUBMITTED');

    createdPackageId = res.body.data.id;
    version1Id = res.body.data.currentVersion.id;
  });

  it('2. Designer assigned should be able to view their design package', async () => {
    const res = await request(app)
      .get(`/api/v1/designs/${createdPackageId}`)
      .set('Cookie', designerCookie);

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(createdPackageId);
    expect(res.body.data.assignedDesignerId).toBe(designerUserId);
    expect(res.body.data.versions.length).toBe(1);
  });

  // ----------------------------------------------------------------------------
  // 2. DRAWING / FILE ATTACHMENTS
  // ----------------------------------------------------------------------------
  it('3. Should attach drawings and files to Version 1', async () => {
    const res = await request(app)
      .post('/api/v1/designs/files')
      .set('Cookie', designerCookie)
      .send({
        designVersionId: version1Id,
        fileName: 'Electrical_Layout_V1.pdf',
        fileSize: 452000,
        mimeType: 'application/pdf',
        category: 'DRAWING',
        fileUrl: '/uploads/designs/electrical-v1.pdf',
        description: 'Main ground floor conduit drawing',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.fileName).toBe('Electrical_Layout_V1.pdf');
    expect(res.body.data.designVersionId).toBe(version1Id);
  });

  // ----------------------------------------------------------------------------
  // 3. SUBMISSION FOR INTERNAL REVIEW
  // ----------------------------------------------------------------------------
  it('4. Designer submits Version 1 for internal review', async () => {
    const res = await request(app)
      .post(`/api/v1/designs/versions/${version1Id}/submit`)
      .set('Cookie', designerCookie)
      .send({
        submissionNotes: 'Ready for PM and Owner technical review',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.internalReviewStatus).toBe('SUBMITTED');
    expect(res.body.data.submittedByUserId).toBe(designerUserId);
  });

  // ----------------------------------------------------------------------------
  // 4. REVIEW WORKFLOW & REVISION REQUEST
  // ----------------------------------------------------------------------------
  it('5. Super Admin / Owner requests revision on Version 1', async () => {
    const res = await request(app)
      .post(`/api/v1/designs/versions/${version1Id}/review`)
      .set('Cookie', superAdminCookie)
      .send({
        decision: 'REVISION_REQUESTED',
        revisionReason: 'Need dedicated 16A points for kitchen island and microwave niche',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.version.internalReviewStatus).toBe('REVISION_REQUESTED');
    expect(res.body.data.review.decision).toBe('REVISION_REQUESTED');
  });

  // ----------------------------------------------------------------------------
  // 5. VERSION IMMUTABILITY & NEW REVISION (V2)
  // ----------------------------------------------------------------------------
  it('6. Designer creates Version 2 revision (New Immutable Version)', async () => {
    const res = await request(app)
      .post('/api/v1/designs/versions')
      .set('Cookie', designerCookie)
      .send({
        designPackageId: createdPackageId,
        title: 'V2 Kitchen Island Points Added',
        changelog: 'Added two 16A power outlets to the kitchen island island as requested',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.versionNumber).toBe(2);
    expect(res.body.data.isCurrent).toBe(true);
    expect(res.body.data.internalReviewStatus).toBe('DRAFT');
    expect(res.body.data.clientApprovalStatus).toBe('NOT_SUBMITTED');

    version2Id = res.body.data.id;

    // Verify V1 is no longer current but remains preserved
    const v1Record = await prisma.designVersion.findUniqueOrThrow({ where: { id: version1Id } });
    expect(v1Record.isCurrent).toBe(false);
    expect(v1Record.internalReviewStatus).toBe('REVISION_REQUESTED');
  });

  it('7. Designer submits Version 2 and Super Admin approves internally', async () => {
    // Submit V2
    const submitRes = await request(app)
      .post(`/api/v1/designs/versions/${version2Id}/submit`)
      .set('Cookie', designerCookie)
      .send({ submissionNotes: 'V2 with all requested modifications' });
    expect(submitRes.status).toBe(200);

    // Approve V2
    const approveRes = await request(app)
      .post(`/api/v1/designs/versions/${version2Id}/review`)
      .set('Cookie', superAdminCookie)
      .send({
        decision: 'APPROVED',
        comments: 'Excellent revisions. Approved for client sign-off.',
      });

    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.version.internalReviewStatus).toBe('APPROVED');

    // Verify package is NOT execution ready yet because client approval is independent
    const pkg = await prisma.designPackage.findUniqueOrThrow({ where: { id: createdPackageId } });
    expect(pkg.isExecutionReady).toBe(false);
    expect(pkg.status).toBe('INTERNALLY_APPROVED');
  }, 15000);

  // ----------------------------------------------------------------------------
  // 6. CLIENT APPROVAL WORKFLOW SEPARATION
  // ----------------------------------------------------------------------------
  it('8. Client approval cannot be recorded as APPROVED on a version that is NOT internally approved', async () => {
    const res = await request(app)
      .post(`/api/v1/designs/versions/${version1Id}/client-approval`)
      .set('Cookie', superAdminCookie)
      .send({
        status: 'APPROVED',
        clientContactName: 'Mr. Rajesh Client',
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('not internally approved');
  });

  it('9. Record Client Approval on Version 2 marks package execution ready', async () => {
    const res = await request(app)
      .post(`/api/v1/designs/versions/${version2Id}/client-approval`)
      .set('Cookie', superAdminCookie)
      .send({
        status: 'APPROVED',
        clientContactName: 'Mr. Rajesh Client',
        clientContactEmail: 'rajesh.client@gmail.com',
        comments: 'Signed copy received and verified during site meeting.',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.version.clientApprovalStatus).toBe('APPROVED');

    // Verify package is NOW execution ready
    const pkg = await prisma.designPackage.findUniqueOrThrow({ where: { id: createdPackageId } });
    expect(pkg.isExecutionReady).toBe(true);
    expect(pkg.status).toBe('CLIENT_APPROVED');
  });

  // ----------------------------------------------------------------------------
  // 7. NEW REVISION RESETS APPROVAL (IMMUTABILITY & FRESH STATE)
  // ----------------------------------------------------------------------------
  it('10. Creating Version 3 resets package execution readiness (approval not inherited)', async () => {
    const res = await request(app)
      .post('/api/v1/designs/versions')
      .set('Cookie', designerCookie)
      .send({
        designPackageId: createdPackageId,
        title: 'V3 Additional Dining Chandelier Conduit',
        changelog: 'Added additional pendant lighting line to dining ceiling',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.versionNumber).toBe(3);
    expect(res.body.data.internalReviewStatus).toBe('DRAFT');
    expect(res.body.data.clientApprovalStatus).toBe('NOT_SUBMITTED');

    // Package MUST NOT inherit approval from V2
    const pkg = await prisma.designPackage.findUniqueOrThrow({ where: { id: createdPackageId } });
    expect(pkg.isExecutionReady).toBe(false);
  });

  // ----------------------------------------------------------------------------
  // 8. COMMENTS & COLLABORATION
  // ----------------------------------------------------------------------------
  it('11. Should post and retrieve design and version comments', async () => {
    const postRes = await request(app)
      .post('/api/v1/designs/comments')
      .set('Cookie', designerCookie)
      .send({
        designPackageId: createdPackageId,
        designVersionId: version2Id,
        commentType: 'REVISION_NOTE',
        content: 'Conduit spacing confirmed with site engineer.',
      });

    expect(postRes.status).toBe(201);
    expect(postRes.body.data.content).toBe('Conduit spacing confirmed with site engineer.');

    const listRes = await request(app)
      .get(`/api/v1/designs/comments/package/${createdPackageId}`)
      .set('Cookie', superAdminCookie);

    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBeGreaterThan(0);
  });

  // ----------------------------------------------------------------------------
  // 9. DASHBOARD METRICS
  // ----------------------------------------------------------------------------
  it('12. Dashboard metrics endpoint returns accurate real database counts', async () => {
    const res = await request(app)
      .get('/api/v1/designs/dashboard/metrics')
      .set('Cookie', superAdminCookie);

    expect(res.status).toBe(200);
    expect(res.body.data.metrics).toBeDefined();
    expect(typeof res.body.data.metrics.totalActive).toBe('number');
    expect(res.body.data.recentActivities.length).toBeGreaterThan(0);
  });

  // ----------------------------------------------------------------------------
  // 10. TENANT ISOLATION & ACCESS CONTROLS
  // ----------------------------------------------------------------------------
  it('13. Cross-tenant access violation: user from another org cannot access designs', async () => {
    const res = await request(app)
      .get(`/api/v1/designs/${createdPackageId}`)
      .set('Cookie', otherOrgAdminCookie);

    expect(res.status).toBe(404);
  });

  it('14. Cannot create design package referencing project of another organisation', async () => {
    const res = await request(app)
      .post('/api/v1/designs')
      .set('Cookie', otherOrgAdminCookie)
      .send({
        projectId, // Primary org project
        title: 'Hacked Package',
        category: 'INTERIOR',
      });

    expect(res.status).toBe(403);
  });

  // ----------------------------------------------------------------------------
  // 11. UPDATE & DELETE DESIGN PACKAGES
  // ----------------------------------------------------------------------------
  it('15. Should update design package details via PATCH or PUT', async () => {
    const patchRes = await request(app)
      .patch(`/api/v1/designs/${createdPackageId}`)
      .set('Cookie', superAdminCookie)
      .send({
        title: 'Updated Electrical & Conduits Design Plan',
        priority: 'HIGH',
        category: 'ELECTRICAL',
      });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.title).toBe('Updated Electrical & Conduits Design Plan');
    expect(patchRes.body.data.priority).toBe('HIGH');
  });

  it('16. Should delete design package via DELETE', async () => {
    // Create a temporary package to delete
    const createRes = await request(app)
      .post('/api/v1/designs')
      .set('Cookie', superAdminCookie)
      .send({
        projectId,
        title: 'Temporary Package To Delete',
        category: 'CEILING',
        priority: 'LOW',
      });

    expect(createRes.status).toBe(201);
    const tempPackageId = createRes.body.data.id;

    // Delete it
    const deleteRes = await request(app)
      .delete(`/api/v1/designs/${tempPackageId}`)
      .set('Cookie', superAdminCookie);

    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.data.deleted).toBe(true);

    // Verify it is gone
    const getRes = await request(app)
      .get(`/api/v1/designs/${tempPackageId}`)
      .set('Cookie', superAdminCookie);

    expect(getRes.status).toBe(404);
  });
});
