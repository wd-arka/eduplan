import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({
      status: "ok",
      service: "eduplan",
      environment: process.env.NEXT_PUBLIC_APP_ENV || process.env.NODE_ENV || "unknown",
      database: "ok",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("GET /api/health:", error);
    return NextResponse.json(
      {
        status: "error",
        service: "eduplan",
        database: "unavailable",
        timestamp: new Date().toISOString(),
      },
      { status: 503 },
    );
  }
}
