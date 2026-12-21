"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpenCheck,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  GraduationCap,
  Home,
  Link2,
  Menu,
  Moon,
  RefreshCcw,
  Scale,
  Search,
  Settings2,
  Sun,
  UserRoundCog,
  Users,
  X,
} from "lucide-react";
import { ReactNode, useEffect, useMemo, useState } from "react";
import Breadcrumbs from "@/components/Breadcrumbs";

type AppShellProps = {
  children: ReactNode;
};

type NavigationItem = {
  label: string;
  href: string;
  icon: typeof Home;
  available?: boolean;
};

type NavigationSection = {
  label: string;
  items: NavigationItem[];
};

const navigation: NavigationSection[] = [
  {
    label: "Główne",
    items: [
      {
        label: "Dashboard",
        href: "/",
        icon: Home,
        available: true,
      },
    ],
  },
  {
    label: "Konfiguracja",
    items: [
      {
        label: "Rok szkolny",
        href: "/rok-szkolny",
        icon: CalendarDays,
        available: true,
      },
      {
        label: "Placówki",
        href: "/placowki",
        icon: Building2,
        available: true,
      },
      {
        label: "Grupy",
        href: "/grupy",
        icon: Users,
        available: true,
      },
      {
        label: "Nauczyciele",
        href: "/nauczyciele",
        icon: GraduationCap,
        available: true,
      },
      {
        label: "Przypisania",
        href: "/przypisania",
        icon: Link2,
        available: true,
      },
    ],
  },
  {
    label: "Planowanie",
    items: [
      {
        label: "Grafik",
        href: "/grafik",
        icon: ClipboardList,
      },
      {
        label: "Zastępstwa",
        href: "/zastepstwa",
        icon: RefreshCcw,
      },
      {
        label: "Obciążenie",
        href: "/obciazenie",
        icon: BarChart3,
      },
    ],
  },
  {
    label: "Reguły",
    items: [
      {
        label: "Dostępność",
        href: "/dostepnosc",
        icon: Clock3,
      },
      {
        label: "Pensum",
        href: "/pensum",
        icon: Scale,
      },
      {
        label: "Reguły grafiku",
        href: "/reguly",
        icon: BookOpenCheck,
      },
      {
        label: "Preferencje",
        href: "/preferencje",
        icon: Settings2,
      },
    ],
  },
  {
    label: "Analiza",
    items: [
      {
        label: "Raporty",
        href: "/raporty",
        icon: BarChart3,
      },
    ],
  },
];

function isItemActive(pathname: string, href: string) {
  if (href === "/") {
    return pathname === "/";
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const storedTheme = window.localStorage.getItem("eduplan-theme");
    const shouldUseDark =
      storedTheme === "dark" ||
      (!storedTheme &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);

    document.documentElement.classList.toggle("dark", shouldUseDark);
    setDarkMode(shouldUseDark);

    const storedCollapsed =
      window.localStorage.getItem("eduplan-sidebar-collapsed") === "true";
    setCollapsed(storedCollapsed);
  }, []);

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  const filteredNavigation = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("pl");

    if (!normalized) {
      return navigation;
    }

    return navigation
      .map((section) => ({
        ...section,
        items: section.items.filter((item) =>
          item.label.toLocaleLowerCase("pl").includes(normalized),
        ),
      }))
      .filter((section) => section.items.length > 0);
  }, [query]);

  function toggleTheme() {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.classList.toggle("dark", next);
    window.localStorage.setItem(
      "eduplan-theme",
      next ? "dark" : "light",
    );
  }

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    window.localStorage.setItem(
      "eduplan-sidebar-collapsed",
      String(next),
    );
  }

  return (
    <div
      className={[
        "eduplan-shell",
        collapsed ? "sidebar-collapsed" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <button
        className="mobile-menu-button"
        type="button"
        aria-label="Otwórz menu"
        onClick={() => setSidebarOpen(true)}
      >
        <Menu size={21} />
      </button>

      {sidebarOpen && (
        <button
          className="sidebar-overlay"
          type="button"
          aria-label="Zamknij menu"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={[
          "eduplan-sidebar",
          sidebarOpen ? "mobile-open" : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <div className="sidebar-brand">
          <div className="sidebar-logo">E</div>

          <div className="sidebar-brand-text">
            <strong>EduPlan</strong>
            <span>Planowanie pracy</span>
          </div>

          <button
            className="sidebar-mobile-close"
            type="button"
            aria-label="Zamknij menu"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={19} />
          </button>
        </div>

        <div className="sidebar-search-wrap">
          <Search size={16} />
          <input
            aria-label="Szukaj modułu"
            placeholder="Szukaj modułu..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>

        <nav className="sidebar-navigation" aria-label="Menu główne">
          {filteredNavigation.map((section) => (
            <section className="sidebar-section" key={section.label}>
              <div className="sidebar-section-label">
                {section.label}
              </div>

              <div className="sidebar-items">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const active = isItemActive(pathname, item.href);
                  const available = item.available === true;

                  if (!available) {
                    return (
                      <div
                        className="sidebar-link sidebar-link-disabled"
                        key={item.href}
                        title={`${item.label} — moduł w przygotowaniu`}
                      >
                        <Icon size={18} />
                        <span>{item.label}</span>
                        <small>Wkrótce</small>
                      </div>
                    );
                  }

                  return (
                    <Link
                      className={[
                        "sidebar-link",
                        active ? "active" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      href={item.href}
                      key={item.href}
                      title={collapsed ? item.label : undefined}
                    >
                      <Icon size={18} />
                      <span>{item.label}</span>
                      {active && <ChevronRight size={15} />}
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}

          {filteredNavigation.length === 0 && (
            <div className="sidebar-no-results">
              Nie znaleziono modułu.
            </div>
          )}
        </nav>

        <div className="sidebar-footer">
          <button
            className="sidebar-footer-button"
            type="button"
            onClick={toggleTheme}
            title={darkMode ? "Włącz jasny motyw" : "Włącz ciemny motyw"}
          >
            {darkMode ? <Sun size={18} /> : <Moon size={18} />}
            <span>{darkMode ? "Jasny motyw" : "Ciemny motyw"}</span>
          </button>

          <button
            className="sidebar-footer-button desktop-only"
            type="button"
            onClick={toggleCollapsed}
            title={collapsed ? "Rozwiń menu" : "Zwiń menu"}
          >
            {collapsed ? (
              <ChevronRight size={18} />
            ) : (
              <ChevronLeft size={18} />
            )}
            <span>{collapsed ? "Rozwiń menu" : "Zwiń menu"}</span>
          </button>
        </div>
      </aside>

      <div className="eduplan-workspace">
        <header className="eduplan-topbar">
          <div>
            <Breadcrumbs />
          </div>

          <div className="topbar-user">
            <div className="topbar-user-icon">
              <UserRoundCog size={18} />
            </div>
            <div>
              <strong>Administrator</strong>
              <span>EduPlan</span>
            </div>
          </div>
        </header>

        <main className="eduplan-content">{children}</main>
      </div>
    </div>
  );
}
