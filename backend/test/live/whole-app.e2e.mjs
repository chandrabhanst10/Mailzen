// Whole-app live E2E: every screen's API flow against a running backend with the real
// Cloudinary and the real Gmail relay. It sends 2 real emails, ONLY to LIVE_TEST_RECIPIENT,
// and deletes its own account (and Cloudinary files) at the end.
//
//   1. start the backend:   npm run dev            (uses backend/.env)
//   2. run:                 node --env-file=.env test/live/whole-app.e2e.mjs
//
// E2E_BASE_URL (default http://127.0.0.1:4000) and E2E_MONGODB_URI (default MONGODB_URI)
// must point at the same server and database.
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { PDFDocument } from 'pdf-lib';
import { v2 as cloudinary } from 'cloudinary';

const B = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:4000';
const ME = process.env.LIVE_TEST_RECIPIENT;
if (!ME) throw new Error('LIVE_TEST_RECIPIENT not set');
let pass = 0,
  fail = 0;
const ok = (label, cond, extra = '') => {
  if (cond) pass++;
  else fail++;
  console.log(`${cond ? '✅' : '❌'} ${label}${extra ? '  ' + extra : ''}`);
};
let token = null;
async function call(method, path, body, { form, auth = true } = {}) {
  const headers = { Accept: 'application/json' };
  if (auth && token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const r = await fetch(B + path, { method, headers, body: payload });
  const text = await r.text();
  const json = parseJson(text);
  return { status: r.status, body: json, code: json?.error?.code };
}
/** The body as JSON, or null when empty or not JSON (e.g. a 204). */
function parseJson(text) {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function pdf(label) {
  const d = await PDFDocument.create();
  d.addPage([300, 300]).drawText(label, { x: 20, y: 150 });
  return d.save();
}
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});
const cloudExists = async (id) => {
  try {
    await cloudinary.api.resource(id, { resource_type: 'raw', type: 'authenticated' });
    return true;
  } catch (e) {
    if (e?.error?.http_code === 404) return false;
    throw e;
  }
};
await mongoose.connect(process.env.E2E_MONGODB_URI ?? process.env.MONGODB_URI);
if (!/job_mailer_dev/.test(mongoose.connection.db.databaseName))
  throw new Error('Run live tests against job_mailer_dev only.');
const tpl = () => mongoose.connection.db.collection('templates');

console.log('── 1. Sign-up / login screen');
const email = `whole.app.${Date.now()}@example.com`,
  pw = 'Whole#App-2026';
let r = await call(
  'POST',
  '/v1/auth/register',
  { name: 'Whole App Tester', email, password: pw, deviceName: 'E2E iPhone' },
  { auth: false },
);
ok('register', r.status === 201);
token = r.body?.accessToken;
let refresh;
r = await call(
  'POST',
  '/v1/auth/login',
  { email, password: pw, deviceName: 'E2E iPhone' },
  { auth: false },
);
ok('login', r.status === 200 && r.body.user.name === 'Whole App Tester');
token = r.body.accessToken;
refresh = r.body.refreshToken;

console.log('── 2. Send tab before setup (empty states)');
r = await call('GET', '/v1/mail-connection');
ok('mail connection: not connected yet', r.status === 200 && r.body.connected === false);
r = await call('GET', '/v1/mail/quota');
ok('quota for a new account', r.status === 200, JSON.stringify(r.body));
r = await call('GET', '/v1/designations');
ok('no designations yet', Array.isArray(r.body) && r.body.length === 0);

console.log('── 3. Mail connection screen (real Apps Script relay)');
r = await call('PUT', '/v1/mail-connection', {
  scriptUrl: process.env.APPS_SCRIPT_URL,
  secret: 'wrong-secret-value-123',
});
ok('wrong secret rejected', r.status >= 400, `${r.status} ${r.code}`);
r = await call('PUT', '/v1/mail-connection', {
  scriptUrl: 'https://example.com/not-a-script',
  secret: process.env.APPS_SCRIPT_SECRET,
});
ok('non-Apps-Script URL rejected', r.code === 'VALIDATION_ERROR', r.code);
r = await call('PUT', '/v1/mail-connection', {
  scriptUrl: process.env.APPS_SCRIPT_URL,
  secret: process.env.APPS_SCRIPT_SECRET,
});
ok(
  'connect: relay pinged and saved',
  r.status === 200 &&
    r.body.connected === true &&
    r.body.senderEmail?.toLowerCase() === ME.toLowerCase(),
  `${r.status}`,
);
const enc = await mongoose.connection.db.collection('users').findOne({ email });
ok(
  'relay URL + secret stored encrypted (not plain)',
  enc?.mailConnection &&
    !JSON.stringify(enc.mailConnection).includes(process.env.APPS_SCRIPT_SECRET) &&
    enc.mailConnection.secretEnc.startsWith('v1:'),
);
r = await call('GET', '/v1/mail/quota');
ok(
  'quota reads Google remaining',
  r.status === 200 && typeof r.body.remaining === 'number',
  JSON.stringify(r.body),
);

