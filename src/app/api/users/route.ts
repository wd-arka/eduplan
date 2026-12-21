import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { audit, requireRole } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import type { AppRole } from "@/lib/auth-edge";

function normalizeLogin(value: unknown) {
  return String(value ?? "").trim().toLocaleLowerCase("pl-PL");
}

function validRole(value: unknown): value is AppRole {
  return value === "ADMIN" || value === "TESTER" || value === "VIEWER";
}

function passwordError(value: string) {
  if (value.length < 12) return "Hasło tymczasowe musi mieć co najmniej 12 znaków.";
  if (!/[a-ząćęłńóśźż]/i.test(value) || !/[0-9]/.test(value)) return "Hasło musi zawierać litery i cyfrę.";
  return "";
}

export async function GET() {
  const auth = await requireRole("ADMIN");
  if (!auth.ok) return NextResponse.json({ message: auth.message }, { status: auth.status });

  const users = await prisma.appUser.findMany({
    select: {
      id: true,
      login: true,
      displayName: true,
      role: true,
      isActive: true,
      mustChangePassword: true,
      lastLoginAt: true,
      createdAt: true,
      lockedUntil: true,
    },
    orderBy: [{ isActive: "desc" }, { displayName: "asc" }],
  });
  return NextResponse.json(users);
}

export async function POST(request: Request) {
  const auth = await requireRole("ADMIN");
  if (!auth.ok) return NextResponse.json({ message: auth.message }, { status: auth.status });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Nieprawidłowe dane." }, { status: 400 });
  }

  const login = normalizeLogin(body.login);
  const displayName = String(body.displayName ?? "").trim();
  const password = String(body.password ?? "");
  const role = body.role;

  if (!login || !/^[a-z0-9._@-]{3,120}$/i.test(login)) {
    return NextResponse.json({ message: "Login może zawierać litery, cyfry oraz znaki . _ @ -." }, { status: 400 });
  }
  if (displayName.length < 3 || displayName.length > 120) {
    return NextResponse.json({ message: "Podaj nazwę użytkownika od 3 do 120 znaków." }, { status: 400 });
  }
  if (!validRole(role)) return NextResponse.json({ message: "Nieprawidłowa rola." }, { status: 400 });
  const error = passwordError(password);
  if (error) return NextResponse.json({ message: error }, { status: 400 });

  const existing = await prisma.appUser.findUnique({ where: { login } });
  if (existing) return NextResponse.json({ message: "Taki login już istnieje." }, { status: 409 });

  const user = await prisma.appUser.create({
    data: {
      login,
      displayName,
      role,
      passwordHash: await hashPassword(password),
      mustChangePassword: true,
      isActive: true,
    },
    select: {
      id: true,
      login: true,
      displayName: true,
      role: true,
      isActive: true,
      mustChangePassword: true,
      lastLoginAt: true,
      createdAt: true,
      lockedUntil: true,
    },
  });

  await audit("USER_CREATED", {
    userId: auth.user.id,
    entityType: "AppUser",
    entityId: user.id,
    details: { login: user.login, role: user.role },
  });

  return NextResponse.json(user, { status: 201 });
}
