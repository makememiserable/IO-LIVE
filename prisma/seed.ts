import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

// Demo accounts for local development. Change or remove before hosting.
const db = new PrismaClient();
const password = process.env.SEED_PASSWORD || "exercise";

const users = [
  { username: "admin", displayName: "Exercise Administrator", role: "ADMIN", locale: "en" },
  { username: "control1", displayName: "White Cell Controller 1", role: "CONTROLLER", locale: "en" },
  { username: "control2", displayName: "白色小組控制員 2", role: "CONTROLLER", locale: "zh-TW" },
  { username: "trainee1", displayName: "JIC Trainee 1", role: "TRAINEE", locale: "en" },
  { username: "trainee2", displayName: "JIC 受訓學員 2", role: "TRAINEE", locale: "zh-TW" },
];

async function main() {
  const passwordHash = await bcrypt.hash(password, 10);
  for (const u of users) {
    await db.user.upsert({ where: { username: u.username }, update: {}, create: { ...u, passwordHash } });
  }
  console.log(`Seeded ${users.length} demo users.`);
}
main().finally(() => db.$disconnect());
