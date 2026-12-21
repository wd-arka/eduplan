import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

export async function GET() {
  const access = await requireRole("VIEWER");
  if (!access.ok) return NextResponse.json({ message: access.message }, { status: access.status });
  try {
    const schoolYears = await prisma.schoolYear.findMany({
      orderBy: {
        startDate: "desc",
      },
    });

    return NextResponse.json(schoolYears);
  } catch (error) {
    console.error("GET /api/school-years:", error);

    return NextResponse.json(
      { message: "Nie udało się pobrać lat szkolnych." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const access = await requireRole("TESTER");
  if (!access.ok) return NextResponse.json({ message: access.message }, { status: access.status });
  try {
    const body = await request.json();

    const name = String(body.name ?? "").trim();
    const startDate = new Date(body.startDate);
    const endDate = new Date(body.endDate);
    const isActive = Boolean(body.isActive);

    if (!name || Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      return NextResponse.json(
        { message: "Uzupełnij nazwę oraz prawidłowe daty." },
        { status: 400 },
      );
    }

    if (startDate >= endDate) {
      return NextResponse.json(
        { message: "Data końcowa musi być późniejsza niż data początkowa." },
        { status: 400 },
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      if (isActive) {
        await tx.schoolYear.updateMany({
          data: {
            isActive: false,
          },
        });
      }

      return tx.schoolYear.create({
        data: {
          name,
          startDate,
          endDate,
          isActive,
        },
      });
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error("POST /api/school-years:", error);

    return NextResponse.json(
      { message: "Nie udało się zapisać roku szkolnego." },
      { status: 500 },
    );
  }
}
