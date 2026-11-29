import { runScript } from './lib.js';
import { createSingleUser } from '../services/users.js';

await runScript(async (env) => {
  const email = env.SEED_USER_EMAIL;
  const password = env.SEED_USER_PASSWORD;
  if (!email || !password || password === '<FILL>') {
    throw new Error('Set SEED_USER_EMAIL and SEED_USER_PASSWORD in backend/.env first.');
  }
  const user = await createSingleUser(email, password);
  console.log(`Created user ${user.email} (${user.id}).`);
});
