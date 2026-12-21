import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

export async function GET() {
  const access = await requireRole("VIEWER");
  if (!access.ok) return NextResponse.json({ message: access.message }, { status: access.status });
  try {
    const facilities = await prisma.facility.findMany({
      include: {
        schoolYear: {
          select: {
            id: true,
            name: true,
            isActive: true,
          },
        },
      },
      orderBy: [
        {
          isActive: "desc",
        },
        {
          name: "asc",
        },
      ],
    });

    return NextResponse.json(facilities);
  } catch (error) {
    console.error("GET /api/facilities:", error);

    return NextResponse.json(
      { message: "Nie udało się pobrać placówek." },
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
    const shortName = String(body.shortName ?? "").trim();
    const address = String(body.address ?? "").trim();
    const city = String(body.city ?? "").trim();
    const schoolYearId = String(body.schoolYearId ?? "").trim();
    const isActive = body.isActive !== false;

    if (!name) {
      return NextResponse.json(
        { message: "Podaj nazwę placówki." },
        { status: 400 },
      );
    }

    if (!schoolYearId) {
      return NextResponse.json(
        { message: "Wybierz rok szkolny." },
        { status: 400 },
      );
    }

    const schoolYear = await prisma.schoolYear.findUnique({
      where: {
        id: schoolYearId,
      },
      select: {
        id: true,
      },
    });

    if (!schoolYear) {
      return NextResponse.json(
        { message: "Wybrany rok szkolny nie istnieje." },
        { status: 404 },
      );
    }

    const facility = await prisma.facility.create({
      data: {
        name,
        shortName: shortName || null,
        address: address || null,
        city: city || null,
        schoolYearId,
        isActive,
      },
      include: {
        schoolYear: {
          select: {
            id: true,
            name: true,
            isActive: true,
          },
        },
      },
    });

    return NextResponse.json(facility, { status: 201 });
  } catch (error) {
    console.error("POST /api/facilities:", error);

    return NextResponse.json(
      { message: "Nie udało się zapisać placówki." },
      { status: 500 },
    );
  }
}
