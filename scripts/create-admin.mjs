import process from "node:process";
import readline from "node:readline";
import { randomBytes, scrypt as scryptCallback } from "node:crypto";
import { promisify } from "node:util";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const scrypt = promisify(scryptCallback);
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (question) => new Promise((resolve) => rl.question(question, resolve));

async function hashPassword(password) {
  const salt = randomBytes(16);
  const N = 32768, r = 8, p = 1;
  const derived = await scrypt(password, salt, 64, { N, r, p, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${r}$${p}$${salt.toString("base64")}$${Buffer.from(derived).toString("base64")}`;
}

async function askPassword(question) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== "function") return String(await ask(question));
  return new Promise((resolve) => {
    process.stdout.write(question);
    let value = "";
    process.stdin.setRawMode(true);
    process.stdin.resume();
    const onData = (chunk) => {
      const key = chunk.toString("utf8");
      if (key === "\r" || key === "\n") {
        process.stdin.setRawMode(false); process.stdin.pause(); process.stdin.off("data", onData); process.stdout.write("\n"); resolve(value);
      } else if (key === "\u0003") {
        process.stdin.setRawMode(false); process.exit(130);
      } else if (key === "\u007f" || key === "\b") {
        if (value.length) { value = value.slice(0, -1); process.stdout.write("\b \b"); }
      } else if (key.length === 1) {
        value += key; process.stdout.write("*");
      }
    };
    process.stdin.on("data", onData);
  });
}

function validatePassword(password) {
  if (password.length < 12) return "Hasło musi mieć co najmniej 12 znaków.";
  if (!/[a-ząćęłńóśźż]/i.test(password) || !/[0-9]/.test(password)) return "Hasło musi zawierać litery i cyfrę.";
  return "";
}

try {
  console.log("\nEduPlan — tworzenie konta administratora\n");
  const login = String(await ask("Login administratora: ")).trim().toLocaleLowerCase("pl-PL");
  const displayName = String(await ask("Imię i nazwisko / nazwa: ")).trim();
  const password = await askPassword("Hasło (min. 12 znaków, litery i cyfra): ");
  const repeated = await askPassword("Powtórz hasło: ");
  if (!/^[a-z0-9._@-]{3,120}$/i.test(login)) throw new Error("Nieprawidłowy login.");
  if (displayName.length < 3) throw new Error("Nazwa użytkownika jest zbyt krótka.");
  const error = validatePassword(password); if (error) throw new Error(error);
  if (password !== repeated) throw new Error("Hasła nie są identyczne.");
  const existing = await prisma.appUser.findUnique({ where: { login } });
  if (existing) throw new Error("Użytkownik o takim loginie już istnieje.");
  const user = await prisma.appUser.create({ data: { login, displayName, role: "ADMIN", passwordHash: await hashPassword(password), isActive: true, mustChangePassword: false, passwordChangedAt: new Date() } });
  console.log(`\nUtworzono administratora: ${user.login}`);
} catch (error) {
  console.error(`\nBłąd: ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1;
} finally { rl.close(); await prisma.$disconnect(); }
