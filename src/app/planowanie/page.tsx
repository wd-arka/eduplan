"use client";

import Link from "next/link";
import { type ChangeEvent, type KeyboardEvent, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bot,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Download,
  DoorOpen,
  FileSpreadsheet,
  Gauge,
  GraduationCap,
  Printer,
  RefreshCw,
  Save,
  Send,
  Sparkles,
  Trash2,
  Undo2,
  Users,
  X,
} from "lucide-react";
import "../planning-center.css";

type SchoolYear = { id: string; name: string; isActive: boolean };
type Facility = { id: string; name: string; shortName: string | null; schoolYear: SchoolYear };
type Teacher = {
  id: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  schoolYear: SchoolYear;
  facility: { id: string; name: string; shortName: string | null };
  weeklyHours?: number | string | null;
  weekHours?: number | string | null;
  weeklyWorkHours?: number | string | null;
  workHoursPerWeek?: number | string | null;
  employmentHoursPerWeek?: number | string | null;
  weeklyLimit?: number | string | null;
  pensumHours?: number | string | null;
  pensum?: number | string | null;
  teachingHoursPerWeek?: number | string | null;
  employment?: { weeklyHours?: number | string | null; pensumHours?: number | string | null } | null;
};
type Group = { id: string; name: string; groupNumber?: number | null; childrenCount?: number | null; openTime?: string; closeTime?: string; isActive: boolean; schoolYear: SchoolYear; facility: { id: string; name: string; shortName: string | null } | null };
type Assignment = { id: string; role: string; isPrimary: boolean; teacher: { id: string; firstName: string; lastName: string; isActive: boolean }; group: Group };
type Tab = "hours" | "pensum" | "staffing" | "duty" | "generator" | "reports";
type ScheduleView = "list" | "timeline";
type ScheduleFilter = "all" | "problems" | "coverage" | "limits";
type NumberMap = Record<string, number>;
type GeneratedShift = { day: string; groupId: string; groupName: string; teacherId: string; teacherName: string; start: string; end: string; hours: number; isPrimary: boolean; kind?: "GROUP" | "MORNING_DUTY" | "AFTERNOON_DUTY" };
type FacilityDutyDay = { dayOfWeek:number; openTime:string; closeTime:string; morningDutyGroupId:string|null; afternoonDutyGroupId:string|null; minMorningStaff:number; minAfternoonStaff:number; maxChildrenPerTeacher:number };
type GroupDutyDay = { groupId:string; dayOfWeek:number; ownOpenTime:string; ownCloseTime:string };
type DutyConfig = { facilityDays:FacilityDutyDay[]; groups:Array<{id:string;name:string;groupNumber:number|null;childrenCount:number;openTime:string;closeTime:string;dutyDays:Array<{dayOfWeek:number;ownOpenTime:string;ownCloseTime:string}>}> };
type AiOperation = {
  type: "update_shift" | "add_shift" | "delete_shift";
  originalDay: string;
  originalGroupId: string;
  originalTeacherId: string;
  originalStart: string;
  originalEnd: string;
  day: string;
  groupId: string;
  teacherId: string;
  start: string;
  end: string;
  reason: string;
};
type AiException = {
  type: "weekly_limit";
  teacherId: string;
  maxOverageHours: number;
  reason: string;
};
type AiProposal = { reply: string; summary: string; canApply: boolean; operations: AiOperation[]; warnings: string[]; exceptions: AiException[] };
type AiChatMessage = { role: "user" | "assistant"; text: string; createdAt: string };

const HOURS_KEY = "eduplan.assignmentHours.v1";
const TARGETS_KEY = "eduplan.teacherTargets.v1";
const REQUIREMENTS_KEY = "eduplan.groupStaffingRequirements.v1";
const PENSUM_KEY = "eduplan.assignmentPensumHours.v1";
const GENERATOR_SETTINGS_KEY = "eduplan.generatorSettings.v1";
const GENERATED_SCHEDULE_KEY = "eduplan.generatedSchedule.v1";
const AI_CHAT_KEY = "eduplan.aiScheduleChat.v2";
const AI_PROPOSAL_KEY = "eduplan.aiScheduleProposal.v2";
const AI_EXCEPTIONS_KEY = "eduplan.aiScheduleApprovedExceptions.v1";
const DAYS = ["Poniedziałek", "Wtorek", "Środa", "Czwartek", "Piątek"];
const DAY_SHORT = ["Pon", "Wt", "Śr", "Czw", "Pt"];

