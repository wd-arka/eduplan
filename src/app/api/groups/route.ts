import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

export async function GET() {
  const access = await requireRole("VIEWER");
  if (!access.ok) return NextResponse.json({ message: access.message }, { status: access.status });
  try {
    const groups = await prisma.group.findMany({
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
        { groupNumber: { sort: "asc", nulls: "last" } },
        { name: "asc" },
      ],
    });

    return NextResponse.json(groups);
  } catch (error) {
    console.error("GET /api/groups:", error);

    return NextResponse.json(
      { message: "Nie udało się pobrać grup." },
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
    const groupNumber = Number(body.groupNumber);
    const ageGroup = String(body.ageGroup ?? "").trim();
    const room = String(body.room ?? "").trim();
    const schoolYearId = String(body.schoolYearId ?? "").trim();
    const facilityId = String(body.facilityId ?? "").trim();
    const openTime = String(body.openTime ?? "").trim();
    const closeTime = String(body.closeTime ?? "").trim();
    const childrenCount = Number(body.childrenCount ?? 0);
    const isActive = body.isActive !== false;

    if (!Number.isInteger(groupNumber) || groupNumber < 1 || groupNumber > 999) {
      return NextResponse.json(
        { message: "Numer grupy musi być liczbą od 1 do 999." },
        { status: 400 },
      );
    }

    if (!name) {
      return NextResponse.json(
        { message: "Podaj nazwę grupy." },
        { status: 400 },
      );
    }

    if (!schoolYearId || !facilityId) {
      return NextResponse.json(
        { message: "Wybierz rok szkolny i placówkę." },
        { status: 400 },
      );
    }

    if (!openTime || !closeTime || openTime >= closeTime) {
      return NextResponse.json(
        { message: "Godzina zamknięcia musi być późniejsza niż godzina otwarcia." },
        { status: 400 },
      );
    }

    if (!Number.isInteger(childrenCount) || childrenCount < 0 || childrenCount > 99) {
      return NextResponse.json(
        { message: "Liczba dzieci musi być liczbą od 0 do 99." },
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

    const duplicateNumber = await prisma.group.findFirst({
      where: { schoolYearId, facilityId, groupNumber },
      select: { id: true },
    });

    if (duplicateNumber) {
      return NextResponse.json(
        { message: "Grupa o tym numerze już istnieje w wybranej placówce i roku szkolnym." },
        { status: 409 },
      );
    }

    const group = await prisma.group.create({
      data: {
        groupNumber,
        name,
        ageGroup: ageGroup || null,
        room: room || null,
        childrenCount,
        openTime,
        closeTime,
        schoolYearId,
        facilityId,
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

    return NextResponse.json(group, { status: 201 });
  } catch (error) {
    console.error("POST /api/groups:", error);

    return NextResponse.json(
      { message: "Nie udało się zapisać grupy." },
      { status: 500 },
    );
  }
}
