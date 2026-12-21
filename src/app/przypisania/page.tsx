"use client";

import Link from "next/link";
import { type FormEvent, type KeyboardEvent, type MouseEvent, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  Crown,
  Edit3,
  GraduationCap,
  Plus,
  Search,
  ListChecks,
  Trash2,
  UserRoundPlus,
  Users,
  X,
  Clock3,
  Gauge,
  Download,
  Save,
} from "lucide-react";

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
  employment?: {
    weeklyHours?: number | string | null;
    pensumHours?: number | string | null;
  } | null;
};
type Group = {
  id: string;
  name: string;
  groupNumber?: number | null;
  isActive: boolean;
  schoolYear: SchoolYear;
  facility: { id: string; name: string; shortName: string | null } | null;
};
type Assignment = {
  id: string;
  role: string;
  isPrimary: boolean;
  teacher: { id: string; firstName: string; lastName: string; isActive: boolean };
  group: Group;
};
type GroupStatus = "staffed" | "understaffed" | "missing-primary" | "empty";
type AttentionFilter = "all" | "issues" | "staffed" | "understaffed" | "missing-primary" | "empty" | "conflicts";
type WorkloadStatus = "over" | "under" | "unset" | "ok";
type StaffingBlocker = { group: Group; label: string; severity: "danger" | "warning" };

const emptyForm = { teacherId: "", role: "TEACHER", isPrimary: false, plannedHours: "" };

type NumberMap = Record<string, number>;
const HOURS_STORAGE_KEY = "eduplan.assignmentHours.v1";
const TARGETS_STORAGE_KEY = "eduplan.teacherTargets.v1";
const GROUP_REQUIREMENTS_STORAGE_KEY = "eduplan.groupStaffingRequirements.v1";
const DEFAULT_GROUP_REQUIREMENT = 2;

function roleLabel(role: string) {
  if (role === "ASSISTANT") return "Nauczyciel wspomagający";
  if (role === "SUBSTITUTE") return "Nauczyciel zmieniający";
  if (role === "ENGLISH_TEACHER") return "Nauczyciel języka angielskiego";
  return "Nauczyciel";
}

function getGroupStatus(items: Assignment[], requiredCount = DEFAULT_GROUP_REQUIREMENT): GroupStatus {
  if (items.length === 0) return "empty";
  if (!items.some((item) => item.isPrimary)) return "missing-primary";
  if (items.length < requiredCount) return "understaffed";
  return "staffed";
}

function statusLabel(status: GroupStatus) {
  if (status === "staffed") return "Obsadzona";
  if (status === "understaffed") return "Niepełna obsada";
  if (status === "missing-primary") return "Brak wychowawcy";
  return "Brak obsady";
}


function asPositiveNumber(value: number | string | null | undefined) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function getTeacherWeeklyHours(teacher: Teacher) {
  return [
    teacher.weeklyHours,
    teacher.weekHours,
    teacher.weeklyWorkHours,
    teacher.workHoursPerWeek,
    teacher.employmentHoursPerWeek,
    teacher.weeklyLimit,
    teacher.employment?.weeklyHours,
  ].map(asPositiveNumber).find((value) => value > 0) ?? 0;
}

function getTeacherPensumHours(teacher: Teacher) {
  return [
    teacher.pensumHours,
    teacher.pensum,
    teacher.teachingHoursPerWeek,
    teacher.employment?.pensumHours,
  ].map(asPositiveNumber).find((value) => value > 0) ?? 0;
}

async function readJson(response: Response) {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return { message: "Serwer zwrócił nieprawidłową odpowiedź." };
  }
  return response.json();
}

