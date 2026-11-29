import { runScript } from './lib.js';
import { User } from '../models/User.js';
import { logoutAll } from '../services/users.js';

await runScript(async () => {
  const users = await User.find({}, { _id: 1, email: 1 });
  if (users.length === 0) throw new Error('No account found. Create one by signing up in the app.');
  for (const user of users) {
    await logoutAll(user._id);
    console.log(`Signed out every session of ${user.email}.`);
  }
});
