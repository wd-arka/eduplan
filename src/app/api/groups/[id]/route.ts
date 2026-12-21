import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

type RouteContext = {
  params: Promise<{ id: string }>;
};


function normalize(value: unknown) {
  return String(value ?? "").trim();
}

export async function PUT(request: Request, context: RouteContext) {
  const access = await requireRole("TESTER");
  if (!access.ok) return NextResponse.json({ message: access.message }, { status: access.status });

  try {
    const { id } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;

    const existing = await prisma.group.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return NextResponse.json({ message: "Grupa nie istnieje." }, { status: 404 });

    const groupNumber = Number(body.groupNumber);
    const name = normalize(body.name);
    const ageGroup = normalize(body.ageGroup);
    const room = normalize(body.room);
    const schoolYearId = normalize(body.schoolYearId);
    const facilityId = normalize(body.facilityId);
    const openTime = normalize(body.openTime);
    const closeTime = normalize(body.closeTime);
    const childrenCount = Number(body.childrenCount ?? 0);
    const isActive = body.isActive !== false;

    if (!Number.isInteger(groupNumber) || groupNumber < 1 || groupNumber > 999)
      return NextResponse.json({ message: "Numer grupy musi być liczbą od 1 do 999." }, { status: 400 });
    if (!name) return NextResponse.json({ message: "Podaj nazwę grupy." }, { status: 400 });
    if (!schoolYearId || !facilityId)
      return NextResponse.json({ message: "Wybierz rok szkolny i placówkę." }, { status: 400 });
    if (!openTime || !closeTime || openTime >= closeTime)
      return NextResponse.json({ message: "Godzina zamknięcia musi być późniejsza niż godzina otwarcia." }, { status: 400 });
    if (!Number.isInteger(childrenCount) || childrenCount < 0 || childrenCount > 99)
      return NextResponse.json({ message: "Liczba dzieci musi być liczbą od 0 do 99." }, { status: 400 });

    const facility = await prisma.facility.findFirst({
      where: { id: facilityId, schoolYearId },
      select: { id: true },
    });
    if (!facility)
      return NextResponse.json({ message: "Placówka nie należy do wybranego roku szkolnego." }, { status: 400 });

    const duplicateNumber = await prisma.group.findFirst({
      where: { schoolYearId, facilityId, groupNumber, id: { not: id } },
      select: { id: true },
    });
    if (duplicateNumber)
      return NextResponse.json({ message: "Grupa o tym numerze już istnieje w wybranej placówce i roku szkolnym." }, { status: 409 });

    const group = await prisma.group.update({
      where: { id },
      data: { groupNumber, name, ageGroup: ageGroup || null, room: room || null, childrenCount, openTime, closeTime, schoolYearId, facilityId, isActive },
      include: {
        schoolYear: { select: { id: true, name: true, isActive: true } },
        facility: { select: { id: true, name: true, shortName: true } },
      },
    });

    return NextResponse.json(group);
  } catch (error) {
    console.error("PUT /api/groups/[id]:", error);
    return NextResponse.json({ message: "Nie udało się zaktualizować grupy." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: RouteContext,
) {
  const access = await requireRole("TESTER");
  if (!access.ok) return NextResponse.json({ message: access.message }, { status: access.status });
  try {
    const { id } = await context.params;

    const group = await prisma.group.findUnique({
      where: { id },
      select: { id: true, name: true },
    });

    if (!group) {
      return NextResponse.json(
        { message: "Grupa nie istnieje." },
        { status: 404 },
      );
    }

    await prisma.group.delete({ where: { id } });

    return NextResponse.json({
      message: "Grupa została usunięta.",
    });
  } catch (error) {
    console.error("DELETE /api/groups/[id]:", error);

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      return NextResponse.json(
        {
          message:
            "Nie można usunąć grupy, ponieważ ma przypisanych nauczycieli, grafik lub inne dane.",
        },
        { status: 409 },
      );
    }

    return NextResponse.json(
      { message: "Nie udało się usunąć grupy." },
      { status: 500 },
    );
  }
}
