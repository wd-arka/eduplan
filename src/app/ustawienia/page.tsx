import Link from "next/link";
import { Database, ExternalLink, KeyRound, ShieldCheck } from "lucide-react";

export default function SettingsPage() {
  return (
    <div className="users-page">
      <section className="users-intro">
        <div><span className="eyebrow">EduPlan</span><h2>Ustawienia systemu</h2><p>Podstawowe informacje o środowisku testowym i bezpieczeństwie dostępu.</p></div>
      </section>
      <section className="user-create-card settings-info-card">
        <ShieldCheck size={25} />
        <div><h3>Środowisko testowe</h3><p>Aplikacja jest chroniona własnym logowaniem EduPlan. Publiczna rejestracja użytkowników jest wyłączona.</p></div>
      </section>
      <section className="settings-grid">
        <article className="settings-card"><KeyRound size={24} /><div><h3>Hasło</h3><p>Zmień hasło swojego konta.</p></div><Link href="/zmiana-hasla">Zmień hasło</Link></article>
        <article className="settings-card"><Database size={24} /><div><h3>Kontrola działania</h3><p>Sprawdź połączenie aplikacji z bazą.</p></div><a href="/api/health" target="_blank" rel="noreferrer">Health check <ExternalLink size={15} /></a></article>
      </section>
    </div>
  );
}
