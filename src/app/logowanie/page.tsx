"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { LockKeyhole, LogIn, ShieldCheck } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Nie udało się zalogować.");

      const requested = new URLSearchParams(window.location.search).get("next");
      const safeRequested = requested?.startsWith("/") && !requested.startsWith("//") ? requested : null;
      router.replace(data.user?.mustChangePassword ? "/zmiana-hasla" : safeRequested || data.redirectTo || "/");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Nie udało się zalogować.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-brand">
          <div className="brand-mark">E</div>
          <div><strong>EduPlan</strong><span>Środowisko testowe</span></div>
        </div>

        <div className="auth-icon"><LockKeyhole size={28} /></div>
        <h1>Zaloguj się</h1>
        <p>Dostęp do danych i generatora grafiku mają wyłącznie utworzeni użytkownicy.</p>

        <form onSubmit={submit} className="auth-form">
          <label><span>Login</span><input autoComplete="username" value={login} onChange={(event) => setLogin(event.target.value)} required autoFocus /></label>
          <label><span>Hasło</span><input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          {message && <div className="auth-error">{message}</div>}
          <button className="auth-submit" disabled={busy} type="submit"><LogIn size={18} />{busy ? "Logowanie…" : "Zaloguj"}</button>
        </form>

        <div className="auth-security"><ShieldCheck size={18} /><span>Połączenie powinno być udostępniane wyłącznie przez HTTPS.</span></div>
      </section>
    </main>
  );
}
