"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Plus,
  Trash2,
} from "lucide-react";

type SchoolYear = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
};

const initialForm = {
  name: "2026/2027",
  startDate: "2026-09-01",
  endDate: "2027-08-31",
  isActive: true,
};

export default function SchoolYearPage() {
  const [schoolYears, setSchoolYears] = useState<SchoolYear[]>([]);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error">("success");

  async function loadSchoolYears() {
    setLoading(true);

    try {
      const response = await fetch("/api/school-years", {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Nie udało się pobrać danych.");
      }

      const data: SchoolYear[] = await response.json();
      setSchoolYears(data);
    } catch {
      setMessageType("error");
      setMessage("Nie udało się pobrać lat szkolnych.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSchoolYears();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      const response = await fetch("/api/school-years", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message ?? "Nie udało się zapisać danych.");
      }

      setMessageType("success");
      setMessage("Rok szkolny został zapisany.");
      setForm({
        name: "",
        startDate: "",
        endDate: "",
        isActive: false,
      });

      await loadSchoolYears();
    } catch (error) {
      setMessageType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Nie udało się zapisać roku szkolnego.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(schoolYear: SchoolYear) {
    const confirmed = window.confirm(
      `Czy na pewno usunąć rok szkolny ${schoolYear.name}?`,
    );

    if (!confirmed) {
      return;
    }

    setDeletingId(schoolYear.id);
    setMessage("");

    try {
      const response = await fetch(`/api/school-years/${schoolYear.id}`, {
        method: "DELETE",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message ?? "Nie udało się usunąć roku szkolnego.");
      }

      setMessageType("success");
      setMessage(data.message);
      await loadSchoolYears();
    } catch (error) {
      setMessageType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Nie udało się usunąć roku szkolnego.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="module-page">
      <section className="module-intro">
        <div>
          <div className="eyebrow">Konfiguracja</div>
          <h2>Rok szkolny</h2>
          <p>Ustaw okres, dla którego EduPlan będzie tworzył grafiki.</p>
        </div>
      </section>

      <div className="module-grid">
        <form className="form-card" onSubmit={handleSubmit}>
          <div className="card-heading">
            <div className="card-icon"><Plus size={19} /></div>
            <div>
              <h3>Dodaj rok szkolny</h3>
              <p>Wprowadź podstawowe dane.</p>
            </div>
          </div>

          <div className="form-stack">
            <label className="field">
              <span>Nazwa</span>
              <input
                value={form.name}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                placeholder="2026/2027"
                required
              />
            </label>

            <div className="form-two-columns">
              <label className="field">
                <span>Data rozpoczęcia</span>
                <input
                  type="date"
                  value={form.startDate}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      startDate: event.target.value,
                    }))
                  }
                  required
                />
              </label>

              <label className="field">
                <span>Data zakończenia</span>
                <input
                  type="date"
                  value={form.endDate}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      endDate: event.target.value,
                    }))
                  }
                  required
                />
              </label>
            </div>

            <label className="checkbox-card">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    isActive: event.target.checked,
                  }))
                }
              />
              <div>
                <strong>Ustaw jako aktywny</strong>
                <span>Tylko jeden rok szkolny może być aktywny.</span>
              </div>
            </label>

            <button className="form-submit" type="submit" disabled={saving}>
              {saving ? "Zapisywanie..." : "Zapisz rok szkolny"}
            </button>

            {message && (
              <div className={`form-message ${messageType}`}>
                {message}
              </div>
            )}
          </div>
        </form>

        <section className="list-card">
          <div className="card-heading">
            <div className="card-icon"><CalendarDays size={19} /></div>
            <div>
              <h3>Lata szkolne</h3>
              <p>Dane zapisane w PostgreSQL.</p>
            </div>
          </div>

          {loading ? (
            <div className="empty-state">Pobieranie danych...</div>
          ) : schoolYears.length === 0 ? (
            <div className="empty-state">
              <strong>Brak lat szkolnych</strong>
              <span>Dodaj pierwszy rok za pomocą formularza.</span>
            </div>
          ) : (
            <div className="school-year-list">
              {schoolYears.map((schoolYear) => (
                <article className="school-year-row" key={schoolYear.id}>
                  <div>
                    <div className="school-year-title">
                      <strong>{schoolYear.name}</strong>
                      {schoolYear.isActive && (
                        <span className="active-badge">
                          <CheckCircle2 size={13} />
                          Aktywny
                        </span>
                      )}
                    </div>

                    <span>
                      {new Date(schoolYear.startDate).toLocaleDateString("pl-PL")}
                      {" - "}
                      {new Date(schoolYear.endDate).toLocaleDateString("pl-PL")}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="delete-button"
                    disabled={deletingId === schoolYear.id}
                    onClick={() => void handleDelete(schoolYear)}
                  >
                    <Trash2 size={16} />
                    {deletingId === schoolYear.id ? "Usuwanie..." : "Usuń"}
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
