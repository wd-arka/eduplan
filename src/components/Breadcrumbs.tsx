"use client";

import Link from "next/link";
import { ChevronRight, Home } from "lucide-react";
import { usePathname } from "next/navigation";

const labels: Record<string, string> = {
  "rok-szkolny": "Rok szkolny",
  placowki: "Placówki",
  grupy: "Grupy",
  nauczyciele: "Nauczyciele",
  przypisania: "Przypisania do grup",
  grafik: "Grafik",
  zastepstwa: "Zastępstwa",
  obciazenie: "Obciążenie",
  dostepnosc: "Dostępność",
  pensum: "Pensum",
  reguly: "Reguły",
  ograniczenia: "Ograniczenia",
  preferencje: "Preferencje",
  raporty: "Raporty",
};

export default function Breadcrumbs() {
  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean);

  if (segments.length === 0) {
    return (
      <div className="breadcrumbs" aria-label="Okruszki nawigacyjne">
        <span className="breadcrumbs-current">
          <Home size={14} />
          Dashboard
        </span>
      </div>
    );
  }

  return (
    <nav className="breadcrumbs" aria-label="Okruszki nawigacyjne">
      <Link href="/" className="breadcrumbs-link">
        <Home size={14} />
        Dashboard
      </Link>

      {segments.map((segment, index) => {
        const href = `/${segments.slice(0, index + 1).join("/")}`;
        const isLast = index === segments.length - 1;
        const label =
          labels[segment] ??
          decodeURIComponent(segment)
            .replaceAll("-", " ")
            .replace(/^\w/, (letter) => letter.toUpperCase());

        return (
          <span className="breadcrumbs-part" key={href}>
            <ChevronRight size={14} />
            {isLast ? (
              <span className="breadcrumbs-current">{label}</span>
            ) : (
              <Link href={href} className="breadcrumbs-link">
                {label}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}
