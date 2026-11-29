import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const username = process.env.ADMIN_USERNAME || "admin";
const email = process.env.ADMIN_EMAIL || "admin@example.com";
const password = process.env.ADMIN_PASSWORD;
if (!password || password.length < 12) throw new Error("ADMIN_PASSWORD is required and must contain at least 12 characters");
const passwordHash = await bcrypt.hash(password, 12);
await prisma.user.upsert({ where: { username }, update: { email, role: "admin", status: "active", deletedAt: null }, create: { username, email, passwordHash, role: "admin", status: "active" } });
console.log(`Administrator ${username} is ready.`);
await prisma.$disconnect();
