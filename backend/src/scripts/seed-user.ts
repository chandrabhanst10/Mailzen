import { runScript } from './lib.js';
import { createSingleUser } from '../services/users.js';
import { connectRelay } from '../services/mailConnection.js';
import { createHttpRelay, type RelayConfig } from '../services/mailRelay.js';
import { User } from '../models/User.js';

const connect = process.argv.includes('--connect-relay');

await runScript(async (env) => {
  const name = env.SEED_USER_NAME;
  const email = env.SEED_USER_EMAIL;
  const password = env.SEED_USER_PASSWORD;
  if (!name || !email || !password || password === '<FILL>') {
    throw new Error(
      'Set SEED_USER_NAME (your name, shown as the sender), SEED_USER_EMAIL and SEED_USER_PASSWORD in backend/.env first.',
    );
  }
  if ((await User.countDocuments({})) > 0) {
    throw new Error('A user already exists. Refusing to create another one.');
  }

  let relayConfig: RelayConfig | undefined;
  const relay = createHttpRelay();
  if (connect) {
    const url = env.APPS_SCRIPT_URL;
    const secret = env.APPS_SCRIPT_SECRET;
    if (!url || url === '<FILL>' || !secret) {
      throw new Error('Set APPS_SCRIPT_URL and APPS_SCRIPT_SECRET in backend/.env first.');
    }
    relayConfig = { url, secret };
    // Live ping before anything is written.
    const { senderEmail } = await relay.ping(relayConfig);
    console.log(`Relay ping OK (sender ${senderEmail}).`);
  }

  const user = await createSingleUser(name, email, password);
  console.log(`Created user ${user.email} (${user.id}).`);
  if (relayConfig) {
    const { senderEmail } = await connectRelay(user._id, relayConfig, relay, env.ENCRYPTION_KEY);
    console.log(`Mail connection saved (encrypted). Sender: ${senderEmail}.`);
  }
});
