import { z } from 'zod';

export const UpsertWorkforceProfileSchema = z.object({
  workerType: z.enum(['EMPLOYEE', 'CONTRACTOR_WORKER']).default('EMPLOYEE'),
  vendorId: z.string().uuid().optional().nullable(),
  tradeSkill: z.string().max(100).optional().nullable(),
  employeeCode: z.string().max(50).optional().nullable(),
  emergencyContact: z.string().max(50).optional().nullable(),
  status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']).default('ACTIVE'),
});

export const CreateSiteAssignmentSchema = z.object({
  projectId: z.string().uuid(),
  userId: z.string().uuid(),
  shiftCode: z.enum(['DAY', 'NIGHT', 'GENERAL']).default('GENERAL'),
});

export const CheckInSchema = z.object({
  projectId: z.string().uuid(),
  shiftCode: z.enum(['DAY', 'NIGHT', 'GENERAL', 'OVERTIME']).default('GENERAL'),
  selfieKey: z.string().max(500).optional().nullable(),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  accuracyMeters: z.number().min(0).optional().nullable(),
});

export const CheckOutSchema = z.object({
  selfieKey: z.string().max(500).optional().nullable(),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
});

export const CorrectAttendanceSchema = z.object({
  correctedCheckInTime: z.string().datetime(),
  correctedCheckOutTime: z.string().datetime().optional().nullable(),
  reason: z.string().min(3).max(500),
});

export const CreateLeaveRequestSchema = z.object({
  leaveTypeId: z.string().uuid(),
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
  isHalfDay: z.boolean().default(false),
  halfDaySession: z.enum(['FIRST_HALF', 'SECOND_HALF']).optional().nullable(),
  reason: z.string().min(3).max(500),
});
