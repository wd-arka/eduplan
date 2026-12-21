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

async function validateTeacherPayload(body: Record<string, unknown>, teacherId?: string) {
  const firstName = normalize(body.firstName);
  const lastName = normalize(body.lastName);
  const email = normalize(body.email);
  const phone = normalize(body.phone);
  const schoolYearId = normalize(body.schoolYearId);
  const facilityId = normalize(body.facilityId);
  const employmentFraction = Number(body.employmentFraction ?? 1);
  const weeklyHours = Number(body.weeklyHours ?? 40);
  const pensumHours = Number(body.pensumHours ?? 25);
  const isActive = body.isActive !== false;

  if (!firstName || !lastName) {
    return {
      error: NextResponse.json(
        { message: "Podaj imię i nazwisko nauczyciela." },
        { status: 400 },
      ),
    };
  }

  if (!schoolYearId || !facilityId) {
    return {
      error: NextResponse.json(
        { message: "Wybierz rok szkolny i placówkę." },
        { status: 400 },
      ),
    };
  }

  if (
    !Number.isFinite(employmentFraction) ||
    employmentFraction <= 0 ||
    employmentFraction > 1
  ) {
    return {
      error: NextResponse.json(
        { message: "Wymiar etatu musi być większy od 0 i nie większy niż 1." },
        { status: 400 },
      ),
    };
  }

  if (
    !Number.isFinite(weeklyHours) ||
    weeklyHours < 0.5 ||
    weeklyHours > 80 ||
    !Number.isFinite(pensumHours) ||
    pensumHours < 0 ||
    pensumHours > weeklyHours
  ) {
    return {
      error: NextResponse.json(
        { message: "Godziny tygodniowo muszą wynosić co najmniej 0,5, a pensum nie może być wyższe niż liczba godzin tygodniowo." },
        { status: 400 },
      ),
    };
  }

  const facility = await prisma.facility.findFirst({
    where: { id: facilityId, schoolYearId },
    select: { id: true },
  });

  if (!facility) {
    return {
      error: NextResponse.json(
        { message: "Placówka nie należy do wybranego roku szkolnego." },
        { status: 400 },
      ),
    };
  }

  const possibleDuplicates = await prisma.teacher.findMany({
    where: {
      schoolYearId,
      facilityId,
      ...(teacherId ? { id: { not: teacherId } } : {}),
    },
    select: { id: true, firstName: true, lastName: true },
  });

  const duplicate = possibleDuplicates.find(
    (teacher: { id: string; firstName: string; lastName: string }) =>
      teacher.firstName.trim().toLocaleLowerCase("pl-PL") ===
        firstName.toLocaleLowerCase("pl-PL") &&
      teacher.lastName.trim().toLocaleLowerCase("pl-PL") ===
        lastName.toLocaleLowerCase("pl-PL"),
  );

  if (duplicate) {
    return {
      error: NextResponse.json(
        {
          message:
            "Nauczyciel o tym imieniu i nazwisku już istnieje w tej placówce i roku szkolnym.",
        },
        { status: 409 },
      ),
    };
  }

  return {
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
  };
}

export async function PUT(request: Request, context: RouteContext) {
  const access = await requireRole("TESTER");
  if (!access.ok) return NextResponse.json({ message: access.message }, { status: access.status });
  try {
    const { id } = await context.params;

    const existing = await prisma.teacher.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json(
        { message: "Nauczyciel nie istnieje." },
        { status: 404 },
      );
    }

    const body = (await request.json()) as Record<string, unknown>;
    const validation = await validateTeacherPayload(body, id);

    if (validation.error) {
      return validation.error;
    }

    const teacher = await prisma.teacher.update({
      where: { id },
      data: validation.data,
      include: {
        schoolYear: {
          select: { id: true, name: true, isActive: true },
        },
        facility: {
          select: { id: true, name: true, shortName: true },
        },
      },
    });

    return NextResponse.json(teacher);
  } catch (error) {
    console.error("PUT /api/teachers/[id]:", error);

    return NextResponse.json(
      { message: "Nie udało się zaktualizować nauczyciela." },
      { status: 500 },
    );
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

    const teacher = await prisma.teacher.findUnique({
      where: { id },
      select: { id: true, firstName: true, lastName: true },
    });

    if (!teacher) {
      return NextResponse.json(
        { message: "Nauczyciel nie istnieje." },
        { status: 404 },
      );
    }

    await prisma.teacher.delete({ where: { id } });

    return NextResponse.json({
      message: "Nauczyciel został usunięty.",
    });
  } catch (error) {
    console.error("DELETE /api/teachers/[id]:", error);

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      return NextResponse.json(
        {
          message:
            "Nie można usunąć nauczyciela, ponieważ ma przypisany grafik lub inne dane.",
        },
        { status: 409 },
      );
    }

    return NextResponse.json(
      { message: "Nie udało się usunąć nauczyciela." },
      { status: 500 },
    );
  }
}
