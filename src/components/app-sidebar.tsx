"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  CalendarDays,
  GraduationCap,
  LayoutDashboard,
  Link2,
  Settings,
  Sparkles,
  Users,
} from "lucide-react";

const navigation = [
  { label: "Dashboard", icon: LayoutDashboard, href: "/" },
  { label: "Rok szkolny", icon: CalendarDays, href: "/rok-szkolny" },
  { label: "Placówki", icon: Building2, href: "/placowki" },
  { label: "Grupy", icon: Users, href: "/grupy" },
  { label: "Nauczyciele", icon: GraduationCap, href: "/nauczyciele" },
  { label: "Przypisania", icon: Link2, href: "/przypisania" },
  { label: "Generator grafiku", icon: Sparkles, href: "/generator" },
];

export function AppSidebar() {
  const pathname = usePathname();

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">E</div>

        <div>
          <strong>EduPlan</strong>
          <span>Planowanie pracy</span>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="Główna nawigacja">
        {navigation.map(({ label, icon: Icon, href }) => {
          const active =
            href === "/"
              ? pathname === "/"
              : pathname === href || pathname.startsWith(`${href}/`);

          return (
            <Link
              className={`nav-item${active ? " active" : ""}`}
              href={href}
              key={href}
            >
              <Icon size={19} strokeWidth={1.9} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <button className="nav-item" type="button">
          <Settings size={19} strokeWidth={1.9} />
          <span>Ustawienia</span>
        </button>

        <div className="version">Wersja robocza 0.1.0</div>
      </div>
    </aside>
  );
}
