/**
 * AIW OS Background Worker
 * Handles scheduled monthly attendance reports and selfie retention cleanup.
 */
import {
  generateMonthlyAttendanceReports,
  purgeExpiredAttendanceSelfies,
} from './attendance-maintenance.js';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

async function runDailyAttendanceMaintenance() {
  const now = new Date();
  try {
    if (now.getUTCDate() === 1) {
      await generateMonthlyAttendanceReports(now);
    }
    await purgeExpiredAttendanceSelfies(now);
  } catch (err) {
    console.error('[Worker] Attendance maintenance failed:', err);
  }
}

console.log('[Worker] AIW OS Worker initialized (attendance report & selfie retention scheduler active).');

if (process.env.RUN_ATTENDANCE_MAINTENANCE_ON_START === 'true') {
  void runDailyAttendanceMaintenance();
}

setInterval(() => {
  void runDailyAttendanceMaintenance();
}, ONE_DAY_MS);
