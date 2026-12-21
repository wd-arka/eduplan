import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Database,
  Sparkles,
  Users,
} from "lucide-react";

export default function DashboardPage() {
  return (
    <div className="dashboard">
      <section className="hero-card">
        <div>
          <span className="status-pill">
            <CheckCircle2 size={14} />
            Środowisko gotowe
          </span>
          <h2>Zacznijmy układać dobry grafik.</h2>
          <p>
            Uzupełnij podstawowe dane placówki. EduPlan sprawdzi reguły,
            wykryje konflikty i przygotuje pierwszą propozycję grafiku.
          </p>
          <Link href="/rok-szkolny" className="primary-button">
            Rozpocznij konfigurację
            <ArrowRight size={17} />
          </Link>
        </div>

        <div className="hero-visual" aria-hidden="true">
          <div className="mini-calendar">
            <span>PON</span><span>WT</span><span>ŚR</span><span>CZW</span><span>PT</span>
            <i></i><i></i><i className="filled"></i><i></i><i></i>
            <i></i><i className="filled"></i><i></i><i></i><i></i>
          </div>
        </div>
      </section>

      <section className="stats-grid">
        <article className="stat-card">
          <div className="stat-icon"><CalendarDays size={19} /></div>
          <span>Aktywny rok szkolny</span>
          <strong>2026/2027</strong>
          <small>1 września - 31 sierpnia</small>
        </article>

        <article className="stat-card">
          <div className="stat-icon"><Users size={19} /></div>
          <span>Nauczyciele</span>
          <strong>0</strong>
          <small>Dodaj pierwszy zespół</small>
        </article>

        <article className="stat-card">
          <div className="stat-icon"><Clock3 size={19} /></div>
          <span>Grupy</span>
          <strong>0</strong>
          <small>Brak skonfigurowanych grup</small>
        </article>

        <article className="stat-card">
          <div className="stat-icon"><Sparkles size={19} /></div>
          <span>Jakość grafiku</span>
          <strong>-</strong>
          <small>Grafik nie został wygenerowany</small>
        </article>
      </section>

      <section className="dashboard-grid">
        <article className="panel">
          <div className="panel-heading">
            <div>
              <div className="eyebrow">Pierwsze uruchomienie</div>
              <h3>Postęp konfiguracji</h3>
            </div>
            <strong>20%</strong>
          </div>

          <div className="progress"><span /></div>

          <div className="checklist">
            <div className="check-row done">
              <CheckCircle2 size={20} />
              <div>
                <strong>Środowisko aplikacji</strong>
                <span>Docker, PostgreSQL i Prisma działają</span>
              </div>
            </div>

            <div className="check-row current">
              <Clock3 size={20} />
              <div>
                <strong>Rok szkolny</strong>
                <span>Ustaw okres obowiązywania grafiku</span>
              </div>
              <Link href="/rok-szkolny" className="small-action">
                Uzupełnij
              </Link>
            </div>

            <div className="check-row">
              <span className="step-dot">3</span>
              <div>
                <strong>Placówka i grupy</strong>
                <span>Dodaj strukturę organizacyjną</span>
              </div>
            </div>

            <div className="check-row">
              <span className="step-dot">4</span>
              <div>
                <strong>Nauczyciele</strong>
                <span>Wprowadź zespół, pensum i dostępność</span>
              </div>
            </div>
          </div>
        </article>

        <article className="panel">
          <div className="panel-heading">
            <div>
              <div className="eyebrow">Kontrola danych</div>
              <h3>Status systemu</h3>
            </div>
          </div>

          <div className="system-message success">
            <Database size={19} />
            <div>
              <strong>Baza danych połączona</strong>
              <span>PostgreSQL odpowiada prawidłowo</span>
            </div>
          </div>

          <div className="system-message warning">
            <Sparkles size={19} />
            <div>
              <strong>Brak danych do planowania</strong>
              <span>Uzupełnij konfigurację, aby uruchomić generator</span>
            </div>
          </div>

          <Link href="/api/health" className="secondary-button">
            Sprawdź API systemu
            <ArrowRight size={16} />
          </Link>
        </article>
      </section>
    </div>
  );
}
