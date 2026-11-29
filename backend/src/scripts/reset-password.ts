import { runScript } from './lib.js';
import { promptHidden } from './prompt.js';
import { User } from '../models/User.js';
import { assertPasswordPolicy } from '../services/password.js';
import { setPassword } from '../services/users.js';

await runScript(async () => {
  // Usage: npm run reset-password [-- you@example.com]  (the email is needed when there are several accounts)
  const email = process.argv[2]?.trim().toLowerCase();
  let user;
  if (email) {
    user = await User.findOne({ email });
    if (!user) throw new Error(`No account with the email ${email}.`);
  } else {
    const users = await User.find({}).limit(2);
    if (users.length === 0)
      throw new Error('No account found. Create one by signing up in the app.');
    if (users.length > 1) {
      throw new Error('There are several accounts. Run: npm run reset-password -- you@example.com');
    }
    user = users[0];
  }
  if (!user) throw new Error('No user found.');
  console.log(`Resetting the password of ${user.email}.`);
  const first = await promptHidden('New password: ');
  assertPasswordPolicy(first);
  const second = await promptHidden('Repeat new password: ');
  if (first !== second) throw new Error('The passwords do not match. Nothing was changed.');
  await setPassword(user._id, first);
  console.log('Password updated, lock cleared, and every session signed out.');
});
