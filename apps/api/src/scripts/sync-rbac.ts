import { ensureBaselinePermissions, syncSuperAdminPermissions } from '../common/rbac/permissions-catalog.js';

async function main() {
  console.log('Ensuring baseline permissions and synchronizing super admin...');
  await ensureBaselinePermissions();
  await syncSuperAdminPermissions();
  console.log('RBAC sync completed successfully!');
  process.exit(0);
}

main().catch((err) => {
  console.error('RBAC sync failed:', err);
  process.exit(1);
});
