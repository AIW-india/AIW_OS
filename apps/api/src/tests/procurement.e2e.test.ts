import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { prisma } from '../database/prisma.js';
import { ensureBaselinePermissions, seedOrganisationRoleTemplates } from '../common/rbac/permissions-catalog.js';

const app = createApp();

describe('Phase 5 — End-to-End Procurement Workflow & Security Integration Tests', () => {
  let orgId: string;
  let otherOrgId: string;
  let adminCookie: string;
  let approverCookie: string;
  let otherCookie: string;
  let projectId: string;
  let materialId: string;

  let vendor1Id: string;
  let vendor2Id: string;
  let prId: string;
  let rfqId: string;
  let rfqItemId: string;
  let poId: string;
  let poItemId: string;
  let invoiceId: string;

  beforeAll(async () => {
    await ensureBaselinePermissions();

    const ts = Date.now();
    // Create Org A
    const orgA = await prisma.organisation.create({
      data: { name: `E2E Proc Org A ${ts}`, slug: `proca-${ts}`, status: 'ACTIVE' },
    });
    orgId = orgA.id;
    await seedOrganisationRoleTemplates(orgId);

    // Create Org B
    const orgB = await prisma.organisation.create({
      data: { name: `E2E Proc Org B ${ts}`, slug: `procb-${ts}`, status: 'ACTIVE' },
    });
    otherOrgId = orgB.id;
    await seedOrganisationRoleTemplates(otherOrgId);

    // Sign up User A & User B via Better Auth
    const emailA = `proc_admin_${ts}@test.com`;
    const emailApprover = `proc_approver_${ts}@test.com`;
    const emailB = `proc_other_${ts}@test.com`;
    const password = 'Password123!';

    const signUpA = await request(app)
      .post('/api/v1/auth/sign-up/email')
      .send({ email: emailA, password, name: 'Proc Admin A' });
    expect(signUpA.status).toBe(200);

    const signUpApprover = await request(app)
      .post('/api/v1/auth/sign-up/email')
      .send({ email: emailApprover, password, name: 'Proc Approver A' });
    expect(signUpApprover.status).toBe(200);

    const signUpB = await request(app)
      .post('/api/v1/auth/sign-up/email')
      .send({ email: emailB, password, name: 'Proc Admin B' });
    expect(signUpB.status).toBe(200);

    const userA = await prisma.user.findUniqueOrThrow({ where: { email: emailA } });
    const userApprover = await prisma.user.findUniqueOrThrow({ where: { email: emailApprover } });
    const userB = await prisma.user.findUniqueOrThrow({ where: { email: emailB } });

    // Assign Org A user with Super Admin + Procurement + Accounts roles for E2E workflow
    const rolesA = await prisma.role.findMany({
      where: { organisationId: orgId, code: { in: ['ORGANISATION_SUPER_ADMIN', 'PROCUREMENT', 'ACCOUNTS', 'PROJECT_MANAGER'] } },
    });
    await prisma.user.update({ where: { id: userA.id }, data: { organisationId: orgId } });
    await prisma.userRole.createMany({
      data: rolesA.map((r) => ({ organisationId: orgId, userId: userA.id, roleId: r.id })),
    });

    await prisma.user.update({ where: { id: userApprover.id }, data: { organisationId: orgId } });
    await prisma.userRole.createMany({
      data: rolesA.map((r) => ({ organisationId: orgId, userId: userApprover.id, roleId: r.id })),
    });

    const roleB = await prisma.role.findFirstOrThrow({
      where: { organisationId: otherOrgId, code: 'ORGANISATION_SUPER_ADMIN' },
    });
    await prisma.user.update({ where: { id: userB.id }, data: { organisationId: otherOrgId } });
    await prisma.userRole.create({
      data: { organisationId: otherOrgId, userId: userB.id, roleId: roleB.id },
    });

    const signInA = await request(app)
      .post('/api/v1/auth/sign-in/email')
      .send({ email: emailA, password });
    expect(signInA.status).toBe(200);
    const cookiesA = signInA.headers['set-cookie'];
    adminCookie = (Array.isArray(cookiesA) ? cookiesA : cookiesA ? [cookiesA] : [])
      .map((c: string) => c.split(';')[0])
      .join('; ');

    const signInApprover = await request(app)
      .post('/api/v1/auth/sign-in/email')
      .send({ email: emailApprover, password });
    expect(signInApprover.status).toBe(200);
    const cookiesApp = signInApprover.headers['set-cookie'];
    approverCookie = (Array.isArray(cookiesApp) ? cookiesApp : cookiesApp ? [cookiesApp] : [])
      .map((c: string) => c.split(';')[0])
      .join('; ');

    const signInB = await request(app)
      .post('/api/v1/auth/sign-in/email')
      .send({ email: emailB, password });
    expect(signInB.status).toBe(200);
    const cookiesB = signInB.headers['set-cookie'];
    otherCookie = (Array.isArray(cookiesB) ? cookiesB : cookiesB ? [cookiesB] : [])
      .map((c: string) => c.split(';')[0])
      .join('; ');

    // Create Project & Material in Org A
    const project = await prisma.project.create({
      data: {
        organisationId: orgId,
        projectNumber: `PRJ-E2E-${ts}`,
        name: 'E2E Procurement Villa',
        projectCategory: 'RESIDENTIAL_CONSTRUCTION',
        budgetBaselineAmount: 1000000,
      },
    });
    projectId = project.id;

    const material = await prisma.material.create({
      data: {
        organisationId: orgId,
        name: 'E2E OPC 53 Cement',
        sku: `MAT-E2E-${ts}`,
        unit: 'BAG',
        standardRate: 400,
        taxRate: 18,
      },
    });
    materialId = material.id;
  }, 30000);

  it('1-2. Creates two vendors, verifies them, and masks bank details on standard GET', async () => {
    const v1Res = await request(app)
      .post('/api/v1/procurement/vendors')
      .set('Cookie', adminCookie)
      .send({ name: 'Vendor Alpha', category: 'CIVIL_MATERIALS', primaryPhone: '9876543210' });
    expect(v1Res.status).toBe(201);
    vendor1Id = v1Res.body.data.id;

    const v2Res = await request(app)
      .post('/api/v1/procurement/vendors')
      .set('Cookie', adminCookie)
      .send({ name: 'Vendor Beta', category: 'CIVIL_MATERIALS', primaryPhone: '9876543211' });
    expect(v2Res.status).toBe(201);
    vendor2Id = v2Res.body.data.id;

    // Add bank detail to Vendor 1
    const bankRes = await request(app)
      .post(`/api/v1/procurement/vendors/${vendor1Id}/bank-details`)
      .set('Cookie', adminCookie)
      .send({
        accountHolder: 'Vendor Alpha Pvt Ltd',
        bankName: 'HDFC Bank',
        accountNumber: '123456789012',
        ifscCode: 'HDFC0001234',
      });
    expect(bankRes.status).toBe(201);

    // Standard GET masks accountNumber
    const getV1 = await request(app)
      .get(`/api/v1/procurement/vendors/${vendor1Id}`)
      .set('Cookie', adminCookie);
    expect(getV1.status).toBe(200);
    expect(getV1.body.data.bankDetails[0].accountNumber).toBe('••••••••9012');

    // Verify both vendors
    const ver1 = await request(app)
      .post(`/api/v1/procurement/vendors/${vendor1Id}/verify`)
      .set('Cookie', adminCookie);
    expect(ver1.status).toBe(200);
    expect(ver1.body.data.status).toBe('ACTIVE');

    const ver2 = await request(app)
      .post(`/api/v1/procurement/vendors/${vendor2Id}/verify`)
      .set('Cookie', adminCookie);
    expect(ver2.status).toBe(200);
  });

  it('3-4. Creates, submits, and approves a Material Requisition', async () => {
    const prRes = await request(app)
      .post('/api/v1/procurement/requisitions')
      .set('Cookie', adminCookie)
      .send({
        projectId,
        title: 'E2E Cement Requisition',
        priority: 'HIGH',
        requiredByDate: new Date(Date.now() + 86400000 * 5).toISOString(),
        items: [{ materialId, requestedQty: 100 }],
      });
    expect(prRes.status).toBe(201);
    prId = prRes.body.data.id;

    const subRes = await request(app)
      .post(`/api/v1/procurement/requisitions/${prId}/submit`)
      .set('Cookie', adminCookie);
    expect(subRes.status).toBe(200);
    expect(subRes.body.data.status).toBe('SUBMITTED');

    const appRes = await request(app)
      .post(`/api/v1/procurement/requisitions/${prId}/approve`)
      .set('Cookie', adminCookie)
      .send({ comments: 'Approved for E2E' });
    expect(appRes.status).toBe(200);
    expect(appRes.body.data.status).toBe('APPROVED');
  });

  it('5-8. Creates RFQ, collects multi-vendor quotes, generates Comparative Statement, and selects L1 vendor', async () => {
    const rfqRes = await request(app)
      .post('/api/v1/procurement/rfqs')
      .set('Cookie', adminCookie)
      .send({
        title: 'E2E Cement RFQ',
        requisitionId: prId,
        dueDate: new Date(Date.now() + 86400000 * 3).toISOString(),
        vendorIds: [vendor1Id, vendor2Id],
        items: [{ materialId, quantity: 100, targetRate: 400 }],
      });
    expect(rfqRes.status).toBe(201);
    rfqId = rfqRes.body.data.id;
    rfqItemId = rfqRes.body.data.items[0].id;

    // Vendor 1 quotes 380, Vendor 2 quotes 410
    await request(app)
      .post(`/api/v1/procurement/rfqs/${rfqId}/vendors/${vendor1Id}/quotes`)
      .set('Cookie', adminCookie)
      .send({ items: [{ rfqItemId, unitRate: 380, taxRate: 18, freightAmount: 0 }] })
      .expect(200);

    await request(app)
      .post(`/api/v1/procurement/rfqs/${rfqId}/vendors/${vendor2Id}/quotes`)
      .set('Cookie', adminCookie)
      .send({ items: [{ rfqItemId, unitRate: 410, taxRate: 18, freightAmount: 0 }] })
      .expect(200);

    const csRes = await request(app)
      .get(`/api/v1/procurement/rfqs/${rfqId}/comparative-statement`)
      .set('Cookie', adminCookie);
    expect(csRes.status).toBe(200);
    const v1Quote = csRes.body.data.comparativeMatrix[0].vendorQuotes.find((q: any) => q.vendorId === vendor1Id);
    expect(v1Quote.isL1).toBe(true);

    const selRes = await request(app)
      .post(`/api/v1/procurement/rfqs/${rfqId}/select-vendor`)
      .set('Cookie', adminCookie)
      .send({ selectedVendorId: vendor1Id, justification: 'L1 lowest landed rate' });
    expect(selRes.status).toBe(200);
    expect(selRes.body.data.isL1).toBe(true);
  });

  it('9-11. Creates PO, submits, approves Tier 1, and dispatches PO', async () => {
    const poRes = await request(app)
      .post('/api/v1/procurement/purchase-orders')
      .set('Cookie', adminCookie)
      .send({
        projectId,
        vendorId: vendor1Id,
        requisitionId: prId,
        deliveryAddress: 'Whitefield Site',
        expectedDeliveryDate: new Date(Date.now() + 86400000 * 7).toISOString(),
        paymentTerms: 'NET 30',
        retentionPercentage: 5,
        items: [{ materialId, quantity: 100, unitRate: 380, taxRate: 18 }],
      });
    expect(poRes.status).toBe(201);
    poId = poRes.body.data.id;
    poItemId = poRes.body.data.items[0].id;

    await request(app)
      .post(`/api/v1/procurement/purchase-orders/${poId}/submit-approval`)
      .set('Cookie', adminCookie)
      .expect(200);

    // Separation of duties: creator cannot self-approve
    const selfApp = await request(app)
      .post(`/api/v1/procurement/purchase-orders/${poId}/approve`)
      .set('Cookie', adminCookie)
      .send({ comments: 'Self approval attempt' });
    expect(selfApp.status).toBe(403);

    const appPo = await request(app)
      .post(`/api/v1/procurement/purchase-orders/${poId}/approve`)
      .set('Cookie', approverCookie)
      .send({ comments: 'Tier 1 approved' });
    expect(appPo.status).toBe(200);
    expect(appPo.body.data.status).toBe('APPROVED');

    const dispPo = await request(app)
      .post(`/api/v1/procurement/purchase-orders/${poId}/dispatch`)
      .set('Cookie', adminCookie);
    expect(dispPo.status).toBe(200);
    expect(dispPo.body.data.status).toBe('DISPATCHED');
  });

  it('12-13. Records partial GRN (60) then remaining GRN (40) and verifies PO COMPLETED', async () => {
    const grn1 = await request(app)
      .post('/api/v1/procurement/grns')
      .set('Cookie', adminCookie)
      .send({
        poId,
        deliveryChallanNo: 'DC-PART-1',
        deliveryChallanDate: new Date().toISOString(),
        items: [{ poItemId, challanQty: 60, receivedQty: 60, acceptedQty: 60, rejectedQty: 0 }],
      });
    expect(grn1.status).toBe(201);

    const poAfterGrn1 = await request(app)
      .get(`/api/v1/procurement/purchase-orders/${poId}`)
      .set('Cookie', adminCookie);
    expect(poAfterGrn1.body.data.status).toBe('PARTIALLY_RECEIVED');

    const grn2 = await request(app)
      .post('/api/v1/procurement/grns')
      .set('Cookie', adminCookie)
      .send({
        poId,
        deliveryChallanNo: 'DC-PART-2',
        deliveryChallanDate: new Date().toISOString(),
        items: [{ poItemId, challanQty: 40, receivedQty: 40, acceptedQty: 40, rejectedQty: 0 }],
      });
    expect(grn2.status).toBe(201);

    const poAfterGrn2 = await request(app)
      .get(`/api/v1/procurement/purchase-orders/${poId}`)
      .set('Cookie', adminCookie);
    expect(poAfterGrn2.body.data.status).toBe('COMPLETED');
  });

  it('14-19. Records Vendor Invoice with 3-way match, records payments, and verifies dashboard metrics', async () => {
    const invRes = await request(app)
      .post('/api/v1/procurement/invoices')
      .set('Cookie', adminCookie)
      .send({
        poId,
        invoiceNumber: `INV-E2E-${Date.now()}`,
        invoiceDate: new Date().toISOString(),
        items: [{ poItemId, billedQty: 100, unitRate: 380, taxRate: 18 }],
      });
    expect(invRes.status).toBe(201);
    expect(invRes.body.data.matchStatus).toBe('PERFECT_MATCH');
    expect(invRes.body.data.status).toBe('VERIFIED');
    invoiceId = invRes.body.data.id;

    // Record Advance Payment
    await request(app)
      .post('/api/v1/procurement/payments')
      .set('Cookie', adminCookie)
      .send({
        vendorId: vendor1Id,
        poId,
        paymentType: 'ADVANCE',
        amount: 10000,
        paymentMode: 'NEFT',
        paymentReference: 'UTR-ADV-1',
        paymentDate: new Date().toISOString(),
      })
      .expect(201);

    // Record Progress Payment against Invoice
    await request(app)
      .post('/api/v1/procurement/payments')
      .set('Cookie', adminCookie)
      .send({
        vendorId: vendor1Id,
        poId,
        invoiceId,
        paymentType: 'PROGRESS',
        amount: 32598,
        paymentMode: 'RTGS',
        paymentReference: 'UTR-PROG-2',
        paymentDate: new Date().toISOString(),
      })
      .expect(201);

    // Verify Dashboard Metrics
    const metricsRes = await request(app)
      .get(`/api/v1/procurement/dashboard/metrics?projectId=${projectId}`)
      .set('Cookie', adminCookie);
    expect(metricsRes.status).toBe(200);
    expect(metricsRes.body.data.committedCost).toBe(44840);
    expect(metricsRes.body.data.receivedCost).toBe(38000);
    expect(metricsRes.body.data.invoicedCost).toBe(44840);
    expect(metricsRes.body.data.paidCost).toBe(42598);
  });

  it('20. Enforces cross-tenant organisation isolation', async () => {
    const res = await request(app)
      .get(`/api/v1/procurement/purchase-orders/${poId}`)
      .set('Cookie', otherCookie);
    expect(res.status).toBe(404);
  });
});
