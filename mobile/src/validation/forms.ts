/**
 * Form validation for every screen, with zod (used by react-hook-form through
 * @hookform/resolvers). The limits mirror the backend's zod schemas so the app
 * catches mistakes before a request is sent; the server still checks everything.
 */
import { z } from 'zod';

export const LIMITS = {
  email: 254,
  password: { min: 8, max: 200 },
  personName: 80,
  designation: { min: 2, max: 80 },
  company: 100,
  subject: 200,
  body: 5000,
  secret: { min: 16, max: 200 },
  scriptUrl: 500,
  resumeBytes: 5 * 1024 * 1024,
} as const;

export const SCRIPT_URL_PREFIX = 'https://script.google.com/macros/s/';

// ---------- building blocks ----------

const email = z
  .string()
  .trim()
  .min(1, { error: 'Enter an email address.' })
  .max(LIMITS.email, { error: 'That email is too long.' })
  .pipe(z.email({ error: 'Enter a valid email address.' }));

/** A password being chosen: the server also blocks the 10k most common ones. */
const newPassword = z
  .string()
  .min(LIMITS.password.min, { error: `At least ${LIMITS.password.min} characters.` })
  .max(LIMITS.password.max, { error: `At most ${LIMITS.password.max} characters.` });

/** A password being typed to prove who you are: only "not empty". */
const existingPassword = z
  .string()
  .min(1, { error: 'Enter your password.' })
  .max(LIMITS.password.max);

const personName = z
  .string()
  .trim()
  .min(1, { error: 'Enter your name.' })
  .max(LIMITS.personName, { error: `At most ${LIMITS.personName} characters.` });

const confirmError = { path: ['confirm'], error: 'Passwords do not match.' };

/** A picker value: null until something is chosen. */
const requiredChoice = (message: string) =>
  z
    .string()
    .nullable()
    .pipe(z.string({ error: message }).min(1, { error: message }));

// ---------- auth ----------

export const loginSchema = z.object({ email, password: existingPassword });
export type LoginForm = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({ name: personName, email, password: newPassword, confirm: z.string() })
  .refine((v) => v.password === v.confirm, confirmError);
export type RegisterForm = z.infer<typeof registerSchema>;

export const forgotSchema = z.object({ email });
export type ForgotForm = z.infer<typeof forgotSchema>;

export const resetSchema = z
  .object({
    code: z.string().regex(/^\d{6}$/, { error: 'Enter the 6-digit code from the email.' }),
    newPassword,
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, confirmError);
export type ResetForm = z.infer<typeof resetSchema>;

export const changePasswordSchema = z
  .object({ currentPassword: existingPassword, newPassword, confirm: z.string() })
  .refine((v) => v.newPassword === v.confirm, confirmError)
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ['newPassword'],
    error: 'Choose a password different from the current one.',
  });
export type ChangePasswordForm = z.infer<typeof changePasswordSchema>;

export const profileSchema = z.object({ name: personName });
export type ProfileForm = z.infer<typeof profileSchema>;

export const deleteAccountSchema = z.object({
  password: z.string().min(1, { error: 'Enter your password to confirm.' }),
});
export type DeleteAccountForm = z.infer<typeof deleteAccountSchema>;

// ---------- mail connection ----------

export const mailConnectionSchema = z.object({
  scriptUrl: z
    .string()
    .trim()
    .min(1, { error: 'Paste the web app URL.' })
    .max(LIMITS.scriptUrl)
    .refine((u) => u.startsWith(SCRIPT_URL_PREFIX) && u.endsWith('/exec') && !/\s/.test(u), {
      error: 'Use the web app URL: https://script.google.com/macros/s/…/exec',
    }),
  secret: z
    .string()
    .min(LIMITS.secret.min, {
      error: `The secret must be at least ${LIMITS.secret.min} characters.`,
    })
    .max(LIMITS.secret.max, { error: `At most ${LIMITS.secret.max} characters.` }),
});
export type MailConnectionForm = z.infer<typeof mailConnectionSchema>;

// ---------- content ----------

export const designationName = z
  .string()
  .trim()
  .min(LIMITS.designation.min, { error: `Use at least ${LIMITS.designation.min} characters.` })
  .max(LIMITS.designation.max, { error: `Use at most ${LIMITS.designation.max} characters.` });

export const designationSchema = z.object({ name: designationName });
export type DesignationForm = z.infer<typeof designationSchema>;

export const sendSchema = z.object({
  hrEmail: email,
  company: z
    .string()
    .trim()
    .min(1, { error: 'Company name is required.' })
    .max(LIMITS.company, { error: `Use at most ${LIMITS.company} characters.` }),
  designationId: requiredChoice('Choose a designation.'),
});
/** Before validation the designation may still be unset (null). */
export type SendFormInput = z.input<typeof sendSchema>;
export type SendForm = z.output<typeof sendSchema>;

export const pickedPdf = z.object({
  uri: z.string().min(1),
  name: z.string().min(1),
  size: z.number().max(LIMITS.resumeBytes, { error: 'The resume must be 5 MB or smaller.' }),
});

/** Only {{company}} is filled in; any other {{...}} would reach the recruiter as typed. */
const PLACEHOLDER = /\{\{[^{}]*\}\}/g;
const onlyCompanyToken = (text: string) =>
  (text.match(PLACEHOLDER) ?? []).every((p) => /^\{\{\s*company\s*\}\}$/i.test(p));
const onlyCompanyError = {
  error: 'Only {{company}} can be used. Remove other {{...}} placeholders.',
};

/** New templates need a resume; when editing, keeping the current one is fine. */
export const templateSchema = (isNew: boolean) =>
  z
    .object({
      designationId: requiredChoice('Choose a designation.'),
      subject: z
        .string()
        .trim()
        .min(1, { error: 'Enter a subject.' })
        .max(LIMITS.subject, { error: `Use at most ${LIMITS.subject} characters.` })
        .refine(onlyCompanyToken, onlyCompanyError),
      body: z
        .string()
        .refine((b) => b.trim().length > 0, { error: 'Write the email body.' })
        .refine((b) => b.length <= LIMITS.body, {
          error: `Use at most ${LIMITS.body} characters.`,
        })
        .refine(onlyCompanyToken, onlyCompanyError),
      resume: pickedPdf.nullable(),
    })
    .refine((v) => !isNew || v.resume !== null, {
      path: ['resume'],
      error: 'Attach your resume PDF.',
    });
export type TemplateFormInput = z.input<ReturnType<typeof templateSchema>>;
export type TemplateForm = z.output<ReturnType<typeof templateSchema>>;
