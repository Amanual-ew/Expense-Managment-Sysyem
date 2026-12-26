import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma";

const [name, email, password] = process.argv.slice(2);

if (!name || !email || !password || password.length < 8) {
  console.log('Usage: npm run create-admin -- "Name" email password(8+ characters)');
  process.exit(1);
}

const passwordHash = await bcrypt.hash(password, 12);
const address = email.trim().toLowerCase();

await prisma.user.upsert({
  where: { email: address },
  update: { role: "SUPER_ADMIN", passwordHash, isActive: true },
  create: { name, email: address, passwordHash, role: "SUPER_ADMIN" },
});

console.log(`Super admin ready: ${address}`);
await prisma.$disconnect();
