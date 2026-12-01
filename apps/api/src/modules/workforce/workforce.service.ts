import { prisma } from '../../database/prisma.js';
import { Prisma } from '@prisma/client';
import type { Request, Response, NextFunction } from 'express';

export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<any>) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

export function calculateWorkHours(checkIn: Date, checkOut: Date): Prisma.Decimal {
  const diffMs = Math.max(0, checkOut.getTime() - checkIn.getTime());
  const hours = diffMs / (1000 * 60 * 60);
  return new Prisma.Decimal(hours).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

export async function getOrganisationAttendanceConfig(organisationId: string) {
  let config = await prisma.organisationAttendanceConfig.findUnique({
    where: { organisationId },
  });

  if (!config) {
    config = await prisma.organisationAttendanceConfig.create({
      data: {
        organisationId,
        workHoursPerDay: new Prisma.Decimal(8.0),
        halfDayThresholdHours: new Prisma.Decimal(4.0),
        requireSelfie: true,
        requireGps: true,
      },
    });
  }

  return config;
}
