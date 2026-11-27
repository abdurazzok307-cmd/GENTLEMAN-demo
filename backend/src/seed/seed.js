// CLI:  npm run seed         -> seeds an empty database
//       npm run seed:reset   -> wipes ALL data and re-creates the demo data set
const env = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const { runSeed } = require('./runSeed');

async function main() {
  const reset = process.argv.includes('--reset');
  if (env.isProduction) throw new Error('The demo seed must not be run with NODE_ENV=production.');

  await connectDB();
  const result = await runSeed({ reset, log: (msg) => console.log(`[seed] ${msg}`) });
  if (!result.skipped) {
    console.log('\n[seed] Demo credentials (local development only):');
    console.log(`  SUPER_ADMIN  ${env.seed.superLogin} / ${env.seed.superPassword}`);
    console.log(`  ADMIN        ${env.seed.admin1Login} / ${env.seed.admin1Password}`);
    console.log(`  ADMIN        ${env.seed.admin2Login} / ${env.seed.admin2Password}`);
    console.log(`  CUSTOMER     demo / ${env.seed.customerPassword}`);
  }
  await disconnectDB();
}

main().catch(async (err) => {
  console.error('[seed] Failed:', err);
  await disconnectDB();
  process.exit(1);
});
