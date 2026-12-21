"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Save } from "lucide-react";

export default function ChangePasswordPage() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    if (newPassword !== repeatPassword) {
      setMessage("Powtórzone hasło jest inne.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Nie udało się zmienić hasła.");
      router.replace("/");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Nie udało się zmienić hasła.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-brand"><div className="brand-mark">E</div><div><strong>EduPlan</strong><span>Bezpieczeństwo konta</span></div></div>
        <div className="auth-icon"><KeyRound size={28} /></div>
        <h1>Ustaw własne hasło</h1>
        <p>Hasło tymczasowe trzeba zmienić przed przejściem do aplikacji. Użyj co najmniej 12 znaków, liter i cyfry.</p>
        <form onSubmit={submit} className="auth-form">
          <label><span>Obecne hasło</span><input type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required /></label>
          <label><span>Nowe hasło</span><input type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required /></label>
          <label><span>Powtórz nowe hasło</span><input type="password" autoComplete="new-password" value={repeatPassword} onChange={(event) => setRepeatPassword(event.target.value)} required /></label>
          {message && <div className="auth-error">{message}</div>}
          <button className="auth-submit" disabled={busy} type="submit"><Save size={18} />{busy ? "Zapisywanie…" : "Zmień hasło"}</button>
        </form>
      </section>
    </main>
  );
}
