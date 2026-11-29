import { z } from 'zod';

export const authUser = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  createdAt: z.string(),
});
export type AuthUser = z.infer<typeof authUser>;

/** Same shape for sign-in and sign-up. */
export const loginResponse = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  user: authUser,
});

export const meResponse = z.object({ user: authUser });

export const quota = z.object({ remaining: z.number(), limit: z.number() });
export type Quota = z.infer<typeof quota>;

export const mailConnection = z.object({
  connected: z.boolean(),
  senderEmail: z.string().optional(),
  connectedAt: z.string().optional(),
});
export type MailConnection = z.infer<typeof mailConnection>;

export const designation = z.object({ id: z.string(), name: z.string(), hasTemplate: z.boolean() });
export type Designation = z.infer<typeof designation>;
export const designations = z.array(designation);
export const designationSaved = z.object({ id: z.string(), name: z.string() });

const resumeSummary = z.object({ fileName: z.string(), bytes: z.number() });

export const templateSummary = z.object({
  id: z.string(),
  designationId: z.string(),
  designationName: z.string(),
  subject: z.string(),
  resume: resumeSummary,
});
export type TemplateSummary = z.infer<typeof templateSummary>;
export const templates = z.array(templateSummary);

export const template = templateSummary.extend({
  body: z.string(),
  resume: resumeSummary.extend({ uploadedAt: z.string().optional() }),
});
export type Template = z.infer<typeof template>;

export const testMail = z.object({ sendId: z.string() });

export const preview = z.object({
  to: z.string(),
  from: z.string(),
  subject: z.string(),
  body: z.string(),
  resume: resumeSummary,
  duplicate: z
    .object({ queuedAt: z.string(), designationName: z.string(), company: z.string() })
    .nullable(),
});
export type Preview = z.infer<typeof preview>;

export const SEND_STATUSES = ['queued', 'processing', 'sent', 'failed'] as const;
export type SendStatus = (typeof SEND_STATUSES)[number];

export const sendQueued = z.object({ id: z.string(), status: z.enum(SEND_STATUSES) });

export const sendItem = z.object({
  id: z.string(),
  hrEmail: z.string(),
  company: z.string(),
  designationName: z.string(),
  subject: z.string(),
  resumeFileName: z.string(),
  status: z.enum(SEND_STATUSES),
  attempts: z.number(),
  lastError: z.string().nullable(),
  queuedAt: z.string(),
  sentAt: z.string().nullable(),
});
export type SendItem = z.infer<typeof sendItem>;

export const sendsPage = z.object({
  items: z.array(sendItem),
  nextCursor: z.string().nullable(),
  summary: z.object({ total: z.number(), today: z.number(), failed: z.number() }),
});
export type SendsPage = z.infer<typeof sendsPage>;

export const loginEvent = z.object({
  id: z.string(),
  at: z.string(),
  success: z.boolean(),
  reason: z.enum(['ok', 'bad_password', 'locked', 'unknown_user']),
  deviceName: z.string(),
  ip: z.string(),
});
export type LoginEvent = z.infer<typeof loginEvent>;
export const loginHistoryPage = z.object({
  items: z.array(loginEvent),
  nextCursor: z.string().nullable(),
});
