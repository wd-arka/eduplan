"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return <button className="icon-button" aria-label="Zmień motyw" disabled />;
  }

  const isDark = resolvedTheme === "dark";

  return (
    <button
      className="icon-button"
      type="button"
      aria-label={isDark ? "Włącz jasny motyw" : "Włącz ciemny motyw"}
      title={isDark ? "Włącz jasny motyw" : "Włącz ciemny motyw"}
      onClick={() => setTheme(isDark ? "light" : "dark")}
    >
      {isDark ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );
}
