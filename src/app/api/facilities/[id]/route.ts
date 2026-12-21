import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(
  _request: Request,
  context: RouteContext,
) {
  const access = await requireRole("TESTER");
  if (!access.ok) return NextResponse.json({ message: access.message }, { status: access.status });
  try {
    const { id } = await context.params;

    const facility = await prisma.facility.findUnique({
      where: { id },
      select: { id: true, name: true },
    });

    if (!facility) {
      return NextResponse.json(
        { message: "Placówka nie istnieje." },
        { status: 404 },
      );
    }

    await prisma.facility.delete({ where: { id } });

    return NextResponse.json({
      message: "Placówka została usunięta.",
    });
  } catch (error) {
    console.error("DELETE /api/facilities/[id]:", error);

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      return NextResponse.json(
        {
          message:
            "Nie można usunąć placówki, ponieważ ma przypisane grupy, nauczycieli lub inne dane.",
        },
        { status: 409 },
      );
    }

    return NextResponse.json(
      { message: "Nie udało się usunąć placówki." },
      { status: 500 },
    );
  }
}