console.log('── 4. Designations screen');
r = await call('POST', '/v1/designations', { name: 'Full Stack Developer' });
ok('add designation', r.status === 201);
const d1 = r.body.id;
r = await call('POST', '/v1/designations', { name: '  full stack developer ' });
ok('duplicate (any case) → DESIGNATION_EXISTS', r.code === 'DESIGNATION_EXISTS');
r = await call('POST', '/v1/designations', { name: 'Backend Engineer' });
const d2 = r.body.id;
r = await call('PATCH', `/v1/designations/${d2}`, { name: 'Backend Developer' });
ok('rename designation', r.status === 200 && r.body.name === 'Backend Developer', `${r.status}`);
r = await call('POST', '/v1/designations', { name: 'x' });
ok('too-short name → VALIDATION_ERROR', r.code === 'VALIDATION_ERROR');

console.log('── 5. Template editor (real Cloudinary)');
let form = new FormData();
form.append('designationId', d1);
form.append('subject', 'Application for Full Stack Developer at {{company}}');
form.append(
  'body',
  'Dear {{company}} team,\n\nPlease find my resume attached.\n\nThis is an automated end-to-end test of Job Mailer.',
);
r = await call('POST', '/v1/templates', undefined, { form });
ok('template without resume → RESUME_REQUIRED', r.code === 'RESUME_REQUIRED');
form.append(
  'resume',
  new Blob([await pdf('Resume v1')], { type: 'application/pdf' }),
  'Resume_v1.pdf',
);
r = await call('POST', '/v1/templates', undefined, { form });
ok('create template with resume', r.status === 201, `${r.status} ${r.code ?? ''}`);
const t1 = r.body.id;
const firstId = (await tpl().findOne({ userId: enc._id }))?.resume.publicId;
ok('resume stored in Cloudinary (private)', firstId && (await cloudExists(firstId)));
form = new FormData();
form.append('designationId', d2);
form.append('subject', 'S');
form.append('body', 'B');
form.append(
  'resume',
  new Blob([Buffer.from('%PDF-1.4\n1 0 obj << /JavaScript (app.alert(1)) >> endobj\n%%EOF')], {
    type: 'application/pdf',
  }),
  'evil.pdf',
);
r = await call('POST', '/v1/templates', undefined, { form });
ok('unsafe PDF (JavaScript) → RESUME_INVALID', r.code === 'RESUME_INVALID', r.code);
form = new FormData();
form.append(
  'resume',
  new Blob([await pdf('Resume v2')], { type: 'application/pdf' }),
  'Resume_v2.pdf',
);
r = await call('PATCH', `/v1/templates/${t1}`, undefined, { form });
ok('replace resume', r.status === 200 && r.body.resume.fileName === 'Resume_v2.pdf', `${r.status}`);
const secondId = (await tpl().findOne({ userId: enc._id }))?.resume.publicId;
await sleep(1500);
ok(
  'old resume file deleted from Cloudinary',
  firstId !== secondId && !(await cloudExists(firstId)) && (await cloudExists(secondId)),
);
r = await call('DELETE', `/v1/designations/${d1}`);
ok('designation with a template cannot be deleted', r.code === 'DESIGNATION_HAS_TEMPLATE', r.code);
r = await call('GET', '/v1/templates');
ok('templates list', Array.isArray(r.body) && r.body.length === 1);

