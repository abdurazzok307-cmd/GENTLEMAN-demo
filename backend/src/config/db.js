const fs = require('fs');
const mongoose = require('mongoose');
const env = require('./env');

let memoryServer = null;

mongoose.set('strictQuery', true);

/**
 * Connects to MongoDB.
 *  - MONGODB_URI set   -> connect to that server.
 *  - MONGODB_URI empty -> local development database: a real mongod binary managed by
 *    mongodb-memory-server with data persisted in backend/.data/db. If another process
 *    (e.g. the API server) already started it, we simply connect to it.
 */
async function connectDB() {
  if (env.mongoUri) {
    await mongoose.connect(env.mongoUri);
    console.log(`[db] Connected to MongoDB (${mongoose.connection.name})`);
    return { mode: 'external' };
  }

  if (env.isProduction) {
    throw new Error('MONGODB_URI is required in production.');
  }

  const devUri = `mongodb://127.0.0.1:${env.devDbPort}/gentleman_demo`;
  try {
    await mongoose.connect(devUri, { serverSelectionTimeoutMS: 1200 });
    console.log(`[db] Connected to already running development database on port ${env.devDbPort}`);
    return { mode: 'dev-shared' };
  } catch (_) {
    await mongoose.disconnect().catch(() => {});
  }

  let MongoMemoryServer;
  try {
    ({ MongoMemoryServer } = require('mongodb-memory-server'));
  } catch (err) {
    throw new Error(
      'MONGODB_URI is empty and mongodb-memory-server is not installed. ' +
        'Set MONGODB_URI in backend/.env or run "npm install" in backend/.'
    );
  }

  fs.mkdirSync(env.devDbPath, { recursive: true });
  console.log('[db] MONGODB_URI is empty -> starting local development MongoDB (first run downloads the binary)...');
  memoryServer = await MongoMemoryServer.create({
    instance: {
      port: env.devDbPort,
      dbPath: env.devDbPath,
      storageEngine: 'wiredTiger',
      dbName: 'gentleman_demo',
    },
  });
  await mongoose.connect(devUri);
  console.log(`[db] Development MongoDB running on port ${env.devDbPort} (data: backend/.data/db)`);
  return { mode: 'dev-embedded' };
}

async function disconnectDB() {
  await mongoose.disconnect().catch(() => {});
  if (memoryServer) {
    // doCleanup=false keeps the data directory so demo data survives restarts.
    await memoryServer.stop({ doCleanup: false, force: false }).catch(() => {});
    memoryServer = null;
  }
}

module.exports = { connectDB, disconnectDB };
