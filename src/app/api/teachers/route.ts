import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

export async function GET() {
  const access = await requireRole("VIEWER");
  if (!access.ok) return NextResponse.json({ message: access.message }, { status: access.status });
  try {
    const teachers = await prisma.teacher.findMany({
      include: {
        schoolYear: {
          select: {
            id: true,
            name: true,
            isActive: true,
          },
        },
        facility: {
          select: {
            id: true,
            name: true,
            shortName: true,
          },
        },
      },
      orderBy: [
        { isActive: "desc" },
        { lastName: "asc" },
        { firstName: "asc" },
      ],
    });

    return NextResponse.json(teachers);
  } catch (error) {
    console.error("GET /api/teachers:", error);

    return NextResponse.json(
      { message: "Nie udało się pobrać nauczycieli." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const access = await requireRole("TESTER");
  if (!access.ok) return NextResponse.json({ message: access.message }, { status: access.status });
  try {
    const body = await request.json();

    const firstName = String(body.firstName ?? "").trim();
    const lastName = String(body.lastName ?? "").trim();
    const email = String(body.email ?? "").trim();
    const phone = String(body.phone ?? "").trim();
    const schoolYearId = String(body.schoolYearId ?? "").trim();
    const facilityId = String(body.facilityId ?? "").trim();
    const employmentFraction = Number(body.employmentFraction ?? 1);
    const weeklyHours = Number(body.weeklyHours ?? 40);
    const pensumHours = Number(body.pensumHours ?? 25);
    const isActive = body.isActive !== false;

    if (!firstName || !lastName) {
      return NextResponse.json(
        { message: "Podaj imię i nazwisko nauczyciela." },
        { status: 400 },
      );
    }

    if (!schoolYearId || !facilityId) {
      return NextResponse.json(
        { message: "Wybierz rok szkolny i placówkę." },
        { status: 400 },
      );
    }

    if (
      !Number.isFinite(employmentFraction) ||
      employmentFraction <= 0 ||
      employmentFraction > 1
    ) {
      return NextResponse.json(
        { message: "Wymiar etatu musi być większy od 0 i nie większy niż 1." },
        { status: 400 },
      );
    }

    if (
      !Number.isFinite(weeklyHours) ||
      weeklyHours < 0.5 ||
      weeklyHours > 80 ||
      !Number.isFinite(pensumHours) ||
      pensumHours < 0 ||
      pensumHours > weeklyHours
    ) {
      return NextResponse.json(
        { message: "Godziny tygodniowo muszą wynosić co najmniej 0,5, a pensum nie może być wyższe niż liczba godzin tygodniowo." },
        { status: 400 },
      );
    }

    const facility = await prisma.facility.findFirst({
      where: {
        id: facilityId,
        schoolYearId,
      },
      select: {
        id: true,
      },
    });

    if (!facility) {
      return NextResponse.json(
        { message: "Placówka nie należy do wybranego roku szkolnego." },
        { status: 400 },
      );
    }

    const duplicate = await prisma.teacher.findFirst({
      where: {
        schoolYearId,
        facilityId,
        firstName: { equals: firstName, mode: "insensitive" },
        lastName: { equals: lastName, mode: "insensitive" },
      },
      select: { id: true },
    });

    if (duplicate) {
      return NextResponse.json(
        {
          message:
            "Nauczyciel o tym imieniu i nazwisku już istnieje w tej placówce i roku szkolnym.",
        },
        { status: 409 },
      );
    }

    const teacher = await prisma.teacher.create({
      data: {
        firstName,
        lastName,
        email: email || null,
        phone: phone || null,
        schoolYearId,
        facilityId,
        employmentFraction,
        weeklyHours,
        pensumHours,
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
        facility: {
          select: {
            id: true,
            name: true,
            shortName: true,
          },
        },
      },
    });

    return NextResponse.json(teacher, { status: 201 });
  } catch (error) {
    console.error("POST /api/teachers:", error);

    return NextResponse.json(
      { message: "Nie udało się zapisać nauczyciela." },
      { status: 500 },
    );
  }
}
