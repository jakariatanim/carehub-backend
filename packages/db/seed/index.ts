import 'dotenv/config';
import { prisma } from '../src/index.js';

async function main() {
  console.log('Seed dev: Phase 0 baseline ready (no-op until Phase 1 seed data).');
  await prisma.$queryRaw`SELECT 1`;
}

main()
  .catch((err) => {
    console.error('Seed dev failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
