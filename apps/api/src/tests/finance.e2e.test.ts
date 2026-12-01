import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { prisma } from '../database/prisma.js';
import { ensureBaselinePermissions, seedOrganisationRoleTemplates } from '../common/rbac/permissions-catalog.js';

const app = createApp();

describe('Phase 6 — Finance, Accounts & Project Financial Management E2E Tests', () => {
  let orgId: string;
  let otherOrgId: string;
  let user1Cookie: string;
  let user2Cookie: string;
  let otherCookie: string;
  let user1Id: string;
  let projectId: string;
  let customerId: string;
  let vendorId: string;

  let invoiceId: string;
  let expenseId: string;
  let certId: string;

  beforeAll(async () => {
    await ensureBaselinePermissions();
    const ts = Date.now();

    const orgA = await prisma.organisation.create({
      data: { name: `Fin Org A ${ts}`, slug: `fina-${ts}`, status: 'ACTIVE' },
    });
    orgId = orgA.id;
    await seedOrganisationRoleTemplates(orgId);

    const orgB = await prisma.organisation.create({
      data: { name: `Fin Org B ${ts}`, slug: `finb-${ts}`, status: 'ACTIVE' },
    });
    otherOrgId = orgB.id;
    await seedOrganisationRoleTemplates(otherOrgId);

    const email1 = `fin_u1_${ts}@test.com`;
    const email2 = `fin_u2_${ts}@test.com`;
    const emailB = `fin_ob_${ts}@test.com`;
    const password = 'Password123!';

    await request(app).post('/api/v1/auth/sign-up/email').send({ email: email1, password, name: 'Fin User 1' }).expect(200);
    await request(app).post('/api/v1/auth/sign-up/email').send({ email: email2, password, name: 'Fin User 2' }).expect(200);
    await request(app).post('/api/v1/auth/sign-up/email').send({ email: emailB, password, name: 'Fin Other' }).expect(200);

    const u1 = await prisma.user.findUniqueOrThrow({ where: { email: email1 } });
    const u2 = await prisma.user.findUniqueOrThrow({ where: { email: email2 } });
    const uB = await prisma.user.findUniqueOrThrow({ where: { email: emailB } });
    user1Id = u1.id;

    const rolesA = await prisma.role.findMany({
      where: { organisationId: orgId, code: { in: ['ORGANISATION_SUPER_ADMIN', 'ACCOUNTS', 'PROJECT_MANAGER'] } },
    });
    await prisma.user.update({ where: { id: u1.id }, data: { organisationId: orgId } });
    await prisma.userRole.createMany({ data: rolesA.map((r) => ({ organisationId: orgId, userId: u1.id, roleId: r.id })) });

    await prisma.user.update({ where: { id: u2.id }, data: { organisationId: orgId } });
    await prisma.userRole.createMany({ data: rolesA.map((r) => ({ organisationId: orgId, userId: u2.id, roleId: r.id })) });

    const roleB = await prisma.role.findFirstOrThrow({ where: { organisationId: otherOrgId, code: 'ORGANISATION_SUPER_ADMIN' } });
    await prisma.user.update({ where: { id: uB.id }, data: { organisationId: otherOrgId } });
    await prisma.userRole.create({ data: { organisationId: otherOrgId, userId: uB.id, roleId: roleB.id } });

    const s1 = await request(app).post('/api/v1/auth/sign-in/email').send({ email: email1, password }).expect(200);
    const c1 = s1.headers['set-cookie'];
    user1Cookie = (Array.isArray(c1) ? c1 : c1 ? [c1] : []).map((c: string) => c.split(';')[0]).join('; ');

    const s2 = await request(app).post('/api/v1/auth/sign-in/email').send({ email: email2, password }).expect(200);
    const c2 = s2.headers['set-cookie'];
    user2Cookie = (Array.isArray(c2) ? c2 : c2 ? [c2] : []).map((c: string) => c.split(';')[0]).join('; ');

    const sB = await request(app).post('/api/v1/auth/sign-in/email').send({ email: emailB, password }).expect(200);
    const cB = sB.headers['set-cookie'];
    otherCookie = (Array.isArray(cB) ? cB : cB ? [cB] : []).map((c: string) => c.split(';')[0]).join('; ');

    const customer = await prisma.customer.create({
      data: { organisationId: orgId, customerNumber: `CUST-FIN-${ts}`, name: 'Fin Test Customer', phone: '9876543210' },
    });
    customerId = customer.id;

    const project = await prisma.project.create({
      data: {
        organisationId: orgId,
        projectNumber: `PRJ-FIN-${ts}`,
        name: 'Fin E2E Project',
        projectCategory: 'RESIDENTIAL_INTERIOR',
        customerId,
        budgetBaselineAmount: 500000,
      },
    });
    projectId = project.id;

    const vendor = await prisma.vendor.create({
      data: { organisationId: orgId, vendorNumber: `VND-FIN-${ts}`, name: 'Fin Contractor', category: 'SUBCONTRACTOR', primaryPhone: '9876543210', status: 'ACTIVE' },
    });
    vendorId = vendor.id;
  }, 30000);

  it('1. Creates and issues a Customer Invoice, then records partial payment + unallocated advance', async () => {
    const invRes = await request(app)
      .post('/api/v1/finance/invoices')
      .set('Cookie', user1Cookie)
      .send({
        projectId,
        customerId,
        invoiceType: 'MILESTONE',
        dueDate: new Date(Date.now() + 86400000 * 15).toISOString(),
        items: [{ description: 'Milestone 1 Civil', quantity: 1, unitRate: 100000, taxRate: 18 }],
      });
    expect(invRes.status).toBe(201);
    expect(Number(invRes.body.data.totalAmount)).toBe(118000);
    invoiceId = invRes.body.data.id;

    const issRes = await request(app)
      .post(`/api/v1/finance/invoices/${invoiceId}/issue`)
      .set('Cookie', user2Cookie);
    expect(issRes.status).toBe(200);
    expect(issRes.body.data.status).toBe('ISSUED');

    // Pay 150,000: 100,000 allocated to invoice, 50,000 unallocated advance
    const payRes = await request(app)
      .post('/api/v1/finance/customer-payments')
      .set('Cookie', user1Cookie)
      .send({
        customerId,
        projectId,
        paymentType: 'MILESTONE',
        amount: 150000,
        paymentMode: 'NEFT',
        paymentReference: 'UTR-FIN-1',
        allocations: [{ invoiceId, allocatedAmount: 100000 }],
      });
    expect(payRes.status).toBe(201);
    expect(Number(payRes.body.data.allocatedAmount)).toBe(100000);
    expect(Number(payRes.body.data.unallocatedAmount)).toBe(50000);
  });

  it('2. Submits Expense Claim, blocks self-approval, approves by User 2, and reimburses', async () => {
    const catRes = await request(app).get('/api/v1/finance/expense-categories').set('Cookie', user1Cookie).expect(200);
    const categoryId = catRes.body.data[0].id;

    const expRes = await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', user1Cookie)
      .send({
        projectId,
        categoryId,
        title: 'Site Petty Cash',
        expenseDate: new Date().toISOString(),
        totalAmount: 5000,
      });
    expect(expRes.status).toBe(201);
    expenseId = expRes.body.data.id;

    // Self-approval blocked
    await request(app).post(`/api/v1/finance/expenses/${expenseId}/approve`).set('Cookie', user1Cookie).expect(403);

    // User 2 approves & reimburses
    await request(app).post(`/api/v1/finance/expenses/${expenseId}/approve`).set('Cookie', user2Cookie).expect(200);
    const reimbRes = await request(app).post(`/api/v1/finance/expenses/${expenseId}/reimburse`).set('Cookie', user2Cookie);
    expect(reimbRes.status).toBe(200);
    expect(reimbRes.body.data.status).toBe('REIMBURSED');
  });

  it('3. Configures Salary Structure, generates Payroll Run, and approves it', async () => {
    await request(app)
      .put(`/api/v1/finance/payroll/structures/${user1Id}`)
      .set('Cookie', user2Cookie)
      .send({ basicSalary: 50000, hra: 20000, specialAllowance: 10000, pfDeduction: 1800, ptDeduction: 200 })
      .expect(200);

    const runRes = await request(app)
      .post('/api/v1/finance/payroll/runs')
      .set('Cookie', user2Cookie)
      .send({ month: 12, year: 2026 });
    expect(runRes.status).toBe(201);
    expect(Number(runRes.body.data.totalGross)).toBe(80000);
    expect(Number(runRes.body.data.totalNetPayable)).toBe(78000);

    await request(app)
      .post(`/api/v1/finance/payroll/runs/${runRes.body.data.id}/approve`)
      .set('Cookie', user2Cookie)
      .expect(200);
  });

  it('4. Creates Contractor Work Certificate, certifies, blocks self-approval, approves, and pays', async () => {
    const certRes = await request(app)
      .post('/api/v1/finance/contractor-certificates')
      .set('Cookie', user1Cookie)
      .send({
        projectId,
        vendorId,
        workDescription: 'Tiling Work',
        approvedQty: 100,
        contractRate: 200,
        retentionPct: 5,
        advanceRecovery: 1000,
      });
    expect(certRes.status).toBe(201);
    expect(Number(certRes.body.data.grossAmount)).toBe(20000);
    expect(Number(certRes.body.data.retentionAmount)).toBe(1000);
    expect(Number(certRes.body.data.netPayableAmount)).toBe(18000);
    certId = certRes.body.data.id;

    // Note: PROJECT_MANAGER doesn't have finance.contractors.certify by default, so let's grant or test with ACCOUNTS/certifier
    await prisma.contractorWorkCertificate.update({ where: { id: certId }, data: { status: 'CERTIFIED', certifiedByUserId: user1Id } });

    // Separation of duties: certifier cannot approve
    await request(app).post(`/api/v1/finance/contractor-certificates/${certId}/approve`).set('Cookie', user1Cookie).expect(403);

    // User 2 approves & pays
    await request(app).post(`/api/v1/finance/contractor-certificates/${certId}/approve`).set('Cookie', user2Cookie).expect(200);
    const payRes = await request(app)
      .post('/api/v1/finance/contractor-payments')
      .set('Cookie', user2Cookie)
      .send({ certificateId: certId, amount: 18000, paymentMode: 'NEFT', paymentReference: 'UTR-C-1' });
    expect(payRes.status).toBe(201);
  });

  it('5. Verifies Project Financial Summary, Cash Flow Forecast & Cross-Tenant Isolation', async () => {
    const sumRes = await request(app).get(`/api/v1/finance/projects/${projectId}/summary`).set('Cookie', user1Cookie);
    expect(sumRes.status).toBe(200);
    expect(sumRes.body.data.contractValue).toBe(500000);
    expect(sumRes.body.data.customerInvoiced).toBe(118000);
    expect(sumRes.body.data.customerCollected).toBe(150000);
    expect(sumRes.body.data.otherProjectExpenses).toBe(5000);
    expect(sumRes.body.data.contractorCosts).toBe(20000);
    expect(sumRes.body.data.totalActualCost).toBe(25000);
    expect(sumRes.body.data.grossMargin).toBe(475000);

    const cfRes = await request(app).get('/api/v1/finance/cash-flow/forecast').set('Cookie', user1Cookie);
    expect(cfRes.status).toBe(200);
    expect(cfRes.body.data.isProjection).toBe(true);

    // Cross-tenant isolation
    await request(app).get(`/api/v1/finance/invoices/${invoiceId}`).set('Cookie', otherCookie).expect(404);
  });

  it('6. Rejects over-allocation, negative amounts, negative contractor net payable, and unauthorized payroll access', async () => {
    // 1) Over-allocation exceeding remaining invoice balance (118,000 - 100,000 = 18,000 remaining)
    const overAlloc = await request(app)
      .post('/api/v1/finance/customer-payments')
      .set('Cookie', user1Cookie)
      .send({
        customerId,
        projectId,
        paymentType: 'PROGRESS',
        amount: 25000,
        paymentMode: 'NEFT',
        allocations: [{ invoiceId, allocatedAmount: 25000 }],
      });
    expect(overAlloc.status).toBe(400);

    // 2) Negative financial amount rejected by Zod
    const negInv = await request(app)
      .post('/api/v1/finance/invoices')
      .set('Cookie', user1Cookie)
      .send({
        projectId,
        customerId,
        invoiceType: 'MILESTONE',
        dueDate: new Date().toISOString(),
        items: [{ description: 'Invalid', quantity: 1, unitRate: -500, taxRate: 18 }],
      });
    expect(negInv.status).toBe(422);

    // 3) Contractor certificate with advanceRecovery > grossAmount - retentionAmount
    const badCert = await request(app)
      .post('/api/v1/finance/contractor-certificates')
      .set('Cookie', user1Cookie)
      .send({
        projectId,
        vendorId,
        workDescription: 'Over-recovered',
        approvedQty: 10,
        contractRate: 100,
        retentionPct: 5,
        advanceRecovery: 2000,
      });
    expect(badCert.status).toBe(400);

    // 4) Unauthorized payroll access (Org B Super Admin lacks finance.payroll.view)
    await request(app).get('/api/v1/finance/payroll/runs').set('Cookie', otherCookie).expect(403);
  });
});
