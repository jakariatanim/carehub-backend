import 'dotenv/config';
import { prisma } from '../src/index.js';

async function main() {
  console.log('Seed production: Phase 0 idempotent baseline ready.');
  await prisma.$queryRaw`SELECT 1`;
}

main()
  .catch((err) => {
    console.error('Seed production failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