console.log('── 6. Send → Preview (real email to LIVE_TEST_RECIPIENT only)');
const draft = { hrEmail: ME, company: 'Job Mailer E2E', designationId: d1 };
r = await call('POST', '/v1/sends/preview', draft);
ok(
  'preview renders {{company}}',
  r.status === 200 &&
    r.body.subject === 'Application for Full Stack Developer at Job Mailer E2E' &&
    r.body.body.startsWith('Dear Job Mailer E2E team') &&
    r.body.duplicate === null,
  `${r.status}`,
);
const crid = randomUUID();
r = await call('POST', '/v1/sends', { ...draft, clientRequestId: crid });
ok('send queued', r.status === 201 || r.status === 202, `${r.status} ${JSON.stringify(r.body)}`);
const sendId = r.body?.id;
r = await call('POST', '/v1/sends', { ...draft, clientRequestId: crid });
ok('same clientRequestId → same send (no double mail)', r.body?.id === sendId, `${r.status}`);
let st;
for (let i = 0; i < 24; i++) {
  await sleep(5000);
  st = (await call('GET', '/v1/sends?limit=5')).body;
  const it = st.items.find((x) => x.id === sendId);
  if (it && it.status !== 'queued' && it.status !== 'processing') break;
}
const sent = st.items.find((x) => x.id === sendId);
ok(
  'worker sent it through Gmail (status sent)',
  sent?.status === 'sent',
  `status=${sent?.status} lastError=${sent?.lastError ?? '-'}`,
);
ok(
  'exactly one send stored for that request',
  (await mongoose.connection.db.collection('sends').countDocuments({ clientRequestId: crid })) ===
    1,
);
r = await call('POST', '/v1/sends/preview', draft);
ok('preview now warns about the earlier send', r.body?.duplicate?.company === 'Job Mailer E2E');

console.log('── 7. Template editor → "Send test mail to myself"');
r = await call('POST', `/v1/templates/${t1}/test`);
ok('test mail queued', r.status === 201 || r.status === 202, `${r.status} ${r.code ?? ''}`);
const testId = r.body?.id;
for (let i = 0; i < 24; i++) {
  await sleep(5000);
  const it = (await call('GET', '/v1/sends?limit=5')).body.items.find((x) => x.id === testId);
  if (it && !['queued', 'processing'].includes(it.status)) {
    ok('test mail sent', it.status === 'sent', `status=${it.status}`);
    break;
  }
  if (i === 23) ok('test mail sent', false, 'timed out');
}

console.log('── 8. Sent report: search, filters, summary, retry');
r = await call('GET', '/v1/sends?q=E2E&limit=10');
ok(
  'search by company',
  r.body.items.length >= 1 &&
    r.body.items.every((x) => /e2e/i.test(x.company) || /e2e/i.test(x.hrEmail)),
  `found ${r.body.items.length}`,
);
r = await call('GET', '/v1/sends?status=sent&limit=10');
ok('filter: sent', r.body.items.length >= 1 && r.body.items.every((x) => x.status === 'sent'));
ok(
  'summary totals',
  r.body.summary && r.body.summary.total >= 2 && r.body.summary.today >= 2,
  JSON.stringify(r.body.summary),
);
r = await call('POST', `/v1/sends/${sendId}/retry`);
ok('retry of a sent mail refused (SEND_NOT_FAILED)', r.code === 'SEND_NOT_FAILED', r.code);
await call('DELETE', '/v1/mail-connection');
r = await call('POST', '/v1/sends', {
  hrEmail: ME,
  company: 'Retry Case',
  designationId: d1,
  clientRequestId: randomUUID(),
});
ok('send while disconnected → refused up front', r.code === 'MAIL_NOT_CONNECTED', r.code);

console.log('── 9. Security & profile');
r = await call('GET', '/v1/security/login-history');
ok('login history lists sign-ins', r.body.items.length >= 2);
r = await call('PATCH', '/v1/auth/me', { name: 'Renamed Tester' });
ok('rename profile', r.body?.user?.name === 'Renamed Tester');
r = await call('POST', '/v1/auth/refresh', { refreshToken: refresh }, { auth: false });
ok('refresh rotates', r.status === 200);
token = r.body.accessToken;
r = await call('POST', '/v1/auth/change-password', {
  currentPassword: pw,
  newPassword: 'Whole#App-2027',
});
ok('change password', r.status === 204);
r = await call('GET', '/v1/designations');
ok('old token ended after password change', r.status === 401);
r = await call(
  'POST',
  '/v1/auth/login',
  { email, password: 'Whole#App-2027', deviceName: 'E2E iPhone' },
  { auth: false },
);
token = r.body?.accessToken;
ok('sign in with new password', r.status === 200);

console.log('── 10. Delete account (cleans Cloudinary)');
r = await call('DELETE', '/v1/auth/me', { password: 'Whole#App-2027' });
ok('delete account', r.status === 204);
ok('resume removed from Cloudinary', !(await cloudExists(secondId)));
const uid = enc._id;
ok(
  'no data left for the account',
  (await mongoose.connection.db.collection('sends').countDocuments({ userId: uid })) === 0 &&
    (await tpl().countDocuments({ userId: uid })) === 0 &&
    !(await mongoose.connection.db.collection('users').findOne({ _id: uid })),
);

await mongoose.disconnect();
console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
