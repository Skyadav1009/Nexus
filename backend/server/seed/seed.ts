import { connectDB } from '../config/db';
import { store } from '../db/store';

async function runSeed() {
  await connectDB();
  const data = await store.resetWithSeed();
  console.log(
    `Seeded Nexus Events successfully: ${data.users.length} users, ${data.events.length} events, ${data.registrations.length} registrations, ${data.announcements.length} announcements.`
  );
  process.exit(0);
}

runSeed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
