import { z } from 'zod';
import { UserRoleSchema } from '../enums.js';

export const PhoneE164Schema = z
  .string()
  .regex(/^\+[1-9]\d{7,14}$/, 'Phone must be valid E.164 format (e.g. +14155551234)');

export const DeviceFingerprintSchema = z.string().min(8).max(128);

export const OtpRequestSchema = z
  .object({
    phone: PhoneE164Schema,
  })
  .strict();
export type OtpRequest = z.infer<typeof OtpRequestSchema>;

export const OtpVerifySchema = z
  .object({
    phone: PhoneE164Schema,
    code: z.string().regex(/^\d{6}$/, 'OTP code must be 6 digits'),
    displayName: z.string().min(2).max(60).optional(),
    deviceFingerprint: DeviceFingerprintSchema,
    homeLocation: z
      .object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
      })
      .strict()
      .optional(),
    neighborhoodLabel: z.string().min(2).max(80).optional(),
  })
  .strict();
export type OtpVerify = z.infer<typeof OtpVerifySchema>;

export const RefreshTokenRequestSchema = z
  .object({
    refreshToken: z.string().min(32).max(256),
    deviceFingerprint: DeviceFingerprintSchema,
  })
  .strict();
export type RefreshTokenRequest = z.infer<typeof RefreshTokenRequestSchema>;

export const LogoutRequestSchema = z
  .object({
    refreshToken: z.string().min(32).max(256).optional(),
  })
  .strict();
export type LogoutRequest = z.infer<typeof LogoutRequestSchema>;

/**
 * Public user profile DTO.
 * Strictly omits home_location, phone_hash, and phone_encrypted.
 */
export const PublicUserSchema = z.object({
  id: z.string().uuid(),
  displayName: z.string(),
  avatarUrl: z.string().url().nullable(),
  neighborhoodLabel: z.string().nullable(),
  role: UserRoleSchema,
  itemsGivenCount: z.number().int().nonnegative(),
  itemsReceivedCount: z.number().int().nonnegative(),
  noShowCount: z.number().int().nonnegative(),
  reliabilityScore: z.number().min(0).max(100),
  createdAt: z.string().datetime(),
});
export type PublicUser = z.infer<typeof PublicUserSchema>;

export const AuthTokensResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresInSeconds: z.number().int().positive(),
  user: PublicUserSchema,
});
export type AuthTokensResponse = z.infer<typeof AuthTokensResponseSchema>;
