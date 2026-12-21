import { NextResponse } from "next/server";
import { audit, clearUserSession, getCurrentUser } from "@/lib/auth";

export async function POST() {
  const user = await getCurrentUser();
  await clearUserSession();
  if (user) await audit("LOGOUT", { userId: user.id });
  return NextResponse.json({ ok: true });
}
