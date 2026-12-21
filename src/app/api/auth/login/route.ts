import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { audit, createUserSession, toSafeUser } from "@/lib/auth";
import { verifyPassword } from "@/lib/password";

export const runtime = "nodejs";

function normalizeLogin(value: unknown) {
  return String(value ?? "").trim().toLocaleLowerCase("pl-PL");
}

export async function POST(request: Request) {
  let body: { login?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Nieprawidłowe dane logowania." }, { status: 400 });
  }

  const login = normalizeLogin(body.login);
  const password = String(body.password ?? "");

  if (!login || !password || login.length > 120 || password.length > 200) {
    return NextResponse.json({ message: "Podaj login i hasło." }, { status: 400 });
  }

  const user = await prisma.appUser.findUnique({ where: { login } });
  const now = new Date();

  if (user?.lockedUntil && user.lockedUntil > now) {
    await audit("LOGIN_BLOCKED", { userId: user.id });
    return NextResponse.json(
      { message: "Konto jest chwilowo zablokowane po nieudanych próbach. Spróbuj później." },
      { status: 429 },
    );
  }

  const validPassword = user ? await verifyPassword(password, user.passwordHash) : false;

  if (!user || !user.isActive || !validPassword) {
    if (user) {
      const attempts = user.failedLoginAttempts + 1;
      await prisma.appUser.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: attempts >= 5 ? 0 : attempts,
          lockedUntil: attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null,
        },
      });
      await audit("LOGIN_FAILED", { userId: user.id });
    } else {
      await audit("LOGIN_FAILED", { details: { login } });
    }

    await new Promise((resolve) => setTimeout(resolve, 350));
    return NextResponse.json({ message: "Nieprawidłowy login lub hasło." }, { status: 401 });
  }

  const updated = await prisma.appUser.update({
    where: { id: user.id },
    data: {
      lastLoginAt: now,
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
    },
  });

  await prisma.authSession.deleteMany({ where: { expiresAt: { lt: now } } });
  await createUserSession(toSafeUser(updated));
  await audit("LOGIN_SUCCESS", { userId: updated.id });

  return NextResponse.json({
    user: toSafeUser(updated),
    redirectTo: updated.mustChangePassword ? "/zmiana-hasla" : "/",
  });
}
