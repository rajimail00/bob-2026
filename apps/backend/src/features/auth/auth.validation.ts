import { z } from "zod";
import { SAVED_ADDRESS_SLOTS, SUPPORTED_LOCALES } from "./auth.model.js";

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  locale: z.enum(SUPPORTED_LOCALES).default("en"),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const verifyEmailSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  code: z.string().length(6, "Enter the 6-digit code"),
});
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1, "Password is required"),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = forgotPasswordSchema.extend({
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});
export type RefreshInput = z.infer<typeof refreshSchema>;

export const createProfileSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required").max(60),
  lastName: z.string().trim().min(1, "Last name is required").max(60),
  photoUrl: z.string().url().nullable().optional(),
  phone: z.string().trim().max(30).optional(),
});
export type CreateProfileInput = z.infer<typeof createProfileSchema>;

export const workerProfileSchema = z.object({
  categories: z.array(z.string().min(1)).min(1, "Choose at least one category").max(5, "Choose up to 5 categories"),
  serviceHours: z.enum(["standard", "24h"]).default("standard"),
});
export type WorkerProfileInput = z.infer<typeof workerProfileSchema>;

export const notificationPreferencesSchema = z
  .object({
    newApplicant: z.boolean().optional(),
    newMessage: z.boolean().optional(),
    offers: z.boolean().optional(),
    applicationUpdates: z.boolean().optional(),
    jobStatusChanges: z.boolean().optional(),
    jobEdits: z.boolean().optional(),
    cancellations: z.boolean().optional(),
    completions: z.boolean().optional(),
    jobWon: z.boolean().optional(),
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one notification preference.");
export type NotificationPreferencesInput = z.infer<typeof notificationPreferencesSchema>;

export const localePreferenceSchema = z
  .object({ locale: z.enum(SUPPORTED_LOCALES) })
  .strict();
export type LocalePreferenceInput = z.infer<typeof localePreferenceSchema>;

export const savedAddressSchema = z.object({
  label: z.string().trim().min(1).max(60).optional(),
  address: z.string().trim().min(1, "Address is required").max(300),
  addressDetails: z.string().trim().max(200).optional().default(""),
  location: z.object({
    lat: z.number().finite().min(-90).max(90),
    lng: z.number().finite().min(-180).max(180),
  }).strict(),
}).strict();
export type SavedAddressInput = z.infer<typeof savedAddressSchema>;

export const savedAddressKeySchema = z
  .string()
  .trim()
  .regex(/^(home|work|other|custom_[0-9a-f-]{36})$/, "Invalid saved address.");
export type SavedAddressKeyInput = z.infer<typeof savedAddressKeySchema>;

export const createSavedAddressSchema = savedAddressSchema.extend({
  label: z.string().trim().min(1, "Address name is required").max(60),
});
export type CreateSavedAddressInput = z.infer<typeof createSavedAddressSchema>;

export const pushTokenSchema = z
  .object({
    token: z.string().trim().min(10).max(4096),
  })
  .strict();
export type PushTokenInput = z.infer<typeof pushTokenSchema>;
