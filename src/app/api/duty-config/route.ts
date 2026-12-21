import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

const validTime = (value: unknown) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value ?? ""));

export async function GET(request: Request) {
  const access = await requireRole("VIEWER");
  if (!access.ok) return NextResponse.json({ message: access.message }, { status: access.status });
  const facilityId = new URL(request.url).searchParams.get("facilityId")?.trim();
  if (!facilityId) return NextResponse.json({ message: "Brak identyfikatora placówki." }, { status: 400 });
  try {
    const facility = await prisma.facility.findUnique({ where: { id: facilityId }, select: { id: true } });
    if (!facility) return NextResponse.json({ message: "Placówka nie istnieje." }, { status: 404 });
    const [facilityDays, groups] = await Promise.all([
      prisma.facilityDutyDay.findMany({ where: { facilityId }, orderBy: { dayOfWeek: "asc" } }),
      prisma.group.findMany({ where: { facilityId, isActive: true }, include: { dutyDays: true }, orderBy: [{ groupNumber: "asc" }, { name: "asc" }] }),
    ]);
    return NextResponse.json({ facilityDays, groups: groups.map(g => ({ id:g.id, name:g.name, groupNumber:g.groupNumber, childrenCount:g.childrenCount ?? 0, openTime:g.openTime, closeTime:g.closeTime, dutyDays:g.dutyDays })) });
  } catch (error) {
    console.error("GET /api/duty-config:", error);
    return NextResponse.json({ message: "Nie udało się pobrać ustawień dyżurów." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const access = await requireRole("TESTER");
  if (!access.ok) return NextResponse.json({ message: access.message }, { status: access.status });
  try {
    const body = await request.json() as { facilityId?:string; facilityDays?:any[]; groupDays?:any[] };
    const facilityId = String(body.facilityId ?? "").trim();
    if (!facilityId || !Array.isArray(body.facilityDays) || !Array.isArray(body.groupDays)) return NextResponse.json({ message: "Niepełne dane konfiguracji." }, { status: 400 });
    const groupIds = new Set((await prisma.group.findMany({ where:{ facilityId }, select:{ id:true } })).map(x=>x.id));
    for (const day of body.facilityDays) {
      if (!Number.isInteger(day.dayOfWeek) || day.dayOfWeek < 1 || day.dayOfWeek > 5 || !validTime(day.openTime) || !validTime(day.closeTime) || day.openTime >= day.closeTime) return NextResponse.json({ message:"Nieprawidłowe godziny placówki." }, { status:400 });
      if (day.morningDutyGroupId && !groupIds.has(day.morningDutyGroupId)) return NextResponse.json({ message:"Nieprawidłowa grupa dyżurna poranna." }, { status:400 });
      if (day.afternoonDutyGroupId && !groupIds.has(day.afternoonDutyGroupId)) return NextResponse.json({ message:"Nieprawidłowa grupa dyżurna popołudniowa." }, { status:400 });
    }
    for (const day of body.groupDays) {
      if (!groupIds.has(day.groupId) || !Number.isInteger(day.dayOfWeek) || day.dayOfWeek < 1 || day.dayOfWeek > 5 || !validTime(day.ownOpenTime) || !validTime(day.ownCloseTime) || day.ownOpenTime >= day.ownCloseTime) return NextResponse.json({ message:"Nieprawidłowe godziny grupy." }, { status:400 });
    }
    await prisma.$transaction(async tx => {
      for (const day of body.facilityDays!) await tx.facilityDutyDay.upsert({
        where:{ facilityId_dayOfWeek:{ facilityId, dayOfWeek:day.dayOfWeek } },
        create:{ facilityId, dayOfWeek:day.dayOfWeek, openTime:day.openTime, closeTime:day.closeTime, morningDutyGroupId:day.morningDutyGroupId || null, afternoonDutyGroupId:day.afternoonDutyGroupId || null, minMorningStaff:Math.max(1,Number(day.minMorningStaff)||1), minAfternoonStaff:Math.max(1,Number(day.minAfternoonStaff)||1), maxChildrenPerTeacher:Math.max(1,Number(day.maxChildrenPerTeacher)||25) },
        update:{ openTime:day.openTime, closeTime:day.closeTime, morningDutyGroupId:day.morningDutyGroupId || null, afternoonDutyGroupId:day.afternoonDutyGroupId || null, minMorningStaff:Math.max(1,Number(day.minMorningStaff)||1), minAfternoonStaff:Math.max(1,Number(day.minAfternoonStaff)||1), maxChildrenPerTeacher:Math.max(1,Number(day.maxChildrenPerTeacher)||25) },
      });
      for (const day of body.groupDays!) await tx.groupDutyDay.upsert({
        where:{ groupId_dayOfWeek:{ groupId:day.groupId, dayOfWeek:day.dayOfWeek } },
        create:{ groupId:day.groupId, dayOfWeek:day.dayOfWeek, ownOpenTime:day.ownOpenTime, ownCloseTime:day.ownCloseTime },
        update:{ ownOpenTime:day.ownOpenTime, ownCloseTime:day.ownCloseTime },
      });
    });
    return NextResponse.json({ message:"Ustawienia dyżurów zostały zapisane." });
  } catch (error) {
    console.error("PUT /api/duty-config:", error);
    return NextResponse.json({ message:"Nie udało się zapisać ustawień dyżurów." }, { status:500 });
  }
}
