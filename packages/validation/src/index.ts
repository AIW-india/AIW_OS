import { z } from 'zod';

/**
 * UUID parameter schema
 */
export const UuidSchema = z.string().uuid({ message: 'Invalid UUID format' });

export const IdParamSchema = z.object({
  id: UuidSchema,
});

/**
 * Pagination query schema per AIW OS API specification
 */
export const PaginationQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1))
    .pipe(z.number().int().min(1).default(1)),
  pageSize: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 25))
    .pipe(z.number().int().min(1).max(100).default(25)),
  sort: z.string().optional(),
  order: z.enum(['asc', 'desc']).optional().default('asc'),
});

/**
 * Environment configuration validation schema
 */
export const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z
      .string()
      .optional()
      .transform((val) => (val ? parseInt(val, 10) : 5000))
      .pipe(z.number().default(5000)),
    API_VERSION: z.string().default('v1'),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),
    DATABASE_URL: z.string().optional(),
    DIRECT_URL: z.string().optional(),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
    STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
    STORAGE_LOCAL_ROOT: z
      .string()
      .trim()
      .min(1, 'STORAGE_LOCAL_ROOT cannot be empty')
      .default('./uploads'),
    STORAGE_BUCKET: z.string().optional(),
    STORAGE_REGION: z.string().optional(),
    STORAGE_ENDPOINT: z.string().optional(),
    STORAGE_ACCESS_KEY_ID: z.string().optional(),
    STORAGE_SECRET_ACCESS_KEY: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.STORAGE_PROVIDER === 's3') {
      const requiredS3Fields = [
        'STORAGE_BUCKET',
        'STORAGE_REGION',
        'STORAGE_ENDPOINT',
        'STORAGE_ACCESS_KEY_ID',
        'STORAGE_SECRET_ACCESS_KEY',
      ] as const;

      for (const field of requiredS3Fields) {
        if (!data[field] || !data[field]!.trim()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [field],
            message: `${field} is required when STORAGE_PROVIDER=s3`,
          });
        }
      }

      if (data.STORAGE_ENDPOINT && data.STORAGE_ENDPOINT.trim()) {
        const normalized = data.STORAGE_ENDPOINT.trim().replace(/\/+$/, '');
        let validUrl = false;
        try {
          new URL(normalized);
          validUrl = true;
        } catch {
          validUrl = false;
        }
        if (!validUrl || !normalized.endsWith('/storage/v1/s3')) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['STORAGE_ENDPOINT'],
            message: 'STORAGE_ENDPOINT must be a valid URL ending with /storage/v1/s3',
          });
        }
      }
    }
  });

export type EnvConfig = z.infer<typeof EnvSchema>;
