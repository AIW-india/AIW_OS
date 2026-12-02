import crypto from 'node:crypto';
import os from 'node:os';
import { workerPrisma, workerStorage } from './config.js';
import {
  generateMonthlyAttendanceReports,
  purgeExpiredAttendanceSelfies,
  purgeExpiredPendingSelfies,
} from './attendance-maintenance.js';
import { processStorageOutboxBatch } from './storage-outbox.js';

const OUTBOX_POLL_MS = 30 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const workerInstanceId = `worker-${os.hostname()}-${process.pid}-${crypto.randomUUID().slice(0, 8)}`;

let outboxRunning = false;
let dailyRunning = false;

async function runStorageAndPendingCleanupTick(): Promise<void> {
  if (outboxRunning) return;
  outboxRunning = true;
  try {
    await purgeExpiredPendingSelfies(workerPrisma);
    await processStorageOutboxBatch(workerPrisma, workerStorage, workerInstanceId);
  } catch (err) {
    console.error('[Worker] Storage outbox / pending selfie cleanup tick failed:', err);
  } finally {
    outboxRunning = false;
  }
}

async function runDailyAttendanceMaintenance(): Promise<void> {
  if (dailyRunning) return;
  dailyRunning = true;
  const now = new Date();
  try {
    if (now.getUTCDate() === 1) {
      await generateMonthlyAttendanceReports(now, workerPrisma, workerStorage);
    }
    await purgeExpiredAttendanceSelfies(now, workerPrisma);
  } catch (err) {
    console.error('[Worker] Daily attendance maintenance failed:', err);
  } finally {
    dailyRunning = false;
  }
}

console.log(
  `[Worker] AIW OS Worker initialized (${workerInstanceId}) — storage outbox & attendance scheduler active.`,
);

if (process.env.RUN_ATTENDANCE_MAINTENANCE_ON_START === 'true') {
  void runDailyAttendanceMaintenance();
  void runStorageAndPendingCleanupTick();
}

const outboxTimer = setInterval(() => {
  void runStorageAndPendingCleanupTick();
}, OUTBOX_POLL_MS);

const dailyTimer = setInterval(() => {
  void runDailyAttendanceMaintenance();
}, ONE_DAY_MS);

async function shutdown(signal: string): Promise<void> {
  console.log(`\n[Worker] Received ${signal}, shutting down gracefully...`);
  clearInterval(outboxTimer);
  clearInterval(dailyTimer);
  await workerPrisma.$disconnect();
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
