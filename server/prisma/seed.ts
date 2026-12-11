/**
 * Seed two demo accounts into PostgreSQL for local testing.
 * Run with: STORE=prisma DATABASE_URL=... npm run prisma:seed
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function upsertPlayer(id: string, username: string, email: string, password: string) {
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      id,
      username,
      email,
      passwordHash,
      avatarUrl: null,
      verifiedPersonalBestM: null,
    },
  });
  console.log(`seeded ${user.username} <${user.email}> (id=${user.id})`);
}

async function main(): Promise<void> {
  await upsertPlayer('usr_seed_matthew', 'matthew', 'matthew@example.com', 'password123');
  await upsertPlayer('usr_seed_lesharo', 'lesharo', 'lesharo@example.com', 'password123');
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
