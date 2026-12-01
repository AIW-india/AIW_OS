import { Router } from 'express';
import { arAndConfigRoutes } from './ar.routes.js';
import { expenseRoutes } from './expenses.routes.js';
import { payrollRoutes } from './payroll.routes.js';
import { contractorRoutes } from './contractors.routes.js';
import { financeAnalyticsRoutes } from './analytics.routes.js';

export const financeRoutes = Router();

financeRoutes.use('/', arAndConfigRoutes);
financeRoutes.use('/', expenseRoutes);
financeRoutes.use('/', payrollRoutes);
financeRoutes.use('/', contractorRoutes);
financeRoutes.use('/', financeAnalyticsRoutes);
