import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { audit, clearUserSession, createUserSession, getCurrentUser, toSafeUser } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";

function validatePassword(value: string) {
  if (value.length < 12) return "Nowe hasło musi mieć co najmniej 12 znaków.";
  if (!/[a-ząćęłńóśźż]/i.test(value) || !/[0-9]/.test(value)) {
    return "Nowe hasło musi zawierać litery i cyfrę.";
  }
  return "";
}

export async function POST(request: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) return NextResponse.json({ message: "Sesja wygasła." }, { status: 401 });

  let body: { currentPassword?: unknown; newPassword?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Nieprawidłowe dane." }, { status: 400 });
  }

  const currentPassword = String(body.currentPassword ?? "");
  const newPassword = String(body.newPassword ?? "");
  const passwordError = validatePassword(newPassword);
  if (passwordError) return NextResponse.json({ message: passwordError }, { status: 400 });
  if (currentPassword === newPassword) {
    return NextResponse.json({ message: "Nowe hasło musi różnić się od obecnego." }, { status: 400 });
  }

  const user = await prisma.appUser.findUnique({ where: { id: currentUser.id } });
  if (!user || !(await verifyPassword(currentPassword, user.passwordHash))) {
    return NextResponse.json({ message: "Obecne hasło jest nieprawidłowe." }, { status: 401 });
  }

  const passwordHash = await hashPassword(newPassword);
  const updated = await prisma.appUser.update({
    where: { id: user.id },
    data: { passwordHash, mustChangePassword: false, passwordChangedAt: new Date() },
    select: {
      id: true,
      login: true,
      displayName: true,
      role: true,
      isActive: true,
      mustChangePassword: true,
      lastLoginAt: true,
    },
  });

  await prisma.authSession.deleteMany({ where: { userId: user.id } });
  await clearUserSession();
  await createUserSession(toSafeUser(updated));
  await audit("PASSWORD_CHANGED", { userId: user.id });

  return NextResponse.json({ ok: true, user: toSafeUser(updated) });
}
