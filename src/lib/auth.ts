import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import {
  AUTH_COOKIE,
  DEFAULT_SESSION_HOURS,
  roleLevel,
  type AppRole,
  signAuthToken,
  verifyAuthToken,
} from "@/lib/auth-edge";

export type SafeUser = {
  id: string;
  login: string;
  displayName: string;
  role: AppRole;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: Date | null;
};

function sessionHours() {
  const parsed = Number(process.env.SESSION_TTL_HOURS || DEFAULT_SESSION_HOURS);
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 24 ? parsed : DEFAULT_SESSION_HOURS;
}

function hashSessionKey(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function toSafeUser(user: {
  id: string;
  login: string;
  displayName: string;
  role: AppRole;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: Date | null;
}): SafeUser {
  return { ...user };
}

export async function createUserSession(user: SafeUser) {
  const hours = sessionHours();
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);
  const sessionKey = randomUUID();

  await prisma.authSession.create({
    data: {
      sessionKeyHash: hashSessionKey(sessionKey),
      userId: user.id,
      expiresAt,
      userAgent: (await headers()).get("user-agent")?.slice(0, 500) || null,
      ipAddress: getRequestIp(await headers()),
    },
  });

  const issuedAt = Math.floor(Date.now() / 1000);
  const token = await signAuthToken({
    sub: user.id,
    login: user.login,
    displayName: user.displayName,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
    sessionKey,
    jti: sessionKey,
    iat: issuedAt,
    exp: Math.floor(expiresAt.getTime() / 1000),
    iss: "eduplan",
    aud: "eduplan-web",
  });

  (await cookies()).set(AUTH_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });

  return expiresAt;
}

export async function clearUserSession() {
  const store = await cookies();
  const token = store.get(AUTH_COOKIE)?.value;

  if (token) {
    try {
      const claims = await verifyAuthToken(token);
      const sessionKey = String(claims.sessionKey || claims.jti || "");
      if (sessionKey) {
        await prisma.authSession.deleteMany({
          where: { sessionKeyHash: hashSessionKey(sessionKey) },
        });
      }
    } catch {
      // Usuwamy cookie również wtedy, gdy token jest już nieważny.
    }
  }

  store.set(AUTH_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
}

export async function getCurrentUser(): Promise<SafeUser | null> {
  const token = (await cookies()).get(AUTH_COOKIE)?.value;
  if (!token) return null;

  try {
    const claims = await verifyAuthToken(token);
    const sessionKey = String(claims.sessionKey || claims.jti || "");
    if (!sessionKey || !claims.sub) return null;

    const session = await prisma.authSession.findFirst({
      where: {
        sessionKeyHash: hashSessionKey(sessionKey),
        expiresAt: { gt: new Date() },
        userId: claims.sub,
      },
      include: {
        user: {
          select: {
            id: true,
            login: true,
            displayName: true,
            role: true,
            isActive: true,
            mustChangePassword: true,
            lastLoginAt: true,
          },
        },
      },
    });

    if (!session?.user.isActive) return null;

    const now = new Date();
    if (now.getTime() - session.lastSeenAt.getTime() > 5 * 60 * 1000) {
      void prisma.authSession.update({
        where: { id: session.id },
        data: { lastSeenAt: now },
      }).catch(() => undefined);
    }

    return toSafeUser(session.user as SafeUser);
  } catch {
    return null;
  }
}

export async function requireRole(minimum: AppRole) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, status: 401, message: "Sesja wygasła. Zaloguj się ponownie." };
  if (roleLevel(user.role) < roleLevel(minimum)) {
    return { ok: false as const, status: 403, message: "Nie masz uprawnień do tej operacji." };
  }
  return { ok: true as const, user };
}

export function getRequestIp(headerStore: { get(name: string): string | null }) {
  return (
    headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headerStore.get("x-real-ip")?.trim() ||
    null
  );
}

export async function audit(
  action: string,
  options: {
    userId?: string | null;
    entityType?: string | null;
    entityId?: string | null;
    details?: Record<string, unknown> | null;
  } = {},
) {
  const headerStore = await headers();
  await prisma.auditLog.create({
    data: {
      action,
      userId: options.userId || null,
      entityType: options.entityType || null,
      entityId: options.entityId || null,
      details: options.details ? JSON.parse(JSON.stringify(options.details)) : undefined,
      ipAddress: getRequestIp(headerStore),
    },
  });
}
