import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

type RouteContext = { params: Promise<{ id: string }> };

export async function PUT(request: Request, context: RouteContext) {
  const access = await requireRole("TESTER");
  if (!access.ok) return NextResponse.json({ message: access.message }, { status: access.status });
  try {
    const { id } = await context.params;
    const body = await request.json();
    const teacherId = String(body.teacherId ?? "").trim();
    const groupId = String(body.groupId ?? "").trim();
    const role = String(body.role ?? "TEACHER").trim().toUpperCase();
    const isPrimary = body.isPrimary === true;

    if (!teacherId || !groupId) {
      return NextResponse.json({ message: "Wybierz nauczyciela i grupę." }, { status: 400 });
    }

    const existing = await prisma.teacherGroupAssignment.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return NextResponse.json({ message: "Przypisanie nie istnieje." }, { status: 404 });

    const [teacher, group] = await Promise.all([
      prisma.teacher.findUnique({ where: { id: teacherId }, select: { id: true, schoolYearId: true, facilityId: true } }),
      prisma.group.findUnique({ where: { id: groupId }, select: { id: true, schoolYearId: true, facilityId: true } }),
    ]);

    if (!teacher || !group) return NextResponse.json({ message: "Nauczyciel lub grupa nie istnieje." }, { status: 404 });
    if (teacher.schoolYearId !== group.schoolYearId) return NextResponse.json({ message: "Nauczyciel i grupa muszą należeć do tego samego roku szkolnego." }, { status: 400 });
    if (teacher.facilityId !== group.facilityId) return NextResponse.json({ message: "Nauczyciel i grupa muszą należeć do tej samej placówki." }, { status: 400 });

    const assignment = await prisma.$transaction(async (tx) => {
      if (isPrimary) {
        await tx.teacherGroupAssignment.updateMany({ where: { groupId, isPrimary: true, id: { not: id } }, data: { isPrimary: false } });
      }
      return tx.teacherGroupAssignment.update({
        where: { id },
        data: { teacherId, groupId, role: role || "TEACHER", isPrimary },
      });
    });

    return NextResponse.json(assignment);
  } catch (error) {
    console.error("PUT /api/teacher-group-assignments/[id]:", error);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ message: "Ten nauczyciel jest już przypisany do wybranej grupy." }, { status: 409 });
    }
    return NextResponse.json({ message: "Nie udało się zmienić przypisania." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const access = await requireRole("TESTER");
  if (!access.ok) return NextResponse.json({ message: access.message }, { status: access.status });
  try {
    const { id } = await context.params;
    const assignment = await prisma.teacherGroupAssignment.findUnique({ where: { id }, select: { id: true } });
    if (!assignment) return NextResponse.json({ message: "Przypisanie nie istnieje." }, { status: 404 });
    await prisma.teacherGroupAssignment.delete({ where: { id } });
    return NextResponse.json({ message: "Przypisanie zostało usunięte." });
  } catch (error) {
    console.error("DELETE /api/teacher-group-assignments/[id]:", error);
    return NextResponse.json({ message: "Nie udało się usunąć przypisania." }, { status: 500 });
  }
}
