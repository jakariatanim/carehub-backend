import 'dotenv/config';
import { createRequire } from 'node:module';
import { prisma } from '../src/index.js';
import { seedZakariaCatalog } from './zakaria/index.js';
import { seedSagorProduction } from './sagor/seed_production.js';

const require = createRequire(import.meta.url);
const bcrypt = require('bcryptjs') as {
  hash: (password: string, saltOrRounds: number) => Promise<string>;
};

async function ensureFirstAdmin() {
  const phone = process.env.FIRST_ADMIN_PHONE?.trim();
  const password = process.env.FIRST_ADMIN_PASSWORD;

  if (!phone || !password) {
    console.log('Seed production: FIRST_ADMIN_PHONE/FIRST_ADMIN_PASSWORD not set, skipping admin bootstrap.');
    return;
  }
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
    throw new Error('FIRST_ADMIN_PHONE must be in E.164 format (e.g. +8801700000000).');
  }
  if (password.length < 10) {
    throw new Error('FIRST_ADMIN_PASSWORD must be at least 10 characters long.');
  }

  const existing = await prisma.user.findUnique({
    where: { phone },
    select: { id: true, role: true },
  });

  if (existing) {
    console.log(`Seed production: admin account for ${phone} already exists (password preserved).`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await prisma.user.create({
    data: {
      name: 'CareHub Admin',
      phone,
      passwordHash,
      role: 'ADMIN',
      timezone: 'Asia/Dhaka',
      language: 'bn',
      isActive: true,
      isTestData: false,
      mustChangePassword: false,
    },
  });
  console.log(`Seed production: created initial ADMIN account for ${phone}.`);
}

async function main() {
  const zakaria = await seedZakariaCatalog();
  console.log(`Zakaria catalog upserted: ${zakaria.generics} generics, ${zakaria.brands} brands (demo prices, unverified).`);

  const sagor = await seedSagorProduction(prisma);
  console.log(
    `Sagor catalog upserted: ${sagor.genericsUpserted} generics, ${sagor.brandsUpserted} brands, ${sagor.rulesUpserted} draft interaction rules.`,
  );
  if (sagor.rulesSkippedMissingGeneric > 0) {
    console.warn(
      `Skipped ${sagor.rulesSkippedMissingGeneric} interaction rules (missing generics: ${sagor.missingGenerics.join(', ')})`,
    );
  }

  await ensureFirstAdmin();
  console.log('Seed production complete.');
}

main()
  .catch((err) => {
    console.error('Seed production failed:', err instanceof Error ? err.message : 'unknown');
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
