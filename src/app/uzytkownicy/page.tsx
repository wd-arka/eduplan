"use client";

import { FormEvent, useEffect, useState } from "react";
import { Ban, KeyRound, LockOpen, Plus, RefreshCw, Save, Shield, UserCheck, UserX } from "lucide-react";

type Role = "ADMIN" | "TESTER" | "VIEWER";
type UserRow = {
  id: string;
  login: string;
  displayName: string;
  role: Role;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  lockedUntil: string | null;
};

const roleLabels: Record<Role, string> = { ADMIN: "Administrator", TESTER: "Tester", VIEWER: "Podgląd" };

export default function UsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({ login: "", displayName: "", role: "TESTER" as Role, password: "" });
  const [resetFor, setResetFor] = useState<UserRow | null>(null);
  const [resetPassword, setResetPassword] = useState("");

  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/users", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Nie udało się pobrać użytkowników.");
      setUsers(data);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Błąd pobierania danych.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function createUser(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    try {
      const response = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Nie udało się utworzyć użytkownika.");
      setForm({ login: "", displayName: "", role: "TESTER", password: "" });
      setMessage("Utworzono konto z hasłem tymczasowym.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Nie udało się utworzyć użytkownika.");
    }
  }

  async function patchUser(user: UserRow, patch: Record<string, unknown>) {
    setMessage("");
    try {
      const response = await fetch(`/api/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Nie udało się zmienić użytkownika.");
      setMessage("Zmiany użytkownika zostały zapisane.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Nie udało się zapisać zmian.");
    }
  }

  async function resetUserPassword(event: FormEvent) {
    event.preventDefault();
    if (!resetFor) return;
    setMessage("");
    try {
      const response = await fetch(`/api/users/${resetFor.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset-password", password: resetPassword }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Nie udało się zresetować hasła.");
      setMessage(`Ustawiono nowe hasło tymczasowe dla ${resetFor.displayName}.`);
      setResetFor(null);
      setResetPassword("");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Nie udało się zresetować hasła.");
    }
  }

  return (
    <div className="users-page">
      <section className="users-intro"><div><span className="eyebrow">Administracja</span><h2>Użytkownicy EduPlan</h2><p>Twórz osobne konta testerów, nadawaj role i blokuj dostęp bez publicznej rejestracji.</p></div><button onClick={() => void load()}><RefreshCw size={17} /> Odśwież</button></section>
      {message && <div className="users-message" onClick={() => setMessage("")}>{message}</div>}

      <section className="user-create-card">
        <div><h3><Plus size={19} /> Nowy użytkownik</h3><p>Nowe konto otrzyma hasło tymczasowe i przy pierwszym logowaniu ustawi własne.</p></div>
        <form onSubmit={createUser} className="user-create-form">
          <label><span>Login</span><input value={form.login} onChange={(event) => setForm({ ...form, login: event.target.value })} placeholder="np. anna.kowalska" required /></label>
          <label><span>Imię i nazwisko</span><input value={form.displayName} onChange={(event) => setForm({ ...form, displayName: event.target.value })} required /></label>
          <label><span>Rola</span><select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value as Role })}><option value="TESTER">Tester — może zapisywać</option><option value="VIEWER">Podgląd — bez zapisu</option><option value="ADMIN">Administrator</option></select></label>
          <label><span>Hasło tymczasowe</span><input type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} minLength={12} required /></label>
          <button type="submit"><UserCheck size={17} /> Utwórz konto</button>
        </form>
      </section>

      <section className="users-table-card">
        <div className="users-table-head"><span>Użytkownik</span><span>Rola</span><span>Status</span><span>Ostatnie logowanie</span><span>Operacje</span></div>
        {loading ? <div className="users-empty">Pobieranie użytkowników…</div> : users.map((user) => (
          <div className="users-table-row" key={user.id}>
            <div><strong>{user.displayName}</strong><span>{user.login}</span></div>
            <select value={user.role} onChange={(event) => void patchUser(user, { role: event.target.value })}>{Object.entries(roleLabels).map(([role, label]) => <option key={role} value={role}>{label}</option>)}</select>
            <div className="user-statuses"><span className={`user-state ${user.isActive ? "active" : "blocked"}`}>{user.isActive ? <UserCheck size={14} /> : <UserX size={14} />}{user.isActive ? "Aktywny" : "Zablokowany"}</span>{user.mustChangePassword && <span className="user-state temporary"><KeyRound size={14} /> Hasło tymczasowe</span>}{user.lockedUntil && new Date(user.lockedUntil) > new Date() && <span className="user-state locked"><Ban size={14} /> Blokada prób</span>}</div>
            <span>{user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString("pl-PL") : "Nigdy"}</span>
            <div className="user-actions"><button onClick={() => setResetFor(user)}><KeyRound size={15} /> Hasło</button><button onClick={() => void patchUser(user, { isActive: !user.isActive })}>{user.isActive ? <UserX size={15} /> : <UserCheck size={15} />}{user.isActive ? "Zablokuj" : "Odblokuj"}</button>{user.lockedUntil && <button onClick={() => void patchUser(user, { unlock: true })}><LockOpen size={15} /> Odblokuj próby</button>}</div>
          </div>
        ))}
      </section>

      {resetFor && <div className="modal-backdrop" onMouseDown={() => setResetFor(null)}><form className="reset-modal" onSubmit={resetUserPassword} onMouseDown={(event) => event.stopPropagation()}><div className="auth-icon"><Shield size={24} /></div><h3>Reset hasła</h3><p>Ustaw nowe hasło tymczasowe dla <strong>{resetFor.displayName}</strong>. Wszystkie aktywne sesje tej osoby zostaną wylogowane.</p><label><span>Nowe hasło tymczasowe</span><input type="password" minLength={12} value={resetPassword} onChange={(event) => setResetPassword(event.target.value)} required autoFocus /></label><div className="modal-actions"><button type="button" onClick={() => setResetFor(null)}>Anuluj</button><button className="primary" type="submit"><Save size={16} /> Zapisz hasło</button></div></form></div>}
    </div>
  );
}
