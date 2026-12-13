/** `npm run seed`: fills the database in MONGO_URI with demo data. */
import { connectDb, disconnectDb } from '../db';
import { env } from '../env';
import { ALL_MODELS } from '../models';
import { resetDemoData } from './seed';

if (!env.mongoUri) {
  console.log(
    'MONGO_URI is not set. Local development uses an in-memory database that `npm run dev` fills automatically.\n' +
      'To seed a real database, put MONGO_URI in server/.env and run this again.',
  );
  process.exit(0);
}

try {
  await connectDb();
  await Promise.all(ALL_MODELS.map((model) => model.init()));
  console.log('Demo data loaded:', await resetDemoData());
} catch (error) {
  console.error('Seeding failed:', error);
  process.exitCode = 1;
} finally {
  await disconnectDb();
}
