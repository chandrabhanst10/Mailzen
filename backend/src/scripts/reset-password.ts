import { runScript } from './lib.js';
import { promptHidden } from './prompt.js';
import { User } from '../models/User.js';
import { assertPasswordPolicy } from '../services/password.js';
import { setPassword } from '../services/users.js';

await runScript(async () => {
  const user = await User.findOne({});
  if (!user) throw new Error('No user found. Run `npm run seed-user` first.');
  console.log(`Resetting the password of ${user.email}.`);
  const first = await promptHidden('New password: ');
  assertPasswordPolicy(first);
  const second = await promptHidden('Repeat new password: ');
  if (first !== second) throw new Error('The passwords do not match. Nothing was changed.');
  await setPassword(user._id, first);
  console.log('Password updated, lock cleared, and every session signed out.');
});