function n(value: unknown) { const x = Number(value); return Number.isFinite(x) && x > 0 ? x : 0; }
function weeklyLimit(t: Teacher) { return [t.weeklyHours,t.weekHours,t.weeklyWorkHours,t.workHoursPerWeek,t.employmentHoursPerWeek,t.weeklyLimit,t.employment?.weeklyHours].map(n).find(Boolean) || 0; }
function pensumLimit(t: Teacher) { return [t.pensumHours,t.pensum,t.teachingHoursPerWeek,t.employment?.pensumHours].map(n).find(Boolean) || 0; }
function timeToMinutes(value: string) { const [h,m] = value.split(":").map(Number); return h * 60 + m; }
function minutesToTime(value: number) { const safe = Math.max(0, Math.min(24 * 60 - 1, Math.round(value))); return `${String(Math.floor(safe/60)).padStart(2,"0")}:${String(safe%60).padStart(2,"0")}`; }
function csvDownload(filename: string, rows: (string | number)[][]) {
  const csv = rows.map(row => row.map(cell => `"${String(cell).replaceAll('"','""')}"`).join(";")).join("\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
}

export default function PlanningCenterPage() {
  const [years,setYears] = useState<SchoolYear[]>([]);
  const [facilities,setFacilities] = useState<Facility[]>([]);
  const [teachers,setTeachers] = useState<Teacher[]>([]);
  const [groups,setGroups] = useState<Group[]>([]);
  const [assignments,setAssignments] = useState<Assignment[]>([]);
  const [yearId,setYearId] = useState("");
  const [facilityId,setFacilityId] = useState("");
  const [tab,setTab] = useState<Tab>("hours");
  const [hours,setHours] = useState<NumberMap>({});
  const [targets,setTargets] = useState<NumberMap>({});
  const [requirements,setRequirements] = useState<NumberMap>({});
  const [pensum,setPensum] = useState<NumberMap>({});
  const [loading,setLoading] = useState(true);
  const [message,setMessage] = useState("");
  const [settings,setSettings] = useState({ open:"06:30", close:"16:30", shiftHours:8, minimumCoverage:1 });
  const [schedule,setSchedule] = useState<GeneratedShift[]>([]);
  const [savedSchedule,setSavedSchedule] = useState<GeneratedShift[]>([]);
  const [selectedDay,setSelectedDay] = useState(DAYS[0]);
  const [scheduleView,setScheduleView] = useState<ScheduleView>("timeline");
  const [scheduleFilter,setScheduleFilter] = useState<ScheduleFilter>("all");
  const [aiMessages,setAiMessages] = useState<AiChatMessage[]>([]);
  const [aiPrompt,setAiPrompt] = useState("");
  const [aiLoading,setAiLoading] = useState(false);
  const [aiProposal,setAiProposal] = useState<AiProposal | null>(null);
  const [approvedAiExceptions,setApprovedAiExceptions] = useState<AiException[]>([]);
  const [savedAiExceptions,setSavedAiExceptions] = useState<AiException[]>([]);
  const [aiUndoSchedule,setAiUndoSchedule] = useState<GeneratedShift[] | null>(null);
  const [aiUndoExceptions,setAiUndoExceptions] = useState<AiException[] | null>(null);
  const [aiError,setAiError] = useState("");
  const [dutyConfig,setDutyConfig] = useState<DutyConfig | null>(null);
  const [dutyLoading,setDutyLoading] = useState(false);
  const [dutySaving,setDutySaving] = useState(false);
  const [dutyDay,setDutyDay] = useState(1);

  useEffect(() => {
    try {
      const requestedTab = new URLSearchParams(window.location.search).get("tab");
      if (["hours", "pensum", "staffing", "duty", "generator", "reports"].includes(requestedTab || "")) {
        setTab(requestedTab as Tab);
      }
      setHours(JSON.parse(localStorage.getItem(HOURS_KEY)||"{}"));
      setTargets(JSON.parse(localStorage.getItem(TARGETS_KEY)||"{}"));
      setRequirements(JSON.parse(localStorage.getItem(REQUIREMENTS_KEY)||"{}"));
      setPensum(JSON.parse(localStorage.getItem(PENSUM_KEY)||"{}"));
      setSettings({ open:"06:30", close:"16:30", shiftHours:8, minimumCoverage:1, ...JSON.parse(localStorage.getItem(GENERATOR_SETTINGS_KEY)||"{}") });
      const loadedSchedule = JSON.parse(localStorage.getItem(GENERATED_SCHEDULE_KEY)||"[]") as GeneratedShift[];
      setSchedule(loadedSchedule);
      setSavedSchedule(loadedSchedule);
      const loadedChat = JSON.parse(localStorage.getItem(AI_CHAT_KEY)||"[]") as AiChatMessage[];
      setAiMessages(Array.isArray(loadedChat) ? loadedChat.slice(-20) : []);
      const loadedProposal = JSON.parse(localStorage.getItem(AI_PROPOSAL_KEY)||"null") as AiProposal | null;
      if (loadedProposal && Array.isArray(loadedProposal.operations)) setAiProposal({...loadedProposal,exceptions:Array.isArray(loadedProposal.exceptions)?loadedProposal.exceptions:[]});
      const loadedExceptions = JSON.parse(localStorage.getItem(AI_EXCEPTIONS_KEY)||"[]") as AiException[];
      const safeExceptions = Array.isArray(loadedExceptions) ? loadedExceptions.filter(x=>x?.type==="weekly_limit"&&typeof x.teacherId==="string"&&Number.isFinite(x.maxOverageHours)) : [];
      setApprovedAiExceptions(safeExceptions);
      setSavedAiExceptions(safeExceptions);
    } catch {}
    void load();
  },[]);

  async function load() {
    setLoading(true);
    try {
      const rs = await Promise.all(["school-years","facilities","teachers","groups","teacher-group-assignments"].map(x=>fetch(`/api/${x}`,{cache:"no-store"})));
      if (rs.some(x=>!x.ok)) throw new Error("Nie udało się pobrać danych.");
      const [yd,fd,td,gd,ad] = await Promise.all(rs.map(x=>x.json()));
      setYears(yd); setFacilities(fd); setTeachers(td); setGroups(gd); setAssignments(ad);
      const y = yearId || yd.find((x:SchoolYear)=>x.isActive)?.id || yd[0]?.id || "";
      const f = fd.find((x:Facility)=>x.schoolYear.id===y)?.id || "";
      setYearId(y); setFacilityId(f);
    } catch(e) { setMessage(e instanceof Error ? e.message : "Błąd pobierania danych."); }
    finally { setLoading(false); }
  }

  async function loadDutyConfig(id:string) {
    if (!id) { setDutyConfig(null); return; }
    setDutyLoading(true);
    try {
      const response=await fetch(`/api/duty-config?facilityId=${encodeURIComponent(id)}`,{cache:"no-store"});
      const data=await response.json();
      if (!response.ok) throw new Error(data.message||"Nie udało się pobrać dyżurów.");
      setDutyConfig(data);
    } catch(e) { setMessage(e instanceof Error?e.message:"Błąd ustawień dyżurów."); }
    finally { setDutyLoading(false); }
  }

  useEffect(()=>{ void loadDutyConfig(facilityId); },[facilityId]);

  function updateFacilityDuty(dayOfWeek:number, patch:Partial<FacilityDutyDay>) {
    setDutyConfig(current=>current?{...current,facilityDays:current.facilityDays.map(d=>d.dayOfWeek===dayOfWeek?{...d,...patch}:d)}:current);
  }
  function updateGroupDuty(groupId:string,dayOfWeek:number,patch:Partial<GroupDutyDay>) {
    setDutyConfig(current=>current?{...current,groups:current.groups.map(g=>g.id!==groupId?g:{...g,dutyDays:[...g.dutyDays.filter(d=>d.dayOfWeek!==dayOfWeek),{groupId,dayOfWeek,ownOpenTime:patch.ownOpenTime??g.dutyDays.find(d=>d.dayOfWeek===dayOfWeek)?.ownOpenTime??g.openTime,ownCloseTime:patch.ownCloseTime??g.dutyDays.find(d=>d.dayOfWeek===dayOfWeek)?.ownCloseTime??g.closeTime}]})}:current);
  }
  async function saveDutyConfig() {
    if (!dutyConfig||!facilityId) return;
    setDutySaving(true); setMessage("");
    try {
      const groupDays=dutyConfig.groups.flatMap(g=>g.dutyDays.map(d=>({groupId:g.id,dayOfWeek:d.dayOfWeek,ownOpenTime:d.ownOpenTime,ownCloseTime:d.ownCloseTime})));
      const response=await fetch("/api/duty-config",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({facilityId,facilityDays:dutyConfig.facilityDays,groupDays})});
      const data=await response.json();
      if (!response.ok) throw new Error(data.message||"Nie udało się zapisać dyżurów.");
      setMessage(data.message); await loadDutyConfig(facilityId);
    } catch(e) { setMessage(e instanceof Error?e.message:"Błąd zapisu dyżurów."); }
    finally { setDutySaving(false); }
  }

  const contextFacilities = useMemo(()=>facilities.filter(x=>x.schoolYear.id===yearId),[facilities,yearId]);
  const contextTeachers = useMemo(()=>teachers.filter(x=>x.isActive && x.schoolYear.id===yearId && x.facility.id===facilityId),[teachers,yearId,facilityId]);
  const contextGroups = useMemo(()=>groups.filter(x=>x.isActive && x.schoolYear.id===yearId && x.facility?.id===facilityId),[groups,yearId,facilityId]);
  const contextAssignments = useMemo(()=>assignments.filter(x=>x.group.schoolYear.id===yearId && x.group.facility?.id===facilityId),[assignments,yearId,facilityId]);
  const byTeacher = useMemo(()=>{ const m=new Map<string,Assignment[]>(); contextAssignments.forEach(a=>m.set(a.teacher.id,[...(m.get(a.teacher.id)||[]),a])); return m; },[contextAssignments]);
  const byGroup = useMemo(()=>{ const m=new Map<string,Assignment[]>(); contextGroups.forEach(g=>m.set(g.id,[])); contextAssignments.forEach(a=>m.set(a.group.id,[...(m.get(a.group.id)||[]),a])); return m; },[contextAssignments,contextGroups]);

  const hourRows = useMemo(()=>contextTeachers.map(t=>{
    const items=byTeacher.get(t.id)||[]; const assigned=items.reduce((s,a)=>s+(hours[a.id]||0),0); const card=weeklyLimit(t); const limit=card || targets[t.id] || 0; const diff=limit ? assigned-limit : 0;
    const status: "unset" | "over" | "under" | "ok" = !limit?"unset":diff>0.01?"over":diff<-.01?"under":"ok";
    return {t,items,assigned,limit,diff,status};
  }).sort((a,b)=>{ const rank={over:0,under:1,unset:2,ok:3}; return rank[a.status]-rank[b.status]||a.t.lastName.localeCompare(b.t.lastName,"pl"); }),[contextTeachers,byTeacher,hours,targets]);

  const pensumRows = useMemo(()=>contextTeachers.map(t=>{
    const items=byTeacher.get(t.id)||[]; const planned=items.reduce((s,a)=>s+(pensum[a.id]||0),0); const limit=pensumLimit(t); const diff=limit?planned-limit:0;
    return {t,items,planned,limit,diff,status:!limit?"unset":diff>0.01?"over":diff<-.01?"under":"ok"};
  }),[contextTeachers,byTeacher,pensum]);

  const staffingRows = useMemo(()=>contextGroups.map(g=>{
    const items=byGroup.get(g.id)||[]; const required=requirements[g.id]||2; const primary=items.find(a=>a.isPrimary); const missing=Math.max(0,required-items.length);
    return {g,items,required,primary,missing,status:items.length===0?"empty":!primary?"primary":missing?"under":"ok"};
  }),[contextGroups,byGroup,requirements]);

  const conflicts = useMemo(()=>hourRows.filter(r=>r.items.length>1).length,[hourRows]);
  const readiness = useMemo(()=>{
    const blockers=staffingRows.filter(r=>r.status!=="ok").length;
    const noHours=contextAssignments.filter(a=>!(hours[a.id]>0)).length;
    return { blockers,noHours,ready:blockers===0 && noHours===0 };
  },[staffingRows,contextAssignments,hours]);


  const hasPendingScheduleChanges = useMemo(()=>JSON.stringify(schedule)!==JSON.stringify(savedSchedule),[schedule,savedSchedule]);

  const scheduleAnalysis = useMemo(()=>{
    const coverageIssues:{day:string;groupName:string;minutes:number;message:string}[]=[];
    const overlapIssues:{day:string;teacherId:string;teacherName:string;firstGroup:string;secondGroup:string;message:string}[]=[];
    let uncoveredMinutes=0;
    for (let di=0;di<DAYS.length;di++) {
      const day=DAYS[di], dayNo=di+1, fd=dutyConfig?.facilityDays.find(x=>x.dayOfWeek===dayNo);
      if (!fd) continue;
      const open=timeToMinutes(fd.openTime), close=timeToMinutes(fd.closeTime);
      const cfgGroups=dutyConfig?.groups||[];
      const gt=new Map<string,{open:number;close:number;children:number}>(cfgGroups.map(g=>{const d=g.dutyDays.find(x=>x.dayOfWeek===dayNo);return [g.id,{open:timeToMinutes(d?.ownOpenTime||g.openTime),close:timeToMinutes(d?.ownCloseTime||g.closeTime),children:g.childrenCount||0}]}));
      for (let slot=open;slot<close;slot+=30) {
        const mid=slot+15, demand=new Map<string,number>();
        for (const g of cfgGroups) { const t=gt.get(g.id)!; if(mid>=t.open&&mid<t.close)demand.set(g.id,Math.max(1,requirements[g.id]||settings.minimumCoverage)); }
        const morningChildren=cfgGroups.filter(g=>mid<(gt.get(g.id)?.open??open)||g.id===fd.morningDutyGroupId).reduce((sum,g)=>sum+(g.childrenCount||0),0);
        if(morningChildren>0&&fd.morningDutyGroupId)demand.set(fd.morningDutyGroupId,Math.max(demand.get(fd.morningDutyGroupId)||0,fd.minMorningStaff,Math.ceil(morningChildren/Math.max(1,fd.maxChildrenPerTeacher))));
        const afternoonChildren=cfgGroups.filter(g=>mid>=(gt.get(g.id)?.close??close)||g.id===fd.afternoonDutyGroupId).reduce((sum,g)=>sum+(g.childrenCount||0),0);
        if(afternoonChildren>0&&fd.afternoonDutyGroupId)demand.set(fd.afternoonDutyGroupId,Math.max(demand.get(fd.afternoonDutyGroupId)||0,fd.minAfternoonStaff,Math.ceil(afternoonChildren/Math.max(1,fd.maxChildrenPerTeacher))));
        for(const [groupId,required] of demand){ const coverage=schedule.filter(s=>s.day===day&&s.groupId===groupId&&timeToMinutes(s.start)<=mid&&timeToMinutes(s.end)>mid).length; if(coverage<required){const group=contextGroups.find(g=>g.id===groupId);uncoveredMinutes+=30;const existing=coverageIssues.find(x=>x.day===day&&x.groupName===(group?.name||groupId));if(existing)existing.minutes+=30;else coverageIssues.push({day,groupName:group?.name||groupId,minutes:30,message:""});}}
      }
      for (const teacher of contextTeachers) { const shifts=schedule.filter(s=>s.day===day&&s.teacherId===teacher.id).sort((a,b)=>a.start.localeCompare(b.start)); for(let i=0;i<shifts.length;i++)for(let j=i+1;j<shifts.length;j++)if(timeToMinutes(shifts[j].start)<timeToMinutes(shifts[i].end)&&timeToMinutes(shifts[i].start)<timeToMinutes(shifts[j].end))overlapIssues.push({day,teacherId:teacher.id,teacherName:`${teacher.firstName} ${teacher.lastName}`,firstGroup:shifts[i].groupName,secondGroup:shifts[j].groupName,message:`Jednoczesna praca w grupach ${shifts[i].groupName} i ${shifts[j].groupName}`}); }
    }
    coverageIssues.forEach(x=>x.message=`Brak wymaganej obsady przez ${(x.minutes/60).toFixed(1)} h`);
    const teacherTotals=contextTeachers.map(t=>{const total=schedule.filter(s=>s.teacherId===t.id).reduce((sum,s)=>sum+s.hours,0);const limit=weeklyLimit(t)||targets[t.id]||0;const allowedOverage=approvedAiExceptions.filter(x=>x.teacherId===t.id).reduce((max,x)=>Math.max(max,x.maxOverageHours),0);return {teacher:t,total,limit,allowedOverage,over:limit>0&&total>limit+allowedOverage+0.01};});
    const invalidShifts=schedule.filter(s=>timeToMinutes(s.end)<=timeToMinutes(s.start)||s.hours>settings.shiftHours+0.01).length;
    const overLimit=teacherTotals.filter(x=>x.over);
    return {coverageIssues,overlapIssues,uncoveredMinutes,invalidShifts,overLimit,teacherTotals,ok:schedule.length>0&&coverageIssues.length===0&&overlapIssues.length===0&&invalidShifts===0&&overLimit.length===0};
  },[schedule,settings,contextGroups,contextTeachers,targets,approvedAiExceptions,dutyConfig,requirements]);

  const daySummaries = useMemo(()=>DAYS.map(day=>{
    const shifts=schedule.filter(s=>s.day===day);
    const coverageIssues=scheduleAnalysis.coverageIssues.filter(x=>x.day===day);
    const covered=Math.max(0,contextGroups.length-coverageIssues.length);
    const overTeacherIds=new Set(scheduleAnalysis.overLimit.map(x=>x.teacher.id));
    const overCount=new Set(shifts.filter(s=>overTeacherIds.has(s.teacherId)).map(s=>s.teacherId)).size;
    return {day,shifts:shifts.length,covered,total:contextGroups.length,gaps:coverageIssues.length,overCount};
  }),[schedule,scheduleAnalysis,contextGroups]);

  const selectedDaySummary = daySummaries.find(x=>x.day===selectedDay) || {day:selectedDay,shifts:0,covered:0,total:contextGroups.length,gaps:0,overCount:0};
  const overTeacherIds = useMemo(()=>new Set(scheduleAnalysis.overLimit.map(x=>x.teacher.id)),[scheduleAnalysis.overLimit]);
  const conflictTeacherIds = useMemo(()=>new Set(hourRows.filter(r=>r.items.length>1).map(r=>r.t.id)),[hourRows]);
  const visibleGroups = useMemo(()=>contextGroups.filter(group=>{
    if (scheduleFilter==="all") return true;
    const hasCoverage=scheduleAnalysis.coverageIssues.some(x=>x.day===selectedDay&&x.groupName===group.name);
    const shifts=schedule.filter(s=>s.day===selectedDay&&s.groupId===group.id);
    const hasLimit=shifts.some(s=>overTeacherIds.has(s.teacherId));
    if (scheduleFilter==="coverage") return hasCoverage;
    if (scheduleFilter==="limits") return hasLimit;
    return hasCoverage||hasLimit||shifts.some(s=>conflictTeacherIds.has(s.teacherId));
  }),[contextGroups,scheduleFilter,scheduleAnalysis.coverageIssues,selectedDay,schedule,overTeacherIds,conflictTeacherIds]);

  function focusScheduleIssue(day:string,groupName?:string) {
    setSelectedDay(day);
    setScheduleFilter("all");
    requestAnimationFrame(()=>setTimeout(()=>{
      const group=contextGroups.find(g=>g.name===groupName);
      const id=group?`schedule-group-${group.id}`:"schedule-plan";
      document.getElementById(id)?.scrollIntoView({behavior:"smooth",block:"center"});
    },80));
  }

  function persistSchedule(next:GeneratedShift[]) {
    setSchedule(next);
    setSavedSchedule(next);
    localStorage.setItem(GENERATED_SCHEDULE_KEY,JSON.stringify(next));
  }
  function updateShift(index:number,field:"start"|"end",value:string) {
    const next=schedule.map((s,i)=>{
      if (i!==index) return s;
      const changed={...s,[field]:value};
      const minutes=Math.max(0,timeToMinutes(changed.end)-timeToMinutes(changed.start));
      return {...changed,hours:minutes/60};
    });
    setSchedule(next);
  }
  function deleteShift(index:number) { setSchedule(schedule.filter((_,i)=>i!==index)); }
  function applyScheduleChanges() {
    setSavedSchedule(schedule);
    setSavedAiExceptions(approvedAiExceptions);
    setAiUndoSchedule(null);
    setAiUndoExceptions(null);
    localStorage.setItem(GENERATED_SCHEDULE_KEY,JSON.stringify(schedule));
    localStorage.setItem(AI_EXCEPTIONS_KEY,JSON.stringify(approvedAiExceptions));
    const problems=scheduleAnalysis.coverageIssues.length+scheduleAnalysis.overlapIssues.length+scheduleAnalysis.invalidShifts+scheduleAnalysis.overLimit.length;
    setMessage(problems===0?"Zmiany w grafiku zostały wprowadzone.":`Zmiany w grafiku zostały wprowadzone. System nadal wykrywa ${problems} problemów wymagających sprawdzenia.`);
  }
  function discardScheduleChanges() {
    setSchedule(savedSchedule);
    setApprovedAiExceptions(savedAiExceptions);
    localStorage.setItem(AI_EXCEPTIONS_KEY,JSON.stringify(savedAiExceptions));
    saveAiProposal(null);
    setAiUndoSchedule(null);
    setAiUndoExceptions(null);
    setMessage("Niezapisane zmiany zostały odrzucone.");
  }
  function clearSchedule() {
    if (!window.confirm("Wyczyścić cały roboczy szkic grafiku?")) return;
    persistSchedule([]);
    setApprovedAiExceptions([]);
    setSavedAiExceptions([]);
    setAiUndoExceptions(null);
    localStorage.removeItem(AI_EXCEPTIONS_KEY);
    setMessage("Szkic grafiku został wyczyszczony.");
  }

  function persistMap(key:string, setter:(m:NumberMap)=>void, next:NumberMap) { setter(next); localStorage.setItem(key,JSON.stringify(next)); }
  function setPensumValue(id:string,v:string) { persistMap(PENSUM_KEY,setPensum,{...pensum,[id]:Math.max(0,Number(v)||0)}); }
  function saveSettings() { localStorage.setItem(GENERATOR_SETTINGS_KEY,JSON.stringify(settings)); setMessage("Ustawienia generatora zapisane."); }

  function saveAiMessages(next:AiChatMessage[]) {
    const limited=next.slice(-20);
    setAiMessages(limited);
    localStorage.setItem(AI_CHAT_KEY,JSON.stringify(limited));
  }

  function saveAiProposal(next:AiProposal | null) {
    setAiProposal(next);
    if (next) localStorage.setItem(AI_PROPOSAL_KEY,JSON.stringify(next));
    else localStorage.removeItem(AI_PROPOSAL_KEY);
  }

  function mergeApprovedAiExceptions(current:AiException[],incoming:AiException[]) {
    const merged=new Map<string,AiException>();
    for (const item of [...current,...incoming]) {
      if (item.type!=="weekly_limit") continue;
      const previous=merged.get(item.teacherId);
      if (!previous||item.maxOverageHours>previous.maxOverageHours) merged.set(item.teacherId,item);
    }
    return [...merged.values()];
  }

  function focusAiInput() {
    requestAnimationFrame(()=>document.getElementById("ai-schedule-input")?.focus());
  }

  function clearAiConversation() {
    if (aiMessages.length>0 && !window.confirm("Rozpocząć nową rozmowę z AI? Dotychczasowy kontekst rozmowy zostanie usunięty.")) return;
    saveAiMessages([]);
    saveAiProposal(null);
    setAiPrompt("");
    setAiError("");
    localStorage.removeItem(AI_CHAT_KEY);
    localStorage.removeItem(AI_PROPOSAL_KEY);
  }

  function normalizedPersonName(value:string) {
    return value.trim().toLocaleLowerCase("pl").replace(/\s+/g," ");
  }

  function facilityWindowForDay(day:string) {
    const dayNo=DAYS.indexOf(day)+1;
    const fd=dutyConfig?.facilityDays.find(x=>x.dayOfWeek===dayNo);
    return { open:fd?.openTime||settings.open, close:fd?.closeTime||settings.close };
  }

  function aiOperationLabel(operation:AiOperation) {
    const group=contextGroups.find(g=>g.id===operation.groupId)?.name || operation.groupId || "—";
    const teacher=contextTeachers.find(t=>t.id===operation.teacherId);
    const teacherName=teacher?`${teacher.firstName} ${teacher.lastName}`:operation.teacherId || "—";
    if (operation.type==="delete_shift") {
      const oldGroup=contextGroups.find(g=>g.id===operation.originalGroupId)?.name || operation.originalGroupId;
      const oldTeacher=contextTeachers.find(t=>t.id===operation.originalTeacherId);
      return `Usuń: ${oldTeacher?`${oldTeacher.firstName} ${oldTeacher.lastName}`:operation.originalTeacherId} · ${operation.originalDay} · ${oldGroup} · ${operation.originalStart}–${operation.originalEnd}`;
    }
    if (operation.type==="add_shift") return `Dodaj: ${teacherName} · ${operation.day} · ${group} · ${operation.start}–${operation.end}`;
    return `Zmień: ${teacherName} · ${operation.day} · ${group} · ${operation.start}–${operation.end}`;
  }

  function validateAndApplyAiProposal(proposal:AiProposal) {
    const next=[...schedule];
    const errors:string[]=[];
    const validTime=(value:string)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
    const findOriginal=(operation:AiOperation)=>next.findIndex(s=>
      s.day===operation.originalDay && s.groupId===operation.originalGroupId && s.teacherId===operation.originalTeacherId && s.start===operation.originalStart && s.end===operation.originalEnd
    );
    const validateTarget=(operation:AiOperation)=>{
      if (!DAYS.includes(operation.day)) return `Nieprawidłowy dzień: ${operation.day || "brak"}.`;
      if (!contextGroups.some(g=>g.id===operation.groupId)) return `Nie istnieje grupa wskazana przez AI (${operation.groupId || "brak ID"}).`;
      if (!contextTeachers.some(t=>t.id===operation.teacherId)) return `Nie istnieje nauczyciel wskazany przez AI (${operation.teacherId || "brak ID"}).`;
      if (!validTime(operation.start)||!validTime(operation.end)) return `Nieprawidłowa godzina w operacji: ${operation.start}–${operation.end}.`;
      const start=timeToMinutes(operation.start), end=timeToMinutes(operation.end);
      const facilityWindow=facilityWindowForDay(operation.day);
      if (start<timeToMinutes(facilityWindow.open)||end>timeToMinutes(facilityWindow.close)) return `Zmiana ${operation.start}–${operation.end} wykracza poza godziny placówki w ${operation.day}.`;
      if (end<=start) return `Koniec zmiany musi być późniejszy niż początek (${operation.start}–${operation.end}).`;
      if ((end-start)/60>settings.shiftHours+0.01) return `Zmiana ${operation.start}–${operation.end} przekracza maksymalną długość ${settings.shiftHours} h.`;
      return "";
    };

    for (const operation of proposal.operations) {
      if (operation.type==="delete_shift") {
        const index=findOriginal(operation);
        if (index<0) errors.push(`Nie znaleziono zmiany do usunięcia: ${operation.originalDay} ${operation.originalStart}–${operation.originalEnd}.`);
        else next.splice(index,1);
        continue;
      }
      const targetError=validateTarget(operation);
      if (targetError) { errors.push(targetError); continue; }
      const group=contextGroups.find(g=>g.id===operation.groupId)!;
      const teacher=contextTeachers.find(t=>t.id===operation.teacherId)!;
      const assignment=contextAssignments.find(a=>a.group.id===group.id&&a.teacher.id===teacher.id);
      const changed:GeneratedShift={
        day:operation.day,
        groupId:group.id,
        groupName:group.name,
        teacherId:teacher.id,
        teacherName:`${teacher.firstName} ${teacher.lastName}`,
        start:operation.start,
        end:operation.end,
        hours:(timeToMinutes(operation.end)-timeToMinutes(operation.start))/60,
        isPrimary:Boolean(assignment?.isPrimary),
      };
      if (operation.type==="add_shift") next.push(changed);
      else {
        const index=findOriginal(operation);
        if (index<0) errors.push(`Nie znaleziono zmiany do modyfikacji: ${operation.originalDay} ${operation.originalStart}–${operation.originalEnd}.`);
        else next[index]=changed;
      }
    }

    const seen=new Set<string>();
    for (const shift of next) {
      const duplicateKey=[shift.day,shift.groupId,normalizedPersonName(shift.teacherName),shift.start,shift.end].join("|");
      if (seen.has(duplicateKey)) errors.push(`Powielona zmiana: ${shift.teacherName}, ${shift.day}, ${shift.start}–${shift.end}.`);
      seen.add(duplicateKey);
    }

    for (const day of DAYS) {
      const dayShifts=next.filter(s=>s.day===day);
      for (let i=0;i<dayShifts.length;i++) for (let j=i+1;j<dayShifts.length;j++) {
        if (normalizedPersonName(dayShifts[i].teacherName)!==normalizedPersonName(dayShifts[j].teacherName)) continue;
        if (timeToMinutes(dayShifts[j].start)<timeToMinutes(dayShifts[i].end)&&timeToMinutes(dayShifts[i].start)<timeToMinutes(dayShifts[j].end)) {
          errors.push(`${dayShifts[i].teacherName} ma nakładające się zmiany w ${day}.`);
        }
      }
    }

    const limitsByPerson=new Map<string,number>();
    const teacherNameById=new Map<string,string>();
    for (const teacher of contextTeachers) {
      const fullName=`${teacher.firstName} ${teacher.lastName}`;
      const key=normalizedPersonName(fullName);
      teacherNameById.set(teacher.id,key);
      const limit=weeklyLimit(teacher)||targets[teacher.id]||0;
      if (limit>0) limitsByPerson.set(key,limitsByPerson.has(key)?Math.min(limitsByPerson.get(key)!,limit):limit);
    }
    const allowedOverageByPerson=new Map<string,number>();
    for (const exception of proposal.exceptions||[]) {
      if (exception.type!=="weekly_limit") { errors.push("AI zwróciło nieobsługiwany wyjątek."); continue; }
      const personKey=teacherNameById.get(exception.teacherId);
      if (!personKey) { errors.push(`Nie istnieje nauczyciel wskazany w wyjątku (${exception.teacherId||"brak ID"}).`); continue; }
      if (!Number.isFinite(exception.maxOverageHours)||exception.maxOverageHours<=0||exception.maxOverageHours>20) { errors.push("Nieprawidłowa wartość dopuszczonych nadgodzin w propozycji AI."); continue; }
      allowedOverageByPerson.set(personKey,Math.max(allowedOverageByPerson.get(personKey)||0,exception.maxOverageHours));
    }
    const totals=new Map<string,{name:string;hours:number}>();
    for (const shift of next) {
      const key=normalizedPersonName(shift.teacherName);
      const current=totals.get(key)||{name:shift.teacherName,hours:0};
      current.hours+=shift.hours;
      totals.set(key,current);
    }
    for (const [key,total] of totals) {
      const limit=limitsByPerson.get(key)||0;
      const allowedOverage=allowedOverageByPerson.get(key)||0;
      if (limit>0&&total.hours>limit+allowedOverage+0.01) errors.push(`${total.name}: ${total.hours.toFixed(1)} h przy limicie ${limit.toFixed(1)} h${allowedOverage>0?` i dopuszczonych nadgodzinach ${allowedOverage.toFixed(1)} h`:""}.`);
    }
    return {next,errors:[...new Set(errors)]};
  }

  async function askScheduleAi() {
    const command=aiPrompt.trim();
    if (!command||aiLoading) return;
    const priorMessages=aiMessages.slice(-12);
    const userMessage:AiChatMessage={role:"user",text:command,createdAt:new Date().toISOString()};
    const nextMessages=[...priorMessages,userMessage];
    saveAiMessages(nextMessages);
    setAiPrompt("");
    setAiLoading(true);
    setAiError("");
    try {
      const response=await fetch("/api/ai-schedule",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          command,
          history:priorMessages,
          pendingProposal:aiProposal,
          approvedExceptions:approvedAiExceptions,
          settings,
          schedule,
          teachers:contextTeachers.map(t=>({
            id:t.id,
            name:`${t.firstName} ${t.lastName}`,
            weeklyLimit:weeklyLimit(t)||targets[t.id]||0,
            groups:(byTeacher.get(t.id)||[]).map(a=>({groupId:a.group.id,groupName:a.group.name,isPrimary:a.isPrimary,role:a.role})),
          })),
          groups:contextGroups.map(g=>({id:g.id,name:g.name,required:requirements[g.id]||2})),
          assignments:contextAssignments.map(a=>({teacherId:a.teacher.id,groupId:a.group.id,isPrimary:a.isPrimary,role:a.role})),
          problems:{
            coverage:scheduleAnalysis.coverageIssues,
            overlaps:scheduleAnalysis.overlapIssues,
            overLimits:scheduleAnalysis.overLimit.map(x=>({teacherId:x.teacher.id,teacherName:`${x.teacher.firstName} ${x.teacher.lastName}`,total:x.total,limit:x.limit})),
            invalidShifts:scheduleAnalysis.invalidShifts,
          },
        }),
      });
      const data=await response.json().catch(()=>({}));
      if (!response.ok) throw new Error(typeof data.error==="string"?data.error:"Asystent AI nie odpowiedział poprawnie.");
      const rawProposal=data.proposal as AiProposal;
      if (!rawProposal||!Array.isArray(rawProposal.operations)) throw new Error("AI zwróciło niepełną propozycję.");
      const proposal:AiProposal={...rawProposal,exceptions:Array.isArray(rawProposal.exceptions)?rawProposal.exceptions:[]};
      saveAiProposal(proposal);
      saveAiMessages([...nextMessages,{role:"assistant",text:proposal.reply,createdAt:new Date().toISOString()}]);
    } catch(error) {
      const errorText=error instanceof Error?error.message:"Nie udało się połączyć z asystentem AI.";
      setAiError(errorText);
      saveAiMessages([...nextMessages,{role:"assistant",text:`Błąd: ${errorText}`,createdAt:new Date().toISOString()}]);
    } finally { setAiLoading(false); }
  }

  function applyAiProposal() {
    if (!aiProposal||!aiProposal.canApply) return;
    const result=validateAndApplyAiProposal(aiProposal);
    if (result.errors.length) {
      setAiError(`Nie zastosowano propozycji. ${result.errors.join(" ")}`);
      return;
    }
    setAiUndoSchedule(schedule);
    setAiUndoExceptions(approvedAiExceptions);
    setSchedule(result.next);
    const nextExceptions=mergeApprovedAiExceptions(approvedAiExceptions,aiProposal.exceptions||[]);
    setApprovedAiExceptions(nextExceptions);
    localStorage.setItem(AI_EXCEPTIONS_KEY,JSON.stringify(nextExceptions));
    saveAiProposal(null);
    setAiError("");
    setMessage("Propozycja AI została naniesiona na roboczy szkic. Sprawdź wynik i kliknij „Wprowadź zmiany”, aby go zatwierdzić.");
  }

  function undoAiProposal() {
    if (!aiUndoSchedule) return;
    setSchedule(aiUndoSchedule);
    if (aiUndoExceptions) {
      setApprovedAiExceptions(aiUndoExceptions);
      localStorage.setItem(AI_EXCEPTIONS_KEY,JSON.stringify(aiUndoExceptions));
    }
    setAiUndoSchedule(null);
    setAiUndoExceptions(null);
    setMessage("Ostatnia zmiana AI została cofnięta.");
  }

  function generateSchedule() {
    if (hasPendingScheduleChanges && !window.confirm("Masz niewprowadzone ręczne zmiany. Wygenerowanie nowego szkicu je zastąpi. Kontynuować?")) return;
    if (!dutyConfig) { setMessage("Najpierw skonfiguruj zakładkę Dyżury otwarcia i zamknięcia."); setTab("duty"); return; }
    const maxShiftMinutes=Math.max(60,Math.round(settings.shiftHours*60));
    const outputSlots:Array<GeneratedShift & {slotStart:number;slotEnd:number}>=[];
    const weeklyUsed=new Map<string,number>();
    const limits=new Map(contextTeachers.map(t=>[t.id,weeklyLimit(t)||targets[t.id]||settings.shiftHours*5]));
    const teacherAssignments=new Map<string,Assignment[]>(); contextAssignments.forEach(a=>teacherAssignments.set(a.teacher.id,[...(teacherAssignments.get(a.teacher.id)||[]),a]));
    const groupById=new Map(contextGroups.map(g=>[g.id,g]));
    const teacherDailyStart=new Map<string,number>();
    const teacherDailyEnd=new Map<string,number>();
    const previousSlotGroup=new Map<string,string>();

    for (let di=0;di<DAYS.length;di++) {
      const dayNo=di+1, day=DAYS[di];
      const fd=dutyConfig.facilityDays.find(x=>x.dayOfWeek===dayNo);
      if (!fd||!fd.morningDutyGroupId||!fd.afternoonDutyGroupId) continue;
      const open=timeToMinutes(fd.openTime),close=timeToMinutes(fd.closeTime);
      if (close<=open) continue;
      teacherDailyStart.clear(); teacherDailyEnd.clear(); previousSlotGroup.clear();
      const groupTimes=new Map<string,{open:number;close:number;children:number}>(dutyConfig.groups.map(g=>{const gd=g.dutyDays.find(x=>x.dayOfWeek===dayNo);return [g.id,{open:timeToMinutes(gd?.ownOpenTime||g.openTime),close:timeToMinutes(gd?.ownCloseTime||g.closeTime),children:g.childrenCount||0}]}));

      for (let slot=open;slot<close;slot+=30) {
        const slotEnd=Math.min(close,slot+30); const hours=(slotEnd-slot)/60;
        const demand=new Map<string,{count:number;kind:"GROUP"|"MORNING_DUTY"|"AFTERNOON_DUTY"}>();
        for (const g of dutyConfig.groups) {
          const gt=groupTimes.get(g.id)!;
          if (slot>=gt.open && slot<gt.close) demand.set(g.id,{count:Math.max(1,requirements[g.id]||settings.minimumCoverage),kind:"GROUP"});
        }
        const morningChildren=dutyConfig.groups.filter(g=>slot<(groupTimes.get(g.id)?.open??open)||g.id===fd.morningDutyGroupId).reduce((sum,g)=>sum+(g.childrenCount||0),0);
        if (morningChildren>0) {
          const required=Math.max(fd.minMorningStaff,Math.ceil(morningChildren/Math.max(1,fd.maxChildrenPerTeacher)));
          const current=demand.get(fd.morningDutyGroupId); demand.set(fd.morningDutyGroupId,{count:Math.max(current?.count||0,required),kind:"MORNING_DUTY"});
        }
        const afternoonChildren=dutyConfig.groups.filter(g=>slot>=(groupTimes.get(g.id)?.close??close)||g.id===fd.afternoonDutyGroupId).reduce((sum,g)=>sum+(g.childrenCount||0),0);
        if (afternoonChildren>0) {
          const required=Math.max(fd.minAfternoonStaff,Math.ceil(afternoonChildren/Math.max(1,fd.maxChildrenPerTeacher)));
          const current=demand.get(fd.afternoonDutyGroupId); demand.set(fd.afternoonDutyGroupId,{count:Math.max(current?.count||0,required),kind:"AFTERNOON_DUTY"});
        }
        const occupied=new Set<string>();
        const ordered=[...demand.entries()].sort((a,b)=>((a[1].kind!=="GROUP"?0:1)-(b[1].kind!=="GROUP"?0:1))||a[0].localeCompare(b[0]));
        for (const [groupId,need] of ordered) for (let seat=0;seat<need.count;seat++) {
          const candidates=contextTeachers.filter(t=>!occupied.has(t.id)).map(t=>{
            const limit=limits.get(t.id)||0, used=weeklyUsed.get(t.id)||0;
            const first=teacherDailyStart.get(t.id), last=teacherDailyEnd.get(t.id);
            const proposedStart=first===undefined?slot:Math.min(first,slot), proposedEnd=last===undefined?slotEnd:Math.max(last,slotEnd);
            const span=proposedEnd-proposedStart;
            const assigned=teacherAssignments.get(t.id)||[];
            const rel=assigned.find(a=>a.group.id===groupId);
            const prev=previousSlotGroup.get(t.id);
            const ownPrimary=assigned.find(a=>a.isPrimary)?.group.id;
            const ownTimes=ownPrimary?groupTimes.get(ownPrimary):undefined;
            let score=(prev===groupId?1400:prev?900:0)+(rel?.isPrimary?650:rel?500:0)-used*5;
            if (need.kind==="MORNING_DUTY" && ownTimes) score+=Math.max(0,ownTimes.open-slot)/3;
            if (need.kind==="AFTERNOON_DUTY" && ownTimes) score+=Math.max(0,slot-ownTimes.close)/3;
            return {t,score,allowed:used+hours<=limit+0.001 && span<=maxShiftMinutes};
          }).filter(x=>x.allowed).sort((a,b)=>b.score-a.score||a.t.lastName.localeCompare(b.t.lastName,"pl"));
          const chosen=candidates[0]; if(!chosen) continue;
          const group=groupById.get(groupId); if(!group) continue;
          const assignment=(teacherAssignments.get(chosen.t.id)||[]).find(a=>a.group.id===groupId);
          outputSlots.push({day,groupId,groupName:group.name,teacherId:chosen.t.id,teacherName:`${chosen.t.firstName} ${chosen.t.lastName}`,start:minutesToTime(slot),end:minutesToTime(slotEnd),hours, isPrimary:Boolean(assignment?.isPrimary), kind:need.kind, slotStart:slot,slotEnd});
          occupied.add(chosen.t.id); weeklyUsed.set(chosen.t.id,(weeklyUsed.get(chosen.t.id)||0)+hours); teacherDailyStart.set(chosen.t.id,teacherDailyStart.has(chosen.t.id)?Math.min(teacherDailyStart.get(chosen.t.id)!,slot):slot); teacherDailyEnd.set(chosen.t.id,slotEnd); previousSlotGroup.set(chosen.t.id,groupId);
        }
      }
    }
    const merged:GeneratedShift[]=[];
    for (const slot of outputSlots.sort((a,b)=>DAYS.indexOf(a.day)-DAYS.indexOf(b.day)||a.teacherId.localeCompare(b.teacherId)||a.slotStart-b.slotStart)) {
      const prev=merged[merged.length-1];
      if (prev&&prev.day===slot.day&&prev.teacherId===slot.teacherId&&prev.groupId===slot.groupId&&prev.kind===slot.kind&&prev.end===slot.start) { prev.end=slot.end; prev.hours+=slot.hours; }
      else merged.push({day:slot.day,groupId:slot.groupId,groupName:slot.groupName,teacherId:slot.teacherId,teacherName:slot.teacherName,start:slot.start,end:slot.end,hours:slot.hours,isPrimary:slot.isPrimary,kind:slot.kind});
    }
    persistSchedule(merged); setApprovedAiExceptions([]); setSavedAiExceptions([]); setAiUndoExceptions(null); localStorage.removeItem(AI_EXCEPTIONS_KEY);
    setMessage(`Wygenerowano ${merged.length} bloków pracy z uwzględnieniem dyżurów porannych, pracy w grupach docelowych i łączenia grup po południu.`); setTab("generator");
  }

  function exportHours() { csvDownload("kontrola-godzin.csv",[["Nauczyciel","Przypisane","Limit","Różnica","Status"],...hourRows.map(r=>[`${r.t.firstName} ${r.t.lastName}`,r.assigned,r.limit,r.diff,r.status])]); }
  function exportPensum() { csvDownload("kontrola-pensum.csv",[["Nauczyciel","Planowane pensum","Limit pensum","Różnica","Status"],...pensumRows.map(r=>[`${r.t.firstName} ${r.t.lastName}`,r.planned,r.limit,r.diff,r.status])]); }
  function exportStaffing() { csvDownload("braki-kadrowe.csv",[["Grupa","Obsada","Wymagana","Brakuje","Wychowawca","Status"],...staffingRows.map(r=>[r.g.name,r.items.length,r.required,r.missing,r.primary?`${r.primary.teacher.firstName} ${r.primary.teacher.lastName}`:"",r.status])]); }
  function exportSchedule() { csvDownload("szkic-grafiku.csv",[["Dzień","Grupa","Nauczyciel","Od","Do","Godziny","Rodzaj","Wychowawca"],...schedule.map(s=>[s.day,s.groupName,s.teacherName,s.start,s.end,s.hours.toFixed(2),s.kind==="MORNING_DUTY"?"Dyżur poranny":s.kind==="AFTERNOON_DUTY"?"Dyżur popołudniowy":"Grupa docelowa",s.isPrimary?"TAK":"NIE"])]); }

  if (loading) return <main className="planning-page"><div className="planning-loading"><RefreshCw className="spin"/> Pobieranie danych…</div></main>;

  return <main className="planning-page">
    <header className="planning-header">
      <div><div className="eyebrow">EduPlan</div><h1>Centrum planowania</h1><p>Godziny, pensum, braki kadrowe, generator grafiku i raporty w jednym uporządkowanym miejscu.</p></div>
      <Link href="/przypisania" className="back-link"><ArrowLeft size={18}/> Wróć do przypisań</Link>
    </header>

    <section className="planning-context">
      <label><span>Rok szkolny</span><select value={yearId} onChange={e=>{const y=e.target.value;setYearId(y);setFacilityId(facilities.find(f=>f.schoolYear.id===y)?.id||"");}}>{years.map(y=><option key={y.id} value={y.id}>{y.name}{y.isActive?" — aktywny":""}</option>)}</select></label>
      <label><span>Placówka</span><select value={facilityId} onChange={e=>setFacilityId(e.target.value)}>{contextFacilities.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
      <div className={`readiness ${readiness.ready?"ready":"warning"}`}><strong>{readiness.ready?"Dane gotowe do generatora":"Wymaga uzupełnienia"}</strong><span>{readiness.blockers} blokad obsady · {readiness.noHours} przypisań bez godzin</span></div>
    </section>

    {message && <div className="planning-message" onClick={()=>setMessage("")}>{message}</div>}

    <nav className="planning-tabs">
      {([
        ["hours","Czas pracy",Clock3],["pensum","Pensum",GraduationCap],["staffing","Braki kadrowe",Users],["duty","Dyżury",DoorOpen],["generator","Generator grafiku",CalendarDays],["reports","Raporty",BarChart3]
      ] as [Tab,string,typeof Clock3][]).map(([id,label,Icon])=><button key={id} className={tab===id?"active":""} onClick={()=>setTab(id)}><Icon size={18}/>{label}</button>)}
    </nav>

    {tab==="hours" && <section className="planning-panel">
      <div className="panel-title"><div><h2>Kontrola czasu pracy</h2><p>Porównanie planowanych godzin z tygodniowym limitem z kartoteki.</p></div><button onClick={exportHours}><Download size={17}/> CSV</button></div>
      <div className="summary-grid"><Stat label="Przekroczenia" value={hourRows.filter(r=>r.status==="over").length}/><Stat label="Niedobory" value={hourRows.filter(r=>r.status==="under").length}/><Stat label="Zgodne" value={hourRows.filter(r=>r.status==="ok").length}/><Stat label="Konflikty grup" value={conflicts}/></div>
      <div className="data-table"><div className="tr head"><span>Nauczyciel</span><span>Grupy</span><span>Przypisane</span><span>Limit</span><span>Różnica</span><span>Status</span></div>{hourRows.map(r=><div className="tr" key={r.t.id}><strong>{r.t.firstName} {r.t.lastName}</strong><span>{r.items.map(x=>x.group.name).join(", ")||"—"}</span><span>{r.assigned.toFixed(1)} h</span><span>{r.limit?r.limit.toFixed(1)+" h":"brak"}</span><span>{r.limit?(r.diff>0?"+":"")+r.diff.toFixed(1)+" h":"—"}</span><Status value={r.status}/></div>)}</div>
    </section>}

    {tab==="pensum" && <section className="planning-panel">
      <div className="panel-title"><div><h2>Kontrola pensum</h2><p>Oddzielne rozliczenie godzin dydaktycznych. Dane nie wpływają na zwykły czas pracy.</p></div><button onClick={exportPensum}><Download size={17}/> CSV</button></div>
      <div className="notice"><GraduationCap size={20}/><div><strong>Moduł przygotowany do konsultacji z dyrektorką</strong><span>Limity pensum pobierane są z kartoteki, a planowane pensum wpisujesz przy konkretnym przypisaniu do grupy.</span></div></div>
      {pensumRows.map(r=><article className="teacher-card" key={r.t.id}><div className="teacher-card-head"><div><h3>{r.t.firstName} {r.t.lastName}</h3><span>Limit pensum: {r.limit?r.limit+" h":"brak w kartotece"}</span></div><Status value={r.status}/></div><div className="pensum-assignments">{r.items.length===0?<em>Brak przypisań do grup.</em>:r.items.map(a=><label key={a.id}><span>{a.group.name}{a.isPrimary?" · wychowawca":""}</span><input type="number" min="0" step="0.5" value={pensum[a.id]??""} onChange={e=>setPensumValue(a.id,e.target.value)} placeholder="0"/><b>h/tydz.</b></label>)}</div><div className="teacher-total">Planowane: <strong>{r.planned.toFixed(1)} h</strong> · Różnica: <strong>{r.limit?(r.diff>0?"+":"")+r.diff.toFixed(1)+" h":"—"}</strong></div></article>)}
    </section>}

    {tab==="staffing" && <section className="planning-panel">
      <div className="panel-title"><div><h2>Braki kadrowe</h2><p>Lista grup wymagających uzupełnienia przed generowaniem grafiku.</p></div><button onClick={exportStaffing}><Download size={17}/> CSV</button></div>
      <div className="data-table staffing"><div className="tr head"><span>Grupa</span><span>Obsada</span><span>Wymagana</span><span>Brakuje</span><span>Wychowawca</span><span>Status</span></div>{staffingRows.map(r=><div className="tr" key={r.g.id}><strong>{r.g.name}</strong><span>{r.items.length}</span><span>{r.required}</span><span>{r.missing}</span><span>{r.primary?`${r.primary.teacher.firstName} ${r.primary.teacher.lastName}`:"—"}</span><Status value={r.status}/></div>)}</div>
    </section>}

    {tab==="duty" && <section className="planning-panel duty-panel">
      <div className="panel-title"><div><h2>Dyżury otwarcia i zamknięcia</h2><p>Ustal, kiedy działa placówka, kiedy otwierają się własne sale grup i gdzie łączone są dzieci rano oraz po południu.</p></div><button className="primary" disabled={!dutyConfig||dutySaving} onClick={()=>void saveDutyConfig()}><Save size={17}/>{dutySaving?"Zapisuję…":"Zapisz dyżury"}</button></div>
      {dutyLoading?<div className="empty-state compact"><p>Ładowanie ustawień…</p></div>:!dutyConfig?<div className="empty-state compact"><p>Wybierz placówkę.</p></div>:<>
        <div className="duty-day-tabs">{DAYS.map((day,index)=><button key={day} className={dutyDay===index+1?"active":""} onClick={()=>setDutyDay(index+1)}><strong>{DAY_SHORT[index]}</strong><span>{day}</span></button>)}</div>
        {(()=>{const fd=dutyConfig.facilityDays.find(d=>d.dayOfWeek===dutyDay);if(!fd)return <div className="empty-state compact"><p>Brak konfiguracji dnia.</p></div>;return <>
          <div className="duty-facility-grid">
            <label><span>Otwarcie placówki</span><input type="time" value={fd.openTime} onChange={e=>updateFacilityDuty(dutyDay,{openTime:e.target.value})}/></label>
            <label><span>Zamknięcie placówki</span><input type="time" value={fd.closeTime} onChange={e=>updateFacilityDuty(dutyDay,{closeTime:e.target.value})}/></label>
            <label><span>Grupa dyżurna rano</span><select value={fd.morningDutyGroupId||""} onChange={e=>updateFacilityDuty(dutyDay,{morningDutyGroupId:e.target.value||null})}><option value="">Wybierz grupę</option>{dutyConfig.groups.map(g=><option key={g.id} value={g.id}>{g.groupNumber?`${g.groupNumber}. `:""}{g.name}</option>)}</select></label>
            <label><span>Grupa dyżurna po południu</span><select value={fd.afternoonDutyGroupId||""} onChange={e=>updateFacilityDuty(dutyDay,{afternoonDutyGroupId:e.target.value||null})}><option value="">Wybierz grupę</option>{dutyConfig.groups.map(g=><option key={g.id} value={g.id}>{g.groupNumber?`${g.groupNumber}. `:""}{g.name}</option>)}</select></label>
            <label><span>Min. obsada rano</span><input type="number" min="1" max="10" value={fd.minMorningStaff} onChange={e=>updateFacilityDuty(dutyDay,{minMorningStaff:Math.max(1,Number(e.target.value)||1)})}/></label>
            <label><span>Min. obsada po południu</span><input type="number" min="1" max="10" value={fd.minAfternoonStaff} onChange={e=>updateFacilityDuty(dutyDay,{minAfternoonStaff:Math.max(1,Number(e.target.value)||1)})}/></label>
            <label><span>Maks. dzieci / nauczyciel</span><input type="number" min="1" max="40" value={fd.maxChildrenPerTeacher} onChange={e=>updateFacilityDuty(dutyDay,{maxChildrenPerTeacher:Math.max(1,Number(e.target.value)||25)})}/></label>
          </div>
          <div className="duty-note"><strong>Zasada generatora:</strong> przed otwarciem własnej sali dzieci są liczone w grupie dyżurnej porannej. Po zamknięciu własnej sali są liczone w grupie dyżurnej popołudniowej. Nauczyciel może przejść z dyżuru do swojej grupy bez tworzenia konfliktu, jeżeli godziny się nie nakładają.</div>
          <div className="duty-group-table"><div className="duty-group-row duty-head"><span>Grupa</span><span>Dzieci</span><span>Własna sala od</span><span>Własna sala do</span><span>Przed / po</span></div>{dutyConfig.groups.map(g=>{const gd=g.dutyDays.find(d=>d.dayOfWeek===dutyDay)||{dayOfWeek:dutyDay,ownOpenTime:g.openTime,ownCloseTime:g.closeTime};const morning=fd.morningDutyGroupId?dutyConfig.groups.find(x=>x.id===fd.morningDutyGroupId)?.name:"—";const afternoon=fd.afternoonDutyGroupId?dutyConfig.groups.find(x=>x.id===fd.afternoonDutyGroupId)?.name:"—";return <div className="duty-group-row" key={g.id}><strong>{g.groupNumber?`${g.groupNumber}. `:""}{g.name}</strong><span>{g.childrenCount}</span><input type="time" value={gd.ownOpenTime} onChange={e=>updateGroupDuty(g.id,dutyDay,{ownOpenTime:e.target.value})}/><input type="time" value={gd.ownCloseTime} onChange={e=>updateGroupDuty(g.id,dutyDay,{ownCloseTime:e.target.value})}/><small>{gd.ownOpenTime>fd.openTime?`rano: ${morning}`:"od otwarcia"}<br/>{gd.ownCloseTime<fd.closeTime?`po: ${afternoon}`:"do zamknięcia"}</small></div>})}</div>
        </>})()}
      </>}
    </section>}

    {tab==="generator" && <section className="planning-panel" id="schedule-plan">
      <div className="panel-title"><div><h2>Generator grafiku — plan tygodnia</h2><p>Kontroluj dzień po dniu obsadę grup, luki godzinowe i obciążenie nauczycieli.</p></div><div className="button-row"><button onClick={saveSettings}><Save size={17}/> Zapisz ustawienia</button><button className="primary" onClick={generateSchedule}><CalendarDays size={17}/> Generuj szkic</button></div></div>
      <div className="generator-settings"><label><span>Maks. zmiana</span><input type="number" min="1" max="12" step="0.5" value={settings.shiftHours} onChange={e=>setSettings({...settings,shiftHours:Number(e.target.value)})}/></label><label><span>Min. obsada własnej grupy</span><input type="number" min="1" max="10" value={settings.minimumCoverage} onChange={e=>setSettings({...settings,minimumCoverage:Number(e.target.value)})}/></label><div className="generator-duty-source"><strong>Godziny placówki i grup</strong><span>Pobierane z zakładki „Dyżury”. Generator nie zakłada już, że wszystkie grupy zaczynają o 6:30.</span></div></div>
      {readiness.blockers>0 && <div className="notice danger"><AlertTriangle size={20}/><div><strong>Generator może utworzyć niepełny szkic</strong><span>Najpierw uzupełnij {readiness.blockers} grup z brakami obsady lub wychowawcy.</span></div></div>}
      {schedule.length>0 ? <>
        <div className={`generator-validation ${scheduleAnalysis.ok?"ok":"warning"}`}>
          <div><strong>{scheduleAnalysis.ok?"Szkic przechodzi kontrolę":"Szkic wymaga korekty"}</strong><span>Kliknij problem, aby przejść bezpośrednio do dnia i grupy.</span></div>
          <div className="validation-stats"><b>{scheduleAnalysis.coverageIssues.length} braków pokrycia</b><b>{scheduleAnalysis.overlapIssues.length} konfliktów godzin</b><b>{scheduleAnalysis.invalidShifts} błędnych zmian</b><b>{scheduleAnalysis.overLimit.length} przekroczeń limitu</b></div>
        </div>
        {(scheduleAnalysis.coverageIssues.length>0||scheduleAnalysis.overlapIssues.length>0||scheduleAnalysis.overLimit.length>0||scheduleAnalysis.invalidShifts>0) && <div className="issue-list compact-issues">
          {scheduleAnalysis.coverageIssues.slice(0,10).map((x,i)=><button type="button" key={`coverage-${i}`} onClick={()=>focusScheduleIssue(x.day,x.groupName)}><AlertTriangle size={16}/><span><strong>{x.day} · {x.groupName}</strong>{x.message}</span></button>)}
          {scheduleAnalysis.overlapIssues.map((x,i)=><button type="button" key={`overlap-${i}`} onClick={()=>{setSelectedDay(x.day);setScheduleFilter("problems");}}><AlertTriangle size={16}/><span><strong>{x.day} · {x.teacherName}</strong>{x.message}</span></button>)}
          {scheduleAnalysis.overLimit.map(x=><button type="button" key={`limit-${x.teacher.id}`} onClick={()=>{setScheduleFilter("limits");setSelectedDay(DAYS.find(day=>schedule.some(s=>s.day===day&&s.teacherId===x.teacher.id))||DAYS[0]);}}><AlertTriangle size={16}/><span><strong>{x.teacher.firstName} {x.teacher.lastName}</strong>{x.total.toFixed(1)} h przy limicie {x.limit.toFixed(1)} h</span></button>)}
        </div>}


        <section className="ai-schedule-assistant">
          <header className="ai-assistant-header">
            <div className="ai-assistant-title"><span className="ai-bot-icon"><Bot size={22}/></span><div><h3>Asystent AI grafiku</h3><p>Rozmawiaj z AI krok po kroku. Każda kolejna wiadomość odnosi się do całej rozmowy i aktualnej propozycji.</p></div></div>
            <div className="ai-header-actions"><span className="ai-review-badge"><Sparkles size={14}/> Dialog z kontekstem</span><button type="button" onClick={clearAiConversation}>Nowa rozmowa</button></div>
          </header>
          <div className="ai-chat-log">
            {aiMessages.length===0?<div className="ai-chat-empty"><Bot size={22}/><span>Przykład: „Przesuń Ewelinę w poniedziałek na 7:30–15:30”. Potem możesz napisać: „Dopuszczam Katarzynie 0,5 h nadgodzin — popraw propozycję”.</span></div>:aiMessages.map((entry,index)=><div key={`${entry.createdAt}-${index}`} className={`ai-chat-message ${entry.role}`}><strong>{entry.role==="user"?"Ty":"AI"}</strong><span>{entry.text}</span></div>)}
            {aiLoading&&<div className="ai-chat-message assistant loading"><RefreshCw className="spin" size={16}/><span>Analizuję Twoją odpowiedź w kontekście całej rozmowy…</span></div>}
          </div>
          {aiProposal&&<article className={`ai-proposal ${aiProposal.canApply?"applicable":"blocked"}`}>
            <header><div><span>Aktualna propozycja AI</span><h4>{aiProposal.summary}</h4><p>{aiProposal.reply}</p></div><b>{aiProposal.operations.length} operacji</b></header>
            {aiProposal.operations.length>0&&<ol>{aiProposal.operations.map((operation,index)=><li key={`${operation.type}-${index}`}><strong>{aiOperationLabel(operation)}</strong><span>{operation.reason}</span></li>)}</ol>}
            {aiProposal.exceptions.length>0&&<div className="ai-proposal-exceptions">{aiProposal.exceptions.map((exception,index)=>{const teacher=contextTeachers.find(t=>t.id===exception.teacherId);return <span key={`${exception.teacherId}-${index}`}><AlertTriangle size={14}/><b>Wyjątek:</b> {teacher?`${teacher.firstName} ${teacher.lastName}`:exception.teacherId} może przekroczyć limit maksymalnie o {exception.maxOverageHours.toFixed(1)} h. {exception.reason}</span>})}</div>}
            {aiProposal.warnings.length>0&&<div className="ai-proposal-warnings">{aiProposal.warnings.map((warning,index)=><span key={index}><AlertTriangle size={14}/>{warning}</span>)}</div>}
            <footer><button type="button" onClick={()=>saveAiProposal(null)}><X size={16}/> Odrzuć propozycję</button><button type="button" onClick={focusAiInput}><Send size={16}/> Odnieś się do odpowiedzi</button><button type="button" className="primary" disabled={!aiProposal.canApply||aiProposal.operations.length===0} onClick={applyAiProposal}><Sparkles size={16}/> Zastosuj propozycję AI</button></footer>
          </article>}
          <div className="ai-quick-prompts">
            {aiProposal?["Dopuszczam wskazane nadgodziny. Przygotuj poprawioną propozycję.","Znajdź inną osobę bez przekroczenia limitu.","Zaproponuj najmniejszą możliwą zmianę."].map(example=><button type="button" key={example} onClick={()=>{setAiPrompt(example);focusAiInput();}}>{example}</button>):["Usuń przekroczenia limitów bez pogarszania pokrycia.","Obsadź braki, jeżeli jest dostępna wolna osoba.","Rozłóż otwarcia i zamknięcia bardziej równomiernie."].map(example=><button type="button" key={example} onClick={()=>{setAiPrompt(example);focusAiInput();}}>{example}</button>)}
          </div>
          <div className="ai-command-row">
            <textarea id="ai-schedule-input" value={aiPrompt} maxLength={2000} rows={3} placeholder={aiProposal?"Odpowiedz AI, np. „Zgadzam się na 0,5 h nadgodzin Katarzyny. Przygotuj tę zmianę ponownie.”":"Np. Przesuń Elizę w środę na 7:30–15:30, a potem usuń przekroczenia limitów."} onChange={(e: ChangeEvent<HTMLTextAreaElement>)=>setAiPrompt(e.target.value)} onKeyDown={(e: KeyboardEvent<HTMLTextAreaElement>)=>{if ((e.ctrlKey||e.metaKey)&&e.key==="Enter") {e.preventDefault();void askScheduleAi();}}}/>
            <button className="primary" disabled={!aiPrompt.trim()||aiLoading} onClick={()=>void askScheduleAi()}><Send size={17}/>{aiLoading?"Analizuję…":aiProposal?"Odpowiedz AI":"Wyślij do AI"}</button>
          </div>
          <div className="ai-command-hint">AI pamięta poprzednie wiadomości, aktualną propozycję i bieżący szkic. Ctrl+Enter wysyła odpowiedź.</div>
          {aiError&&<div className="ai-error"><AlertTriangle size={17}/><span>{aiError}</span><button type="button" title="Zamknij" onClick={()=>setAiError("")}><X size={15}/></button></div>}
          {aiUndoSchedule&&<div className="ai-undo"><span>Ostatnia propozycja AI została naniesiona na roboczy szkic.</span><button type="button" onClick={undoAiProposal}><Undo2 size={16}/> Cofnij zmianę AI</button></div>}
          {approvedAiExceptions.length>0&&<div className="ai-approved-exceptions"><strong>Aktywne, zatwierdzone wyjątki:</strong>{approvedAiExceptions.map((exception,index)=>{const teacher=contextTeachers.find(t=>t.id===exception.teacherId);return <span key={`${exception.teacherId}-${index}`}>{teacher?`${teacher.firstName} ${teacher.lastName}`:exception.teacherId}: do {exception.maxOverageHours.toFixed(1)} h ponad limit</span>})}</div>}
        </section>

        <div className="schedule-toolbar">
          <div className="day-tabs">{daySummaries.map(d=><button key={d.day} className={selectedDay===d.day?"active":""} onClick={()=>setSelectedDay(d.day)}><strong>{d.day.slice(0,3)}</strong><span>{d.covered}/{d.total} grup</span>{d.gaps>0&&<em>{d.gaps} luk</em>}</button>)}</div>
          <div className="view-switch"><button className={scheduleView==="timeline"?"active":""} onClick={()=>setScheduleView("timeline")}><Gauge size={16}/> Oś czasu</button><button className={scheduleView==="list"?"active":""} onClick={()=>setScheduleView("list")}><Users size={16}/> Lista</button></div>
        </div>

        <div className="daily-summary"><div><span>Wybrany dzień</span><strong>{selectedDay}</strong></div><div><span>Grupy pokryte</span><strong>{selectedDaySummary.covered}/{selectedDaySummary.total}</strong></div><div className={selectedDaySummary.gaps?"bad":"good"}><span>Luki w obsadzie</span><strong>{selectedDaySummary.gaps}</strong></div><div className={selectedDaySummary.overCount?"warn":"good"}><span>Przekroczenia</span><strong>{selectedDaySummary.overCount}</strong></div><div><span>Zmiany</span><strong>{selectedDaySummary.shifts}</strong></div></div>

        <div className="schedule-filterbar"><span>Pokaż:</span>{([['all','Wszystkie grupy'],['problems','Tylko z problemami'],['coverage','Braki pokrycia'],['limits','Przekroczenia']] as [ScheduleFilter,string][]).map(([id,label])=><button key={id} className={scheduleFilter===id?"active":""} onClick={()=>setScheduleFilter(id)}>{label}</button>)}</div>

        <div className="schedule-actions"><div className="schedule-save-state"><strong>{schedule.length} zmian w szkicu</strong><span className={hasPendingScheduleChanges?"pending-change-badge":"saved-change-badge"}>{hasPendingScheduleChanges?"Niezapisane zmiany":"Zmiany zapisane"}</span></div><div className="button-row">{hasPendingScheduleChanges&&<button onClick={discardScheduleChanges}><RefreshCw size={17}/> Odrzuć zmiany</button>}<button className="primary" disabled={!hasPendingScheduleChanges} onClick={applyScheduleChanges}><Save size={17}/> Wprowadź zmiany</button><button onClick={clearSchedule}><Trash2 size={17}/> Wyczyść</button><button onClick={exportSchedule}><FileSpreadsheet size={17}/> Eksportuj CSV</button></div></div>

        {scheduleView==="timeline" ? <div className="timeline-board">
          <div className="timeline-axis"><span className="axis-label">Grupa</span><div>{(()=>{const w=facilityWindowForDay(selectedDay),open=timeToMinutes(w.open),close=timeToMinutes(w.close);return Array.from({length:Math.max(2,Math.floor((close-open)/60)+1)},(_,i)=>{const minute=open+i*60;return minute<=close?<span key={minute} style={{left:`${((minute-open)/(close-open))*100}%`}}>{minutesToTime(minute)}</span>:null;});})()}</div></div>
          {visibleGroups.map(group=>{const shifts=schedule.map((s,index)=>({s,index})).filter(x=>x.s.day===selectedDay&&x.s.groupId===group.id);const issue=scheduleAnalysis.coverageIssues.find(x=>x.day===selectedDay&&x.groupName===group.name);return <section className={`timeline-group ${issue?"has-gap":""}`} id={`schedule-group-${group.id}`} key={group.id}><div className="timeline-group-head"><strong>{group.name}</strong><span>{shifts.length} zmian</span>{issue&&<em>{issue.message}</em>}</div><div className="timeline-lanes">{shifts.length?shifts.map(({s,index},lane)=>{const w=facilityWindowForDay(selectedDay),open=timeToMinutes(w.open),close=timeToMinutes(w.close),start=Math.max(open,timeToMinutes(s.start)),end=Math.min(close,timeToMinutes(s.end));const left=((start-open)/(close-open))*100,width=Math.max(2,((end-start)/(close-open))*100);const over=overTeacherIds.has(s.teacherId);return <div className="timeline-lane" key={`${s.teacherId}-${index}`}><div className={`timeline-shift ${over?"over-limit":""} ${s.isPrimary?"primary-teacher":""}`} style={{left:`${left}%`,width:`${width}%`}}><div><strong>{s.teacherName}</strong><span>{s.start}–{s.end} · {s.hours.toFixed(1)} h{s.kind==="MORNING_DUTY"?" · dyżur poranny":s.kind==="AFTERNOON_DUTY"?" · dyżur popołudniowy":""}{s.isPrimary?" · wychowawca":""}</span></div><button title="Usuń zmianę" onClick={()=>deleteShift(index)}><Trash2 size={13}/></button></div></div>}):<div className="timeline-empty">Brak zaplanowanych zmian</div>}</div></section>})}
          {visibleGroups.length===0&&<div className="empty-state compact"><h3>Brak grup dla wybranego filtra</h3><p>Zmień filtr lub wybierz inny dzień.</p></div>}
        </div> : <div className="group-list-board">
          {visibleGroups.map(group=>{const shifts=schedule.map((s,index)=>({s,index})).filter(x=>x.s.day===selectedDay&&x.s.groupId===group.id).sort((a,b)=>a.s.start.localeCompare(b.s.start));const issue=scheduleAnalysis.coverageIssues.find(x=>x.day===selectedDay&&x.groupName===group.name);return <section className={`group-day-card ${issue?"has-gap":""}`} id={`schedule-group-${group.id}`} key={group.id}><header><div><h3>{group.name}</h3><span>{shifts.length} zmian · {issue?issue.message:"pokrycie bez wykrytej luki"}</span></div>{issue&&<b>Wymaga korekty</b>}</header><div className="compact-shifts">{shifts.length?shifts.map(({s,index})=><div className={`compact-shift ${overTeacherIds.has(s.teacherId)?"over-limit":""}`} key={`${s.teacherId}-${index}`}><div className="compact-person"><strong>{s.teacherName}</strong><small>{s.kind==="MORNING_DUTY"?"Dyżur poranny":s.kind==="AFTERNOON_DUTY"?"Dyżur popołudniowy":s.isPrimary?"Wychowawca":"Nauczyciel"}{conflictTeacherIds.has(s.teacherId)?" · konflikt grup":""}</small></div><div className="compact-time"><input type="time" value={s.start} onChange={e=>updateShift(index,"start",e.target.value)}/><span>–</span><input type="time" value={s.end} onChange={e=>updateShift(index,"end",e.target.value)}/><b>{s.hours.toFixed(1)} h</b></div><button className="icon-danger" title="Usuń zmianę" onClick={()=>deleteShift(index)}><Trash2 size={15}/></button></div>):<div className="timeline-empty">Brak zaplanowanych zmian</div>}</div></section>})}
          {visibleGroups.length===0&&<div className="empty-state compact"><h3>Brak grup dla wybranego filtra</h3><p>Zmień filtr lub wybierz inny dzień.</p></div>}
        </div>}
      </>:<div className="empty-state"><CalendarDays size={42}/><h3>Brak wygenerowanego szkicu</h3><p>Skonfiguruj zakładkę „Dyżury”, a następnie kliknij „Generuj szkic”.</p></div>}
    </section>}

    {tab==="reports" && <section className="planning-panel">
      <div className="panel-title"><div><h2>Raporty i eksporty</h2><p>Gotowe zestawienia dla dyrekcji i do dalszej pracy w Excelu.</p></div><button onClick={()=>window.print()}><Printer size={17}/> Drukuj widok</button></div>
      <div className="report-grid">
        <Report icon={Clock3} title="Czas pracy" text={`${hourRows.filter(r=>r.status==="over").length} przekroczeń, ${hourRows.filter(r=>r.status==="under").length} niedoborów`} action={exportHours}/>
        <Report icon={GraduationCap} title="Pensum" text={`${pensumRows.filter(r=>r.status==="over").length} przekroczeń, ${pensumRows.filter(r=>r.status==="under").length} niedoborów`} action={exportPensum}/>
        <Report icon={Users} title="Braki kadrowe" text={`${staffingRows.filter(r=>r.status!=="ok").length} grup wymaga uwagi`} action={exportStaffing}/>
        <Report icon={CalendarDays} title="Szkic grafiku" text={`${schedule.length} wygenerowanych zmian`} action={exportSchedule}/>
      </div>
      <div className="executive-summary"><h3>Podsumowanie placówki</h3><div className="summary-grid"><Stat label="Nauczyciele" value={contextTeachers.length}/><Stat label="Grupy" value={contextGroups.length}/><Stat label="Blokady obsady" value={readiness.blockers}/><Stat label="Bez godzin" value={readiness.noHours}/></div><p>{readiness.ready?"Placówka ma komplet podstawowych danych do przygotowania grafiku.":"Przed zatwierdzeniem grafiku należy usunąć wskazane braki i uzupełnić godziny."}</p></div>
    </section>}
  </main>;
}

function Stat({label,value}:{label:string;value:number|string}) { return <div className="stat"><span>{label}</span><strong>{value}</strong></div>; }
function Status({value}:{value:string}) { const label=value==="over"?"Przekroczenie":value==="under"?"Niedobór":value==="ok"?"OK":value==="unset"?"Brak limitu":value==="empty"?"Brak obsady":value==="primary"?"Brak wychowawcy":"Niepełna obsada"; return <span className={`status ${value}`}>{value==="ok"?<CheckCircle2 size={15}/>:<AlertTriangle size={15}/>} {label}</span>; }
function Report({icon:Icon,title,text,action}:{icon:typeof Clock3;title:string;text:string;action:()=>void}) { return <article className="report-card"><Icon size={24}/><div><h3>{title}</h3><p>{text}</p></div><button onClick={action}><Download size={16}/> Pobierz CSV</button></article>; }
