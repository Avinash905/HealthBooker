/** Long-running server for local development and hosts such as Render. */
import app from './app';
import { connectDb, disconnectDb } from './db';
import { env } from './env';
import { logger } from './logger';
import { ALL_MODELS, User } from './models';
import { resetDemoData } from './seed/seed';

async function startMemoryDatabase() {
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  logger.info('MONGO_URI is not set: starting an in-memory MongoDB (the first run downloads it)');
  const server = await MongoMemoryServer.create();
  return server;
}

async function main() {
  // Fail at start-up, not on the first request, if configuration is wrong.
  void env.sessionSecret;

  const memory = !env.mongoUri && !env.isProduction ? await startMemoryDatabase() : null;
  // Passed straight to the driver: MONGO_URI stays unset, which marks this as a throwaway run.
  await connectDb(memory?.getUri('healthbooker'));
  await Promise.all(ALL_MODELS.map((model) => model.init()));

  if (!env.isProduction && (await User.estimatedDocumentCount()) === 0) {
    logger.info('Empty database: loading demo data');
    await resetDemoData();
  }

  const server = app.listen(env.port, () => {
    logger.info(`HealthBooker API ready on http://localhost:${env.port}`);
  });

  const shutdown = async () => {
    server.close();
    await disconnectDb();
    await memory?.stop();
    process.exit(0);
  };
  process.once('SIGINT', () => void shutdown());
  process.once('SIGTERM', () => void shutdown());
}

main().catch((error: unknown) => {
  logger.fatal({ err: error }, 'The server could not start');
  process.exit(1);
});
