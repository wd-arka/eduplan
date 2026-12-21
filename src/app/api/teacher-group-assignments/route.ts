import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

export async function GET() {
  const access = await requireRole("VIEWER");
  if (!access.ok) return NextResponse.json({ message: access.message }, { status: access.status });
  try {
    const assignments = await prisma.teacherGroupAssignment.findMany({
      include: {
        teacher: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            isActive: true,
            schoolYearId: true,
            facilityId: true,
          },
        },
        group: {
          select: {
            id: true,
            name: true,
            isActive: true,
            schoolYearId: true,
            facilityId: true,
            facility: {
              select: {
                id: true,
                name: true,
                shortName: true,
              },
            },
            schoolYear: {
              select: {
                id: true,
                name: true,
                isActive: true,
              },
            },
          },
        },
      },
      orderBy: [
        { group: { name: "asc" } },
        { isPrimary: "desc" },
        { teacher: { lastName: "asc" } },
      ],
    });

    return NextResponse.json(assignments);
  } catch (error) {
    console.error("GET /api/teacher-group-assignments:", error);

    return NextResponse.json(
      { message: "Nie udało się pobrać przypisań." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const access = await requireRole("TESTER");
  if (!access.ok) return NextResponse.json({ message: access.message }, { status: access.status });
  try {
    const body = await request.json();

    const teacherId = String(body.teacherId ?? "").trim();
    const groupId = String(body.groupId ?? "").trim();
    const role = String(body.role ?? "TEACHER").trim().toUpperCase();
    const isPrimary = body.isPrimary === true;

    if (!teacherId || !groupId) {
      return NextResponse.json(
        { message: "Wybierz nauczyciela i grupę." },
        { status: 400 },
      );
    }

    const [teacher, group] = await Promise.all([
      prisma.teacher.findUnique({
        where: { id: teacherId },
        select: {
          id: true,
          schoolYearId: true,
          facilityId: true,
          isActive: true,
        },
      }),
      prisma.group.findUnique({
        where: { id: groupId },
        select: {
          id: true,
          schoolYearId: true,
          facilityId: true,
          isActive: true,
        },
      }),
    ]);

    if (!teacher || !group) {
      return NextResponse.json(
        { message: "Wybrany nauczyciel lub grupa nie istnieje." },
        { status: 404 },
      );
    }

    if (teacher.schoolYearId !== group.schoolYearId) {
      return NextResponse.json(
        { message: "Nauczyciel i grupa muszą należeć do tego samego roku szkolnego." },
        { status: 400 },
      );
    }

    if (teacher.facilityId !== group.facilityId) {
      return NextResponse.json(
        { message: "Nauczyciel i grupa muszą należeć do tej samej placówki." },
        { status: 400 },
      );
    }

    if (isPrimary) {
      await prisma.teacherGroupAssignment.updateMany({
        where: {
          groupId,
          isPrimary: true,
        },
        data: {
          isPrimary: false,
        },
      });
    }

    const assignment = await prisma.teacherGroupAssignment.create({
      data: {
        teacherId,
        groupId,
        role: role || "TEACHER",
        isPrimary,
      },
      include: {
        teacher: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            isActive: true,
          },
        },
        group: {
          select: {
            id: true,
            name: true,
            isActive: true,
            facility: {
              select: {
                id: true,
                name: true,
                shortName: true,
              },
            },
            schoolYear: {
              select: {
                id: true,
                name: true,
                isActive: true,
              },
            },
          },
        },
      },
    });

    return NextResponse.json(assignment, { status: 201 });
  } catch (error) {
    console.error("POST /api/teacher-group-assignments:", error);

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { message: "Ten nauczyciel jest już przypisany do wybranej grupy." },
        { status: 409 },
      );
    }

    return NextResponse.json(
      { message: "Nie udało się zapisać przypisania." },
      { status: 500 },
    );
  }
}