export default function AssignmentsPage() {
  const [schoolYears, setSchoolYears] = useState<SchoolYear[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [schoolYearId, setSchoolYearId] = useState("");
  const [facilityId, setFacilityId] = useState("");
  const [query, setQuery] = useState("");
  const [showConflictsOnly, setShowConflictsOnly] = useState(false);
  const [attentionFilter, setAttentionFilter] = useState<AttentionFilter>("all");
  const [issuesFirst, setIssuesFirst] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [openConflictTooltip, setOpenConflictTooltip] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalGroupId, setModalGroupId] = useState("");
  const [editing, setEditing] = useState<Assignment | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error">("success");
  const [assignmentHours, setAssignmentHours] = useState<NumberMap>({});
  const [teacherTargets, setTeacherTargets] = useState<NumberMap>({});
  const [groupRequirements, setGroupRequirements] = useState<NumberMap>({});
  const [workloadOpen, setWorkloadOpen] = useState(true);
  const [staffingPlanOpen, setStaffingPlanOpen] = useState(true);
  const [bulkRequirement, setBulkRequirement] = useState(String(DEFAULT_GROUP_REQUIREMENT));

  const filteredFacilities = useMemo(
    () => facilities.filter((item) => item.schoolYear.id === schoolYearId),
    [facilities, schoolYearId],
  );

  const contextGroups = useMemo(
    () => groups.filter((group) => group.schoolYear.id === schoolYearId && group.facility?.id === facilityId),
    [groups, schoolYearId, facilityId],
  );

  const searchedGroups = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("pl");
    return contextGroups.filter((group) => !normalized || group.name.toLocaleLowerCase("pl").includes(normalized));
  }, [contextGroups, query]);

  const assignmentsByGroup = useMemo(() => {
    const map = new Map<string, Assignment[]>();
    for (const group of contextGroups) map.set(group.id, []);
    for (const assignment of assignments) {
      if (map.has(assignment.group.id)) map.get(assignment.group.id)!.push(assignment);
    }
    for (const items of map.values()) {
      items.sort((a, b) => a.isPrimary === b.isPrimary
        ? a.teacher.lastName.localeCompare(b.teacher.lastName, "pl")
        : a.isPrimary ? -1 : 1);
    }
    return map;
  }, [assignments, contextGroups]);

  const teacherGroupCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const assignment of assignments) {
      if (assignment.group.schoolYear.id !== schoolYearId || assignment.group.facility?.id !== facilityId) continue;
      map.set(assignment.teacher.id, (map.get(assignment.teacher.id) ?? 0) + 1);
    }
    return map;
  }, [assignments, schoolYearId, facilityId]);

  const assignmentsByTeacher = useMemo(() => {
    const map = new Map<string, Assignment[]>();
    for (const assignment of assignments) {
      if (assignment.group.schoolYear.id !== schoolYearId || assignment.group.facility?.id !== facilityId) continue;
      const items = map.get(assignment.teacher.id) ?? [];
      items.push(assignment);
      map.set(assignment.teacher.id, items);
    }
    return map;
  }, [assignments, schoolYearId, facilityId]);

  const conflictStats = useMemo(() => {
    const conflictedTeacherIds = new Set<string>();
    for (const [teacherId, count] of teacherGroupCount.entries()) {
      if (count > 1) conflictedTeacherIds.add(teacherId);
    }

    const byGroup = new Map<string, number>();
    for (const group of contextGroups) {
      const count = (assignmentsByGroup.get(group.id) ?? []).filter((assignment) =>
        conflictedTeacherIds.has(assignment.teacher.id),
      ).length;
      byGroup.set(group.id, count);
    }

    return {
      teachers: conflictedTeacherIds.size,
      groups: Array.from(byGroup.values()).filter((count) => count > 0).length,
      byGroup,
    };
  }, [teacherGroupCount, contextGroups, assignmentsByGroup]);

  const filteredGroups = useMemo(() => {
    let result = searchedGroups.filter((group) => {
      const status = getGroupStatus(assignmentsByGroup.get(group.id) ?? [], groupRequirements[group.id] ?? DEFAULT_GROUP_REQUIREMENT);
      const hasConflict = (conflictStats.byGroup.get(group.id) ?? 0) > 0;
      if (showConflictsOnly || attentionFilter === "conflicts") return hasConflict;
      if (attentionFilter === "issues") return status !== "staffed" || hasConflict;
      if (attentionFilter === "staffed") return status === "staffed";
      if (attentionFilter === "understaffed") return status === "understaffed";
      if (attentionFilter === "missing-primary") return status === "missing-primary";
      if (attentionFilter === "empty") return status === "empty";
      return true;
    });

    if (issuesFirst) {
      const rank = (group: Group) => {
        const status = getGroupStatus(assignmentsByGroup.get(group.id) ?? [], groupRequirements[group.id] ?? DEFAULT_GROUP_REQUIREMENT);
        if (status === "empty") return 0;
        if (status === "missing-primary") return 1;
        if (status === "understaffed") return 2;
        if ((conflictStats.byGroup.get(group.id) ?? 0) > 0) return 3;
        return 4;
      };
      result = [...result].sort((a, b) => rank(a) - rank(b) || (a.groupNumber ?? Number.MAX_SAFE_INTEGER) - (b.groupNumber ?? Number.MAX_SAFE_INTEGER) || a.name.localeCompare(b.name, "pl"));
    }
    return result;
  }, [searchedGroups, showConflictsOnly, attentionFilter, issuesFirst, conflictStats, assignmentsByGroup, groupRequirements]);

  const stats = useMemo(() => {
    let staffed = 0;
    let understaffed = 0;
    let missingPrimary = 0;
    let empty = 0;
    for (const group of contextGroups) {
      const status = getGroupStatus(assignmentsByGroup.get(group.id) ?? [], groupRequirements[group.id] ?? DEFAULT_GROUP_REQUIREMENT);
      if (status === "staffed") staffed += 1;
      else if (status === "understaffed") understaffed += 1;
      else if (status === "missing-primary") missingPrimary += 1;
      else empty += 1;
    }
    return {
      total: contextGroups.length,
      staffed,
      needsAttention: understaffed + missingPrimary + empty,
      understaffed,
      missingPrimary,
      empty,
      progress: contextGroups.length === 0 ? 0 : Math.round((staffed / contextGroups.length) * 100),
    };
  }, [contextGroups, assignmentsByGroup, groupRequirements]);

  const modalGroup = groups.find((group) => group.id === modalGroupId) ?? null;
  const modalAssignments = assignmentsByGroup.get(modalGroupId) ?? [];

  const availableTeachers = useMemo(() => {
    const assignedIds = new Set(modalAssignments.map((item) => item.teacher.id));
    return teachers.filter((teacher) =>
      teacher.isActive &&
      teacher.schoolYear.id === schoolYearId &&
      teacher.facility.id === facilityId &&
      (editing?.teacher.id === teacher.id || !assignedIds.has(teacher.id))
    );
  }, [teachers, schoolYearId, facilityId, modalAssignments, editing]);


  useEffect(() => {
    try {
      setAssignmentHours(JSON.parse(window.localStorage.getItem(HOURS_STORAGE_KEY) || "{}"));
      setTeacherTargets(JSON.parse(window.localStorage.getItem(TARGETS_STORAGE_KEY) || "{}"));
      setGroupRequirements(JSON.parse(window.localStorage.getItem(GROUP_REQUIREMENTS_STORAGE_KEY) || "{}"));
    } catch {
      setAssignmentHours({});
      setTeacherTargets({});
      setGroupRequirements({});
    }
  }, []);

  function persistHours(next: NumberMap) {
    setAssignmentHours(next);
    window.localStorage.setItem(HOURS_STORAGE_KEY, JSON.stringify(next));
  }

  function persistTargets(next: NumberMap) {
    setTeacherTargets(next);
    window.localStorage.setItem(TARGETS_STORAGE_KEY, JSON.stringify(next));
  }

  function updateTeacherTarget(teacherId: string, value: string) {
    const parsed = Math.max(0, Number(value) || 0);
    persistTargets({ ...teacherTargets, [teacherId]: parsed });
  }

  function updateGroupRequirement(groupId: string, value: string) {
    const parsed = Math.max(1, Math.round(Number(value) || DEFAULT_GROUP_REQUIREMENT));
    const next = { ...groupRequirements, [groupId]: parsed };
    setGroupRequirements(next);
    window.localStorage.setItem(GROUP_REQUIREMENTS_STORAGE_KEY, JSON.stringify(next));
  }

  function exportStaffingCsv() {
    const header = ["Grupa", "Aktualna obsada", "Wymagana obsada", "Brakuje osób", "Wychowawca", "Status", "Konflikty"];
    const rows = contextGroups.map((group) => {
      const items = assignmentsByGroup.get(group.id) ?? [];
      const required = groupRequirements[group.id] ?? DEFAULT_GROUP_REQUIREMENT;
      const status = getGroupStatus(items, required);
      const primary = items.find((item) => item.isPrimary);
      return [group.name, String(items.length), String(required), String(Math.max(0, required - items.length)), primary ? `${primary.teacher.firstName} ${primary.teacher.lastName}` : "", statusLabel(status), String(conflictStats.byGroup.get(group.id) ?? 0)];
    });
    const csv = [header, ...rows].map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(";")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `obsada-grup-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }


  const staffingPlanStats = useMemo(() => {
    const requiredPositions = contextGroups.reduce((sum, group) => sum + (groupRequirements[group.id] ?? DEFAULT_GROUP_REQUIREMENT), 0);
    const assignedPositions = contextGroups.reduce((sum, group) => sum + (assignmentsByGroup.get(group.id) ?? []).length, 0);
    const vacancies = contextGroups.reduce((sum, group) => {
      const required = groupRequirements[group.id] ?? DEFAULT_GROUP_REQUIREMENT;
      return sum + Math.max(0, required - (assignmentsByGroup.get(group.id) ?? []).length);
    }, 0);
    const assignmentsWithoutHours = assignments.filter((item) =>
      item.group.schoolYear.id === schoolYearId &&
      item.group.facility?.id === facilityId &&
      !(assignmentHours[item.id] > 0)
    ).length;
    const blockers: StaffingBlocker[] = [];
    for (const group of contextGroups) {
      const items = assignmentsByGroup.get(group.id) ?? [];
      const required = groupRequirements[group.id] ?? DEFAULT_GROUP_REQUIREMENT;
      const status = getGroupStatus(items, required);
      if (status === "empty") {
        blockers.push({ group, label: `Brak obsady — wymagane ${required} osoby`, severity: "danger" });
      } else if (status === "missing-primary") {
        blockers.push({ group, label: "Brak wychowawcy", severity: "warning" });
      } else if (status === "understaffed") {
        blockers.push({
          group,
          label: `Niepełna obsada — brakuje ${Math.max(0, required - items.length)} osób`,
          severity: "warning",
        });
      }
    }
    return { requiredPositions, assignedPositions, vacancies, assignmentsWithoutHours, blockers };
  }, [contextGroups, groupRequirements, assignmentsByGroup, assignments, schoolYearId, facilityId, assignmentHours]);

  function applyBulkRequirement() {
    const parsed = Math.max(1, Math.min(20, Math.round(Number(bulkRequirement) || DEFAULT_GROUP_REQUIREMENT)));
    const next = { ...groupRequirements };
    for (const group of contextGroups) next[group.id] = parsed;
    setGroupRequirements(next);
    window.localStorage.setItem(GROUP_REQUIREMENTS_STORAGE_KEY, JSON.stringify(next));
    setMessage(`Ustawiono wymaganą obsadę ${parsed} osób dla ${contextGroups.length} grup.`);
    setMessageType("success");
  }

  function resetGroupRequirements() {
    const next = { ...groupRequirements };
    for (const group of contextGroups) delete next[group.id];
    setGroupRequirements(next);
    window.localStorage.setItem(GROUP_REQUIREMENTS_STORAGE_KEY, JSON.stringify(next));
    setBulkRequirement(String(DEFAULT_GROUP_REQUIREMENT));
    setMessage(`Przywrócono standard ${DEFAULT_GROUP_REQUIREMENT} osób dla wszystkich grup.`);
    setMessageType("success");
  }

  const workloadRows = useMemo(() => {
    const rows = teachers
      .filter((teacher) => teacher.isActive && teacher.schoolYear.id === schoolYearId && teacher.facility.id === facilityId)
      .map((teacher) => {
        const teacherAssignments = assignmentsByTeacher.get(teacher.id) ?? [];
        const assigned = teacherAssignments.reduce((sum, item) => sum + (assignmentHours[item.id] ?? 0), 0);
        const personnelTarget = getTeacherWeeklyHours(teacher);
        const manualTarget = teacherTargets[teacher.id] ?? 0;
        const target = personnelTarget > 0 ? personnelTarget : manualTarget;
        const targetSource = personnelTarget > 0 ? "personnel" : manualTarget > 0 ? "manual" : "unset";
        const pensum = getTeacherPensumHours(teacher);
        const difference = target > 0 ? assigned - target : 0;
        const status: WorkloadStatus = target <= 0 ? "unset" : difference > 0.01 ? "over" : difference < -0.01 ? "under" : "ok";
        return { teacher, teacherAssignments, assigned, target, targetSource, pensum, difference, status };
      });
    return rows.sort((a, b) => {
      const rank = { over: 0, under: 1, unset: 2, ok: 3 } as const;
      return rank[a.status] - rank[b.status] || a.teacher.lastName.localeCompare(b.teacher.lastName, "pl");
    });
  }, [teachers, schoolYearId, facilityId, assignmentsByTeacher, assignmentHours, teacherTargets]);

  const workloadStats = useMemo(() => ({
    over: workloadRows.filter((row) => row.status === "over").length,
    under: workloadRows.filter((row) => row.status === "under").length,
    ok: workloadRows.filter((row) => row.status === "ok").length,
    unset: workloadRows.filter((row) => row.status === "unset").length,
    assignedHours: workloadRows.reduce((sum, row) => sum + row.assigned, 0),
    targetHours: workloadRows.reduce((sum, row) => sum + row.target, 0),
  }), [workloadRows]);

  function exportWorkloadCsv() {
    const header = ["Nauczyciel", "Przypisane godziny", "Limit czasu pracy", "Źródło limitu", "Pensum informacyjnie", "Różnica", "Liczba grup", "Status"];
    const rows = workloadRows.map((row) => [
      `${row.teacher.firstName} ${row.teacher.lastName}`,
      row.assigned.toFixed(2),
      row.target.toFixed(2),
      row.targetSource === "personnel" ? "Kartoteka nauczyciela" : row.targetSource === "manual" ? "Wartość zastępcza" : "Brak",
      row.pensum > 0 ? row.pensum.toFixed(2) : "",
      row.target > 0 ? row.difference.toFixed(2) : "",
      String(row.teacherAssignments.length),
      row.status === "over" ? "Przekroczenie" : row.status === "under" ? "Niedobór" : row.status === "ok" ? "Zgodnie z limitem" : "Brak limitu",
    ]);
    const csv = [header, ...rows].map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(";")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `obciazenie-nauczycieli-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function loadData() {
    setLoading(true);
    try {
      const responses = await Promise.all([
        fetch("/api/school-years", { cache: "no-store" }),
        fetch("/api/facilities", { cache: "no-store" }),
        fetch("/api/teachers", { cache: "no-store" }),
        fetch("/api/groups", { cache: "no-store" }),
        fetch("/api/teacher-group-assignments", { cache: "no-store" }),
      ]);
      if (responses.some((response) => !response.ok)) throw new Error("Nie udało się pobrać danych.");
      const [yearsData, facilitiesData, teachersData, groupsData, assignmentsData] =
        await Promise.all(responses.map((response) => response.json()));

      setSchoolYears(yearsData);
      setFacilities(facilitiesData);
      setTeachers(teachersData);
      setGroups(groupsData);
      setAssignments(assignmentsData);

      const nextYearId = schoolYearId || yearsData.find((item: SchoolYear) => item.isActive)?.id || yearsData[0]?.id || "";
      const nextFacilityId = facilitiesData.some((item: Facility) => item.id === facilityId && item.schoolYear.id === nextYearId)
        ? facilityId
        : facilitiesData.find((item: Facility) => item.schoolYear.id === nextYearId)?.id || "";
      setSchoolYearId(nextYearId);
      setFacilityId(nextFacilityId);
    } catch (error) {
      setMessageType("error");
      setMessage(error instanceof Error ? error.message : "Nie udało się pobrać danych.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadData(); }, []);

  function changeYear(value: string) {
    const facility = facilities.find((item) => item.schoolYear.id === value);
    setSchoolYearId(value);
    setFacilityId(facility?.id || "");
    setExpandedGroups(new Set());
    setOpenConflictTooltip(null);
    setShowConflictsOnly(false);
    setAttentionFilter("all");
  }

  function changeFacility(value: string) {
    setFacilityId(value);
    setExpandedGroups(new Set());
    setOpenConflictTooltip(null);
    setShowConflictsOnly(false);
    setAttentionFilter("all");
  }

  function toggleGroup(groupId: string) {
    setOpenConflictTooltip(null);
    setExpandedGroups((current) => {
      const next = new Set(current);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  }

  function expandAll() {
    setExpandedGroups(new Set(filteredGroups.map((group) => group.id)));
  }

  function collapseAll() {
    setExpandedGroups(new Set());
  }

  function goToConflictGroup(groupId: string) {
    setQuery("");
    setShowConflictsOnly(false);
    setAttentionFilter("all");
    setOpenConflictTooltip(null);
    setExpandedGroups((current) => new Set(current).add(groupId));
    window.setTimeout(() => {
      document.getElementById(`assignment-group-${groupId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
  }

  function openCreate(groupId: string) {
    setModalGroupId(groupId);
    setEditing(null);
    setForm(emptyForm);
    setModalOpen(true);
  }

  function openEdit(assignment: Assignment) {
    setModalGroupId(assignment.group.id);
    setEditing(assignment);
    setForm({ teacherId: assignment.teacher.id, role: assignment.role, isPrimary: assignment.isPrimary, plannedHours: String(assignmentHours[assignment.id] ?? "") });
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) return;
    setModalOpen(false);
    setModalGroupId("");
    setEditing(null);
    setForm(emptyForm);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!modalGroup) return;
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch(
        editing ? `/api/teacher-group-assignments/${editing.id}` : "/api/teacher-group-assignments",
        {
          method: editing ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...form, groupId: modalGroup.id }),
        },
      );
      const data = await readJson(response);
      if (!response.ok) throw new Error(data.message ?? "Nie udało się zapisać przypisania.");
      const savedAssignmentId = editing?.id || data.id;
      if (savedAssignmentId) {
        const parsedHours = Math.max(0, Number(form.plannedHours) || 0);
        persistHours({ ...assignmentHours, [savedAssignmentId]: parsedHours });
      }
      setMessageType("success");
      setMessage(editing ? "Przypisanie zostało zaktualizowane." : "Nauczyciel został przypisany do grupy.");
      closeModal();
      await loadData();
    } catch (error) {
      setMessageType("error");
      setMessage(error instanceof Error ? error.message : "Nie udało się zapisać przypisania.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(assignment: Assignment) {
    const warning = assignment.isPrimary ? "\n\nTo jest wychowawca grupy." : "";
    if (!window.confirm(`Usunąć przypisanie ${assignment.teacher.firstName} ${assignment.teacher.lastName}?${warning}`)) return;
    setDeletingId(assignment.id);
    try {
      const response = await fetch(`/api/teacher-group-assignments/${assignment.id}`, { method: "DELETE" });
      const data = await readJson(response);
      if (!response.ok) throw new Error(data.message ?? "Nie udało się usunąć przypisania.");
      const nextHours = { ...assignmentHours };
      delete nextHours[assignment.id];
      persistHours(nextHours);
      setMessageType("success");
      setMessage("Przypisanie zostało usunięte.");
      await loadData();
    } catch (error) {
      setMessageType("error");
      setMessage(error instanceof Error ? error.message : "Nie udało się usunąć przypisania.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="assignments-page assignments-pro-v2">
      <section className="assignments-header assignments-header-clean">
        <div className="assignments-header-copy">
          <h2>Obsada grup</h2>
          <p>Przypisuj nauczycieli, wskazuj wychowawców i kontroluj gotowość placówki.</p>
        </div>
        <Link className="planning-center-link planning-center-link-primary" href="/planowanie">
          <span className="planning-center-link-icon"><ListChecks size={19} /></span>
          <span className="planning-center-link-copy">
            <strong>Centrum planowania</strong>
            <small>Godziny, pensum, braki i generator</small>
          </span>
        </Link>
      </section>

      <section className="assignments-filters">
        <label><span>Rok szkolny</span><select value={schoolYearId} onChange={(e) => changeYear(e.target.value)}>
          <option value="">Wybierz rok szkolny</option>
          {schoolYears.map((year) => <option key={year.id} value={year.id}>{year.name}{year.isActive ? " — aktywny" : ""}</option>)}
        </select></label>
        <label><span>Placówka</span><select value={facilityId} onChange={(e) => changeFacility(e.target.value)}>
          <option value="">Wybierz placówkę</option>
          {filteredFacilities.map((facility) => <option key={facility.id} value={facility.id}>{facility.name}</option>)}
        </select></label>
        <label className="assignments-search"><span>Szukaj grupy</span><div><Search size={16} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Wpisz nazwę grupy..." /></div></label>
      </section>

      <section className="assignments-stats">
        <article><div className="assignments-stat-icon"><Users size={19} /></div><div><span>Wszystkie</span><strong>{stats.total}</strong></div></article>
        <article><div className="assignments-stat-icon assignments-stat-ok"><CheckCircle2 size={19} /></div><div><span>Obsadzone</span><strong>{stats.staffed}</strong></div></article>
        <article><div className="assignments-stat-icon assignments-stat-danger"><AlertTriangle size={19} /></div><div><span>Wymagają obsady</span><strong>{stats.needsAttention}</strong></div></article>
        <article><div className="assignments-stat-icon assignments-stat-warning"><CircleAlert size={19} /></div><div><span>Konflikty kadrowe</span><strong>{conflictStats.teachers}</strong></div></article>
      </section>

      <section className={`assignments-readiness ${stats.needsAttention === 0 && stats.total > 0 ? "ready" : stats.empty > 0 ? "not-ready" : "warning"}`}>
        <div className="assignments-readiness-heading">
          <div>
            <span>Gotowość placówki</span>
            <strong>{stats.total === 0 ? "Brak grup do oceny" : stats.needsAttention === 0 ? "Placówka gotowa" : stats.empty > 0 ? "Placówka niegotowa" : "Placówka wymaga uzupełnienia"}</strong>
          </div>
          <b>{stats.staffed}/{stats.total} grup · {stats.progress}%</b>
        </div>
        <div className="assignments-progress" aria-label={`Obsada placówki ${stats.progress}%`}>
          <span style={{ width: `${stats.progress}%` }} />
        </div>
        {(stats.needsAttention > 0 || conflictStats.teachers > 0) && <div className="assignments-readiness-details">
          {stats.understaffed > 0 && <span><Users size={14} /> Niepełna obsada: {stats.understaffed}</span>}
          {stats.missingPrimary > 0 && <span><CircleAlert size={14} /> Bez wychowawcy: {stats.missingPrimary}</span>}
          {stats.empty > 0 && <span><AlertTriangle size={14} /> Bez obsady: {stats.empty}</span>}
          {conflictStats.teachers > 0 && <span className="conflict"><AlertTriangle size={14} /> Konflikty: {conflictStats.teachers} osób w {conflictStats.groups} grupach</span>}
        </div>}
      </section>

      {message && <div className={`assignments-message ${messageType}`}>{message}</div>}

      <section className="assignments-attention-panel">
        <div className="assignments-attention-heading">
          <div><ListChecks size={18} /><span><strong>Tryb kontroli obsady</strong><small>Jednym kliknięciem pokaż grupy wymagające działania.</small></span></div>
          <label className="assignments-sort-toggle"><input type="checkbox" checked={issuesFirst} onChange={(e) => setIssuesFirst(e.target.checked)} /><span>Problemy na górze</span></label>
        </div>
        <div className="assignments-attention-filters" role="group" aria-label="Filtry stanu obsady">
          {[
            ["all", "Wszystkie", stats.total],
            ["issues", "Do sprawdzenia", stats.needsAttention + conflictStats.groups],
            ["staffed", "Obsadzone", stats.staffed],
            ["understaffed", "Niepełna obsada", stats.understaffed],
            ["missing-primary", "Bez wychowawcy", stats.missingPrimary],
            ["empty", "Bez obsady", stats.empty],
            ["conflicts", "Z konfliktami", conflictStats.groups],
          ].map(([value, label, count]) => <button key={String(value)} type="button" className={attentionFilter === value ? "active" : ""} onClick={() => { setAttentionFilter(value as AttentionFilter); setShowConflictsOnly(false); setOpenConflictTooltip(null); }}>
            <span>{label}</span><b>{count}</b>
          </button>)}
        </div>
      </section>


      <section className="assignments-staffing-plan-panel">
        <div className="assignments-staffing-plan-heading">
          <div><ListChecks size={19} /><span><strong>Plan obsady placówki</strong><small>Podsumowanie wymaganych stanowisk, wakatów i blokad przed układaniem grafiku.</small></span></div>
          <div className="assignments-staffing-plan-actions">
            <button type="button" onClick={() => setStaffingPlanOpen((current) => !current)}>{staffingPlanOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />} {staffingPlanOpen ? "Zwiń" : "Rozwiń"}</button>
          </div>
        </div>
        <div className="assignments-staffing-plan-stats">
          <span>Wymagane miejsca: <b>{staffingPlanStats.requiredPositions}</b></span>
          <span>Przypisania: <b>{staffingPlanStats.assignedPositions}</b></span>
          <span className={staffingPlanStats.vacancies > 0 ? "danger" : "ok"}>Wakaty: <b>{staffingPlanStats.vacancies}</b></span>
          <span className={staffingPlanStats.blockers.length > 0 ? "warning" : "ok"}>Grupy z blokadą: <b>{staffingPlanStats.blockers.length}</b></span>
          <span className={staffingPlanStats.assignmentsWithoutHours > 0 ? "warning" : "ok"}>Bez godzin: <b>{staffingPlanStats.assignmentsWithoutHours}</b></span>
        </div>
        {staffingPlanOpen && <div className="assignments-staffing-plan-body">
          <div className="assignments-bulk-requirement">
            <div><strong>Masowa konfiguracja wymaganej obsady</strong><small>Ustaw jednakową liczbę osób dla wszystkich grup w wybranej placówce. Później nadal możesz zmieniać pojedyncze grupy.</small></div>
            <label><span>Osób na grupę</span><input type="number" min="1" max="20" step="1" value={bulkRequirement} onChange={(event) => setBulkRequirement(event.target.value)} /></label>
            <button type="button" className="assignments-primary-button" onClick={applyBulkRequirement}><Save size={15} /> Zastosuj do wszystkich</button>
            <button type="button" className="assignments-secondary-button" onClick={resetGroupRequirements}>Przywróć standard {DEFAULT_GROUP_REQUIREMENT}</button>
          </div>
          <div className="assignments-readiness-audit">
            <div className="assignments-readiness-audit-heading"><strong>Kontrola przed generowaniem grafiku</strong><small>{staffingPlanStats.blockers.length === 0 ? "Obsada grup nie zawiera blokad." : "Kliknij pozycję, aby przejść do grupy wymagającej uzupełnienia."}</small></div>
            {staffingPlanStats.blockers.length === 0 ? <div className="assignments-audit-ok"><CheckCircle2 size={17} /> Wszystkie grupy mają wymaganą obsadę i wychowawcę.</div> : <div className="assignments-audit-list">
              {staffingPlanStats.blockers.map((item) => <button key={item.group.id} type="button" className={item.severity} onClick={() => goToConflictGroup(item.group.id)}><span><strong>{item.group.name}</strong><small>{item.label}</small></span><ChevronDown size={15} /></button>)}
            </div>}
            {staffingPlanStats.assignmentsWithoutHours > 0 && <div className="assignments-audit-note"><Clock3 size={15} /><span><strong>{staffingPlanStats.assignmentsWithoutHours} przypisań bez planowanych godzin.</strong> Nie blokuje to obsady grup, ale kontrola czasu pracy będzie niepełna.</span></div>}
            {conflictStats.teachers > 0 && <div className="assignments-audit-note warning"><AlertTriangle size={15} /><span><strong>{conflictStats.teachers} osób przypisanych do kilku grup.</strong> Konflikt organizacyjny wymaga późniejszego sprawdzenia godzin w generatorze.</span></div>}
          </div>
        </div>}
      </section>

      <section className="assignments-workload-panel">
        <div className="assignments-workload-heading">
          <div><Gauge size={19} /><span><strong>Kontrola czasu pracy</strong><small>Limit tygodniowy jest pobierany automatycznie z pola „Tydzień” w kartotece nauczyciela.</small></span></div>
          <div className="assignments-workload-actions">
            <button type="button" onClick={exportWorkloadCsv}><Download size={15} /> Eksport CSV</button>
            <button type="button" onClick={() => setWorkloadOpen((current) => !current)}>{workloadOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />} {workloadOpen ? "Zwiń" : "Rozwiń"}</button>
          </div>
        </div>
        <div className="assignments-workload-stats">
          <span><Clock3 size={15} /> Przypisane: <b>{workloadStats.assignedHours.toFixed(1)} h</b></span>
          <span>Limit czasu pracy: <b>{workloadStats.targetHours.toFixed(1)} h</b></span>
          <span className="danger">Przekroczenia: <b>{workloadStats.over}</b></span>
          <span className="warning">Niedobory: <b>{workloadStats.under}</b></span>
          <span className="ok">Zgodne: <b>{workloadStats.ok}</b></span>
          <span>Bez limitu: <b>{workloadStats.unset}</b></span>
        </div>
        {workloadOpen && <div className="assignments-workload-table">
          {workloadRows.length === 0 ? <div className="assignments-empty"><Users size={28} /><strong>Brak nauczycieli w placówce</strong></div> : workloadRows.map((row) => {
            const percent = row.target > 0 ? Math.min(140, Math.round((row.assigned / row.target) * 100)) : 0;
            return <article className={`assignments-workload-row status-${row.status}`} key={row.teacher.id}>
              <div className="assignments-workload-person"><strong>{row.teacher.firstName} {row.teacher.lastName}</strong><span>{row.teacherAssignments.length} {row.teacherAssignments.length === 1 ? "grupa" : "grupy"}{row.pensum > 0 ? ` · Pensum ${row.pensum.toFixed(1)} h` : ""}</span></div>
              <div className="assignments-workload-meter"><div><span style={{ width: `${Math.min(100, percent)}%` }} /></div><small>{row.assigned.toFixed(1)} / {row.target > 0 ? row.target.toFixed(1) : "—"} h czasu pracy</small></div>
              {row.targetSource === "personnel" ? <div className="assignments-workload-source"><span>Limit tygodniowy</span><strong>{row.target.toFixed(1)} h</strong><small>Z kartoteki nauczyciela</small></div> : <label><span>Limit zastępczy</span><input type="number" min="0" step="0.5" value={row.target || ""} placeholder="np. 40" onChange={(event) => updateTeacherTarget(row.teacher.id, event.target.value)} /><small>Używany tylko, gdy kartoteka nie ma pola „Tydzień”.</small></label>}
              <span className={`assignments-workload-status ${row.status}`}>{row.status === "over" ? `+${row.difference.toFixed(1)} h ponad czas pracy` : row.status === "under" ? `${Math.abs(row.difference).toFixed(1)} h do czasu pracy` : row.status === "ok" ? "Czas pracy wykorzystany" : "Brak limitu w kartotece"}</span>
            </article>;
          })}
          <div className="assignments-workload-decision"><strong>Pensum jest pokazane wyłącznie informacyjnie.</strong><span>Nie jest sumowane z czasem pracy. Oddzielny moduł rozliczenia pensum zostanie uruchomiony po ustaleniu zasad z dyrektorką.</span></div>
          <p className="assignments-workload-note">Planowane godziny przy przypisaniach nadal są danymi roboczymi zapisanymi lokalnie w tej przeglądarce. Limit czasu pracy pochodzi z kartoteki nauczyciela; ręczna wartość zastępcza jest dostępna tylko wtedy, gdy kartoteka nie zawiera pola „Tydzień”.</p>
        </div>}
      </section>

      <section className="assignments-groups-board">
        <div className="assignments-board-heading">
          <div><span>Grupy</span><strong>{filteredGroups.length} z {contextGroups.length}</strong></div>
          <div className="assignments-board-actions">
            <button type="button" onClick={exportStaffingCsv}><Download size={15} /> Eksport obsady CSV</button>
            <button
              type="button"
              className={showConflictsOnly ? "active-warning" : ""}
              aria-pressed={showConflictsOnly}
              onClick={() => { setShowConflictsOnly((current) => !current); setAttentionFilter("all"); setOpenConflictTooltip(null); }}
            ><CircleAlert size={15} /> {showConflictsOnly ? "Pokaż wszystkie grupy" : "Tylko grupy z konfliktami"}</button>
            <button type="button" onClick={expandAll}><ChevronDown size={15} /> Rozwiń wszystkie</button>
            <button type="button" onClick={collapseAll}><ChevronUp size={15} /> Zwiń wszystkie</button>
          </div>
        </div>

        {loading ? <div className="assignments-empty assignments-empty-large">Pobieranie danych...</div> : filteredGroups.length === 0 ?
          <div className="assignments-empty assignments-empty-large"><Users size={34} /><strong>{showConflictsOnly || attentionFilter !== "all" ? "Brak grup spełniających filtr" : "Brak grup"}</strong><span>{showConflictsOnly || attentionFilter !== "all" ? "Zmień filtr kontroli obsady lub wyszukiwanie." : "Dodaj grupę albo zmień wybrane filtry."}</span></div> :
          <div className="assignments-group-cards">{filteredGroups.map((group) => {
            const items = assignmentsByGroup.get(group.id) ?? [];
            const requiredCount = groupRequirements[group.id] ?? DEFAULT_GROUP_REQUIREMENT;
            const status = getGroupStatus(items, requiredCount);
            const missingCount = Math.max(0, requiredCount - items.length);
            const expanded = expandedGroups.has(group.id);
            const primary = items.find((item) => item.isPrimary);
            const groupConflictCount = conflictStats.byGroup.get(group.id) ?? 0;
            return <article id={`assignment-group-${group.id}`} key={group.id} className={`assignments-group-card status-${status}`}>
              <button type="button" className="assignments-group-summary" onClick={() => toggleGroup(group.id)} aria-expanded={expanded}>
                <div className="assignments-group-main">
                  <div className="assignments-group-icon"><Users size={19} /></div>
                  <div>
                    <h3>{group.name}</h3>
                    <p>{items.length === 0 ? `Brak obsady · wymagane ${requiredCount} osoby` : `${items.length}/${requiredCount} osób w obsadzie`}</p>
                  </div>
                </div>
                <div className="assignments-group-compact-data">
                  <span><Building2 size={13} /> {group.facility?.shortName || group.facility?.name || "Brak placówki"}</span>
                  <span><Crown size={13} /> {primary ? `${primary.teacher.firstName} ${primary.teacher.lastName}` : "Brak wychowawcy"}</span>
                  <span><Users size={13} /> Wymagana obsada: {requiredCount}</span>
                </div>
                <div className="assignments-group-status-stack">
                  {groupConflictCount > 0 && <span
                    className={`assignments-conflict-tooltip-wrap${openConflictTooltip === group.id ? " is-open" : ""}`}
                    tabIndex={0}
                    role="button"
                    aria-haspopup="dialog"
                    aria-expanded={openConflictTooltip === group.id}
                    onClick={(event: MouseEvent<HTMLSpanElement>) => {
                      event.stopPropagation();
                      setOpenConflictTooltip((current) => current === group.id ? null : group.id);
                    }}
                    onKeyDown={(event: KeyboardEvent<HTMLSpanElement>) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        event.stopPropagation();
                        setOpenConflictTooltip((current) => current === group.id ? null : group.id);
                      }
                    }}
                  >
                    <span className="assignments-conflict-badge"><AlertTriangle size={13} /> {groupConflictCount} {groupConflictCount === 1 ? "osoba w konflikcie" : "osoby w konflikcie"}</span>
                    <span className="assignments-conflict-tooltip" role="dialog" aria-label={`Szczegóły konfliktów w grupie ${group.name}`}>
                      <span className="assignments-conflict-tooltip-heading">
                        <strong>Konflikty w grupie {group.name}</strong>
                        <small>{groupConflictCount} {groupConflictCount === 1 ? "osoba wymaga" : "osoby wymagają"} sprawdzenia</small>
                      </span>
                      <span className="assignments-conflict-tooltip-list">
                        {items.filter((assignment) => (teacherGroupCount.get(assignment.teacher.id) ?? 0) > 1).map((assignment) => {
                          const teacherAssignments = assignmentsByTeacher.get(assignment.teacher.id) ?? [];
                          const otherAssignments = teacherAssignments.filter((item) => item.group.id !== group.id);
                          return <span className="assignments-conflict-tooltip-person" key={assignment.teacher.id}>
                            <strong>{assignment.teacher.firstName} {assignment.teacher.lastName}</strong>
                            <span>W tej grupie: {roleLabel(assignment.role)}{assignment.isPrimary ? " · wychowawca" : ""}</span>
                            <span className="assignments-conflict-other-groups">Także w:
                              {otherAssignments.map((item) => <span
                                key={item.id}
                                className="assignments-conflict-group-link"
                                role="link"
                                tabIndex={0}
                                title={`Przejdź do grupy ${item.group.name}`}
                                onClick={(event: MouseEvent<HTMLSpanElement>) => { event.stopPropagation(); goToConflictGroup(item.group.id); }}
                                onKeyDown={(event: KeyboardEvent<HTMLSpanElement>) => {
                                  if (event.key === "Enter" || event.key === " ") {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    goToConflictGroup(item.group.id);
                                  }
                                }}
                              >{item.group.name} · {roleLabel(item.role)}{item.isPrimary ? " · wychowawca" : ""}</span>)}
                            </span>
                          </span>;
                        })}
                      </span>
                      <small className="assignments-conflict-tooltip-note">Sprawdź, czy godziny pracy w tych grupach nie nakładają się.</small>
                    </span>
                  </span>}
                  <span className={`assignments-status assignments-status-${status}`}>
                    {status === "staffed" ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}{statusLabel(status)}
                  </span>
                </div>
                <span className="assignments-expand-icon">{expanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}</span>
              </button>

              {expanded && <div className="assignments-group-details">
                <div className="assignments-group-toolbar">
                  <div>
                    <span>Aktualna obsada</span>
                    <strong>{items.length}/{requiredCount} {items.length === 1 ? "osoba" : "osoby"}</strong>
                  </div>
                  <label className="assignments-group-requirement"><span>Wymagana liczba osób</span><input type="number" min="1" max="20" step="1" value={requiredCount} onChange={(event) => updateGroupRequirement(group.id, event.target.value)} /><small>Standard: {DEFAULT_GROUP_REQUIREMENT}</small></label>
                  <button className="assignments-primary-button" type="button" onClick={() => openCreate(group.id)}><UserRoundPlus size={17} /> Dodaj nauczyciela</button>
                </div>

                {status !== "staffed" && <div className={`assignments-inline-warning ${status}`}>
                  <AlertTriangle size={17} />
                  <div><strong>{status === "empty" ? "Grupa nie ma obsady" : status === "understaffed" ? `Brakuje ${missingCount} ${missingCount === 1 ? "osoby" : "osób"} do pełnej obsady` : "Wskaż wychowawcę grupy"}</strong><span>{status === "empty" ? `Dodaj ${requiredCount} osoby i oznacz wychowawcę.` : status === "understaffed" ? `Aktualnie przypisano ${items.length} z wymaganych ${requiredCount} osób.` : "Nauczyciele są przypisani, ale żadna osoba nie jest wychowawcą."}</span></div>
                </div>}

                {groupConflictCount > 0 && <div className="assignments-inline-warning conflict">
                  <AlertTriangle size={17} />
                  <div><strong>Konflikt przypisań: {groupConflictCount} {groupConflictCount === 1 ? "osoba" : "osoby"}</strong><span>Te osoby są przypisane także do innych grup w tej placówce. Sprawdź, czy przypisania nie kolidują godzinowo.</span></div>
                </div>}

                {items.length === 0 ? <div className="assignments-empty"><GraduationCap size={30} /><strong>Brak przypisanych nauczycieli</strong><span>Użyj przycisku „Dodaj nauczyciela”, aby rozpocząć obsadę grupy.</span></div> :
                  <div className="assignments-teacher-list">{items.map((assignment) => {
                    const conflictCount = teacherGroupCount.get(assignment.teacher.id) ?? 0;
                    return <article className="assignments-teacher-card" key={assignment.id}>
                      <div className="assignments-avatar">{assignment.teacher.firstName[0]}{assignment.teacher.lastName[0]}</div>
                      <div className="assignments-teacher-main">
                        <div className="assignments-teacher-name"><strong>{assignment.teacher.firstName} {assignment.teacher.lastName}</strong>{assignment.isPrimary && <span className="assignments-primary-badge"><Crown size={13} />Wychowawca</span>}</div>
                        <span><GraduationCap size={14} />{roleLabel(assignment.role)}</span>
                        <span className="assignments-hours-badge"><Clock3 size={13} /> {assignmentHours[assignment.id] ? `${assignmentHours[assignment.id]} h/tydz.` : "Brak wpisanych godzin"}</span>
                        {conflictCount > 1 && <span className="assignments-conflict"><AlertTriangle size={13} /> Przypisana do {conflictCount} grup w tej placówce</span>}
                      </div>
                      <div className="assignments-teacher-actions"><button type="button" onClick={() => openEdit(assignment)}><Edit3 size={16} />Edytuj</button><button type="button" className="danger" disabled={deletingId === assignment.id} onClick={() => void remove(assignment)}><Trash2 size={16} />{deletingId === assignment.id ? "Usuwanie..." : "Usuń"}</button></div>
                    </article>;
                  })}</div>}
              </div>}
            </article>;
          })}</div>}
      </section>

      {modalOpen && modalGroup && <div className="assignments-modal-backdrop" onMouseDown={closeModal}><div className="assignments-modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="assignments-modal-header"><div><span>{editing ? "Edycja przypisania" : "Nowe przypisanie"}</span><h3>{modalGroup.name}</h3></div><button type="button" aria-label="Zamknij" onClick={closeModal}><X size={20} /></button></div>
        <form onSubmit={submit}>
          <label className="assignments-modal-field"><span>Nauczyciel</span><select value={form.teacherId} onChange={(e) => setForm((current) => ({ ...current, teacherId: e.target.value }))} required disabled={Boolean(editing)}><option value="">Wybierz nauczyciela</option>{availableTeachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.firstName} {teacher.lastName}</option>)}</select></label>
          <label className="assignments-modal-field"><span>Rola w grupie</span><select value={form.role} onChange={(e) => setForm((current) => ({ ...current, role: e.target.value }))}><option value="TEACHER">Nauczyciel</option><option value="ASSISTANT">Nauczyciel wspomagający</option><option value="SUBSTITUTE">Nauczyciel zmieniający</option><option value="ENGLISH_TEACHER">Nauczyciel języka angielskiego</option></select></label>
          <label className="assignments-modal-field"><span>Planowane godziny tygodniowo</span><input type="number" min="0" step="0.5" value={form.plannedHours} onChange={(e) => setForm((current) => ({ ...current, plannedHours: e.target.value }))} placeholder="np. 25" /><small>Wartość służy do kontroli obciążenia i nie zmienia etatu w danych kadrowych.</small></label>
          <label className="assignments-modal-checkbox"><input type="checkbox" checked={form.isPrimary} onChange={(e) => setForm((current) => ({ ...current, isPrimary: e.target.checked }))} /><div><strong>Ustaw jako wychowawcę grupy</strong><span>Grupa może mieć tylko jednego wychowawcę. Ustawienie nowego automatycznie odbierze status poprzedniej osobie.</span></div></label>
          <div className="assignments-modal-actions"><button type="button" className="assignments-cancel-button" onClick={closeModal} disabled={saving}>Anuluj</button><button type="submit" className="assignments-primary-button" disabled={saving}><CheckCircle2 size={17} />{saving ? "Zapisywanie..." : editing ? "Zapisz zmiany" : "Dodaj nauczyciela"}</button></div>
        </form>
      </div></div>}
    </div>
  );
}
