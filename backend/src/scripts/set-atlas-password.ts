/**
 * Puts a new MongoDB Atlas password into MONGODB_URI in backend/.env and deploy/render.env
 * (whichever exist), then tests the connection. The password is typed hidden and never printed.
 *
 *   npm run set-atlas-password
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import mongoose from 'mongoose';
import { promptHidden } from './prompt.js';

const FILES = [
  resolve(import.meta.dirname, '../../.env'),
  resolve(import.meta.dirname, '../../../deploy/render.env'),
];
const URI_LINE = /^MONGODB_URI=(mongodb(?:\+srv)?:\/\/)([^:@/]+):([^@]*)@(.*)$/m;

const password = await promptHidden('New Atlas database user password: ');
if (password.length === 0) throw new Error('No password typed. Nothing was changed.');
const encoded = encodeURIComponent(password);

let devUri: string | undefined;
for (const file of FILES.filter((f) => existsSync(f))) {
  const text = readFileSync(file, 'utf8');
  const match = URI_LINE.exec(text);
  if (!match) {
    console.log(`Skipped ${file}: no MONGODB_URI=mongodb+srv://user:password@… line.`);
    continue;
  }
  const [, scheme, user, , rest] = match;
  const line = `MONGODB_URI=${scheme}${user}:${encoded}@${rest}`;
  writeFileSync(
    file,
    text.replace(URI_LINE, () => line),
  );
  console.log(`Updated ${file}`);
  if (file.endsWith('.env') && !file.endsWith('render.env'))
    devUri = line.slice('MONGODB_URI='.length);
}

if (!devUri) throw new Error('backend/.env was not updated, so the connection was not tested.');
try {
  await mongoose.connect(devUri, { serverSelectionTimeoutMS: 20_000 });
  const db = mongoose.connection.db;
  if (!db) throw new Error('no database handle');
  await db.admin().command({ ping: 1 });
  console.log(
    `Connected to Atlas (database ${db.databaseName}). Both files now have the new password.`,
  );
} catch (err: unknown) {
  const message = err instanceof Error ? err.message.replace(/mongodb\S+/g, '<uri>') : String(err);
  console.log(`Still failing: ${message}`);
  console.log('Check the username in Atlas → Database Access matches the one in MONGODB_URI.');
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
