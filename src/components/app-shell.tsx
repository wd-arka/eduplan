"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useTheme } from "next-themes";
import {
  Building2,
  CalendarDays,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Link2,
  LogOut,
  Moon,
  Settings,
  Sparkles,
  Sun,
  UserCog,
  Users,
} from "lucide-react";

type CurrentUser = {
  id: string;
  login: string;
  displayName: string;
  role: "ADMIN" | "TESTER" | "VIEWER";
  mustChangePassword: boolean;
};

const baseNavItems = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/rok-szkolny", label: "Rok szkolny", icon: CalendarDays },
  { href: "/placowki", label: "Placówki", icon: Building2 },
  { href: "/grupy", label: "Grupy", icon: Users },
  { href: "/nauczyciele", label: "Nauczyciele", icon: GraduationCap },
  { href: "/przypisania", label: "Przypisania", icon: Link2 },
  { href: "/generator-grafiku", label: "Generator grafiku", icon: Sparkles },
];

const roleLabels = {
  ADMIN: "Administrator",
  TESTER: "Tester",
  VIEWER: "Podgląd",
};

function isActivePath(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/generator-grafiku") return pathname === href || pathname.startsWith("/planowanie");
  return pathname === href || pathname.startsWith(`${href}/`);
}

function initials(value: string) {
  return value.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toLocaleUpperCase("pl-PL")).join("") || "EP";
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [userLoaded, setUserLoaded] = useState(false);
  const isDark = resolvedTheme === "dark";
  const standalone = pathname === "/logowanie" || pathname === "/zmiana-hasla";

  const navItems = useMemo(() => {
    return user?.role === "ADMIN"
      ? [...baseNavItems, { href: "/uzytkownicy", label: "Użytkownicy", icon: UserCog }]
      : baseNavItems;
  }, [user?.role]);

  useEffect(() => {
    if (standalone) {
      setUserLoaded(true);
      return;
    }
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Brak sesji");
        return response.json();
      })
      .then((data) => { if (active) setUser(data.user); })
      .catch(() => { if (active) router.replace("/logowanie"); })
      .finally(() => { if (active) setUserLoaded(true); });
    return () => { active = false; };
  }, [router, standalone]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/logowanie");
    router.refresh();
  }

  if (standalone) return <>{children}</>;
  if (!userLoaded) return <div className="app-auth-loading">Sprawdzanie sesji…</div>;

  const currentTitle = navItems.find((entry) => isActivePath(pathname, entry.href))?.label ?? "EduPlan";

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">E</div>
          <div><strong>EduPlan</strong><span>Planowanie pracy</span></div>
        </div>

        <div className="test-environment-badge">Środowisko testowe</div>

        <nav className="sidebar-nav" aria-label="Główna nawigacja">
          {navItems.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={`nav-item${isActivePath(pathname, href) ? " active" : ""}`}>
              <Icon size={18} /><span>{label}</span>
            </Link>
          ))}
        </nav>

        <div className="sidebar-footer">
          <Link href="/zmiana-hasla" className={`nav-item${isActivePath(pathname, "/zmiana-hasla") ? " active" : ""}`}><KeyRound size={18} /><span>Zmień hasło</span></Link>
          <Link href="/ustawienia" className={`nav-item${isActivePath(pathname, "/ustawienia") ? " active" : ""}`}><Settings size={18} /><span>Ustawienia</span></Link>
          <button className="nav-item logout-nav" type="button" onClick={() => void logout()}><LogOut size={18} /><span>Wyloguj</span></button>
          <div className="version">Wersja testowa 1.0</div>
        </div>
      </aside>

      <div className="app-content">
        <header className="topbar">
          <div>
            <div className="eyebrow">{new Intl.DateTimeFormat("pl-PL", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date())}</div>
            <h1>{currentTitle}</h1>
          </div>

          <div className="topbar-actions">
            <button type="button" className="icon-button" aria-label="Przełącz motyw" onClick={() => setTheme(isDark ? "light" : "dark")}>
              {isDark ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            {user && <div className="user-badge"><div className="avatar">{initials(user.displayName)}</div><div><strong>{user.displayName}</strong><span>{roleLabels[user.role]}</span></div></div>}
          </div>
        </header>
        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
