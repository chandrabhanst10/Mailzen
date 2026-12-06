import { randomUUID } from 'node:crypto';
import type { Types } from 'mongoose';
import type { UserDoc } from '../models/User.js';
import { Designation } from '../models/Designation.js';
import { Template } from '../models/Template.js';
import { Send, type SendDoc } from '../models/Send.js';
import { relayConfigOf } from './mailConnection.js';
import { getQuota } from './quota.js';
import type { MailRelay } from './mailRelay.js';
import { leftoverPlaceholders, renderCompany } from '../utils/render.js';
import { AppError } from '../utils/errors.js';
import { isDuplicateKeyError } from '../utils/mongo.js';

export const mailNotConnected = (): AppError =>
  new AppError(409, 'MAIL_NOT_CONNECTED', 'Connect Gmail first (Settings → Mail sending).');

const noTemplate = (): AppError =>
  new AppError(409, 'NO_TEMPLATE', 'This designation has no email template yet.');

export interface Draft {
  to: string;
  from: string;
  /** The From name the recruiter sees: the account holder's own name. */
  fromName: string;
  company: string;
  designationId: Types.ObjectId;
  designationName: string;
  templateId: Types.ObjectId;
  subject: string;
  body: string;
  resumePublicId: string;
  resumeFileName: string;
  resumeBytes: number;
}

/** Resolves the template for a designation and renders {{company}}. */
export async function buildDraft(
  user: UserDoc,
  input: { hrEmail: string; company: string; designationId: string },
): Promise<Draft> {
  const mc = user.mailConnection;
  if (!mc) throw mailNotConnected();
  const designation = await Designation.findOne({ _id: input.designationId, userId: user._id });
  if (!designation) throw new AppError(404, 'DESIGNATION_NOT_FOUND', 'Designation not found.');
  const template = await Template.findOne({ userId: user._id, designationId: designation._id });
  if (!template) throw noTemplate();
  const subject = renderCompany(template.subject, input.company);
  const body = renderCompany(template.body, input.company);
  // A leftover "{{...}}" would show the recruiter that the mail came from a template.
  const leftover = leftoverPlaceholders(`${subject}\n${body}`);
  if (leftover.length > 0) {
    throw new AppError(
      400,
      'UNFILLED_PLACEHOLDER',
      `Your template still contains ${leftover.join(', ')}. Edit the template before sending.`,
      { placeholders: leftover },
    );
  }
  const resume = template.resume ?? user.resume;
  if (!resume) {
    throw new AppError(409, 'NO_RESUME', 'Upload your resume first (Settings → Resume).');
  }
  return {
    to: input.hrEmail.trim().toLowerCase(),
    from: mc.senderEmail,
    fromName: user.name,
    company: input.company,
    designationId: designation._id,
    designationName: designation.name,
    templateId: template._id,
    subject,
    body,
    resumePublicId: resume.publicId,
    resumeFileName: resume.fileName,
    resumeBytes: resume.bytes,
  };
}

/** Latest earlier send to the same address (for the duplicate warning). */
export function findPreviousSend(userId: Types.ObjectId, hrEmail: string) {
  return Send.findOne({ userId, hrEmail: hrEmail.trim().toLowerCase() })
    .sort({ queuedAt: -1, _id: -1 })
    .lean();
}

export async function assertQuotaLeft(
  user: UserDoc,
  limit: number,
  relay: MailRelay,
  encryptionKey: string,
): Promise<void> {
  const { remaining } = await getQuota(user._id, limit, relay, relayConfigOf(user, encryptionKey));
  if (remaining < 1) {
    throw new AppError(
      429,
      'DAILY_LIMIT_REACHED',
      `Today's limit of ${limit} emails is used up. Try again later.`,
    );
  }
}

/**
 * Queues a send. Idempotent on clientRequestId: the same id returns the existing send
 * (created: false) without queuing a second mail.
 */
export async function queueSend(
  user: UserDoc,
  clientRequestId: string,
  draft: Draft,
): Promise<{ send: SendDoc; created: boolean }> {
  const now = new Date();
  try {
    const send = await Send.create({
      userId: user._id,
      clientRequestId,
      hrEmail: draft.to,
      company: draft.company,
      designationId: draft.designationId,
      designationName: draft.designationName,
      templateId: draft.templateId,
      subject: draft.subject,
      body: draft.body,
      resumePublicId: draft.resumePublicId,
      resumeFileName: draft.resumeFileName,
      status: 'queued',
      attempts: 0,
      nextAttemptAt: now,
      lockedAt: null,
      lastError: null,
      queuedAt: now,
      sentAt: null,
    });
    return { send, created: true };
  } catch (err: unknown) {
    if (!isDuplicateKeyError(err)) throw err;
    const existing = await Send.findOne({ userId: user._id, clientRequestId });
    if (!existing) throw err;
    return { send: existing, created: false };
  }
}

export function findByClientRequestId(userId: Types.ObjectId, clientRequestId: string) {
  return Send.findOne({ userId, clientRequestId });
}

export interface QuotaDeps {
  relay: MailRelay;
  encryptionKey: string;
  dailyLimit: number;
}

export const TEST_COMPANY = 'Test Company';

/** Queues the template as a normal send to my own sender address, company "Test Company". */
export async function queueTestMail(
  user: UserDoc,
  templateId: Types.ObjectId,
  deps: QuotaDeps,
): Promise<SendDoc> {
  const mc = user.mailConnection;
  if (!mc) throw mailNotConnected();
  const template = await Template.findOne({ _id: templateId, userId: user._id });
  if (!template) throw new AppError(404, 'TEMPLATE_NOT_FOUND', 'Template not found.');
  const draft = await buildDraft(user, {
    hrEmail: mc.senderEmail,
    company: TEST_COMPANY,
    designationId: template.designationId.toHexString(),
  });
  await assertQuotaLeft(user, deps.dailyLimit, deps.relay, deps.encryptionKey);
  const { send } = await queueSend(user, randomUUID(), draft);
  return send;
}
