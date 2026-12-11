/**
 * Seed the demo accounts and the v1 quiz bank into PostgreSQL.
 * Run with: STORE=prisma DATABASE_URL=... npm run prisma:seed
 *
 * `npm run dev` with STORE=prisma also seeds the quiz bank on boot, so this
 * script is only needed for a database that is prepared ahead of time.
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { QUIZ_BANK } from '../src/modules/quiz/bank.js';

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
  console.log(`ensured ${user.username} <${user.email}> (id=${user.id})`);
}

/** Idempotent: existing questions are never overwritten, only missing ones added. */
async function seedQuizBank() {
  const { count } = await prisma.quizQuestion.createMany({
    data: QUIZ_BANK.map((question) => ({
      id: question.id,
      category: question.category,
      difficulty: question.difficulty,
      prompt: question.prompt,
      options: [...question.options],
      correctOptionIndex: question.correctOptionIndex,
      active: true,
    })),
    skipDuplicates: true,
  });
  const total = await prisma.quizQuestion.count();
  console.log(`seeded quiz bank: ${count} new, ${total} total questions`);
}

async function main(): Promise<void> {
  await upsertPlayer('usr_seed_matthew', 'matthew', 'matthew@example.com', 'password123');
  await upsertPlayer('usr_seed_lesharo', 'lesharo', 'lesharo@example.com', 'password123');
  await seedQuizBank();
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
