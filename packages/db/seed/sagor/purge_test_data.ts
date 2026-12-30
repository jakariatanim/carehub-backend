import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { prisma as defaultPrisma, type PrismaClient } from '../../src/index.js';

export interface PurgeSummary {
  deletedUsers: number;
}

// Safely deletes ONLY rows owned by users flagged isTestData = true.
// Never touches generics, brands, drug_interactions, or real user accounts.
export async function purgeTestData(client: PrismaClient = defaultPrisma): Promise<PurgeSummary> {
  const testUsers = await client.user.findMany({
    where: { isTestData: true },
    select: { id: true },
  });

  if (testUsers.length === 0) {
    return { deletedUsers: 0 };
  }

  const ids = testUsers.map((u) => u.id);

  await client.$transaction(async (tx) => {
    // Delete dependent records that use Restrict FK on user before removing test users
    await tx.prescription.deleteMany({ where: { createdBy: { in: ids } } });
    await tx.vitalsLog.deleteMany({ where: { loggedBy: { in: ids } } });
    await tx.auditLog.deleteMany({ where: { actorId: { in: ids } } });
    await tx.user.deleteMany({ where: { id: { in: ids }, isTestData: true } });
  });

  return { deletedUsers: ids.length };
}

const isDirectRun =
  typeof process.argv[1] === 'string' && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectRun) {
  purgeTestData()
    .then((summary) => {
      console.log(`Purge test data done: removed ${summary.deletedUsers} isTestData user(s). Catalog preserved.`);
    })
    .catch((err) => {
      console.error('Purge test data failed:', err);
      process.exit(1);
    })
    .finally(async () => {
      await defaultPrisma.$disconnect();
    });
}
