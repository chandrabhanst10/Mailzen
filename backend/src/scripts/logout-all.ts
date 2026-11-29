import { runScript } from './lib.js';
import { User } from '../models/User.js';
import { logoutAll } from '../services/users.js';

await runScript(async () => {
  const users = await User.find({}, { _id: 1, email: 1 });
  if (users.length === 0) throw new Error('No user found. Run `npm run seed-user` first.');
  for (const user of users) {
    await logoutAll(user._id);
    console.log(`Signed out every session of ${user.email}.`);
  }
});
