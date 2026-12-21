import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { audit, requireRole } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import type { AppRole } from "@/lib/auth-edge";

type RouteContext = { params: Promise<{ id: string }> };

function validRole(value: unknown): value is AppRole {
  return value === "ADMIN" || value === "TESTER" || value === "VIEWER";
}

function passwordError(value: string) {
  if (value.length < 12) return "Hasło tymczasowe musi mieć co najmniej 12 znaków.";
  if (!/[a-ząćęłńóśźż]/i.test(value) || !/[0-9]/.test(value)) return "Hasło musi zawierać litery i cyfrę.";
  return "";
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireRole("ADMIN");
  if (!auth.ok) return NextResponse.json({ message: auth.message }, { status: auth.status });
  const { id } = await context.params;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Nieprawidłowe dane." }, { status: 400 });
  }

  const existing = await prisma.appUser.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ message: "Użytkownik nie istnieje." }, { status: 404 });

  const data: { displayName?: string; role?: AppRole; isActive?: boolean; failedLoginAttempts?: number; lockedUntil?: null } = {};
  if (body.displayName !== undefined) {
    const displayName = String(body.displayName).trim();
    if (displayName.length < 3 || displayName.length > 120) return NextResponse.json({ message: "Nieprawidłowa nazwa użytkownika." }, { status: 400 });
    data.displayName = displayName;
  }
  if (body.role !== undefined) {
    if (!validRole(body.role)) return NextResponse.json({ message: "Nieprawidłowa rola." }, { status: 400 });
    if (id === auth.user.id && body.role !== "ADMIN") return NextResponse.json({ message: "Nie możesz odebrać sobie roli administratora." }, { status: 400 });
    data.role = body.role;
  }
  if (body.isActive !== undefined) {
    const isActive = Boolean(body.isActive);
    if (id === auth.user.id && !isActive) return NextResponse.json({ message: "Nie możesz zablokować własnego konta." }, { status: 400 });
    data.isActive = isActive;
  }
  if (body.unlock === true) {
    data.failedLoginAttempts = 0;
    data.lockedUntil = null;
  }

  const user = await prisma.appUser.update({
    where: { id },
    data,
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

  if (data.isActive === false || data.role) {
    await prisma.authSession.deleteMany({ where: { userId: id } });
  }

  await audit("USER_UPDATED", {
    userId: auth.user.id,
    entityType: "AppUser",
    entityId: id,
    details: data,
  });
  return NextResponse.json(user);
}

export async function POST(request: Request, context: RouteContext) {
  const auth = await requireRole("ADMIN");
  if (!auth.ok) return NextResponse.json({ message: auth.message }, { status: auth.status });
  const { id } = await context.params;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Nieprawidłowe dane." }, { status: 400 });
  }

  if (body.action !== "reset-password") {
    return NextResponse.json({ message: "Nieobsługiwana operacja." }, { status: 400 });
  }

  const password = String(body.password ?? "");
  const error = passwordError(password);
  if (error) return NextResponse.json({ message: error }, { status: 400 });

  const existing = await prisma.appUser.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ message: "Użytkownik nie istnieje." }, { status: 404 });

  const user = await prisma.appUser.update({
    where: { id },
    data: {
      passwordHash: await hashPassword(password),
      mustChangePassword: true,
      passwordChangedAt: new Date(),
      failedLoginAttempts: 0,
      lockedUntil: null,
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
  await prisma.authSession.deleteMany({ where: { userId: id } });
  await audit("PASSWORD_RESET", { userId: auth.user.id, entityType: "AppUser", entityId: id });
  return NextResponse.json(user);
}
