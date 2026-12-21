"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  Building2,
  CheckCircle2,
  MapPin,
  Plus,
  Trash2,
} from "lucide-react";

type SchoolYear = {
  id: string;
  name: string;
  isActive: boolean;
};

type Facility = {
  id: string;
  name: string;
  shortName: string | null;
  address: string | null;
  city: string | null;
  isActive: boolean;
  schoolYear: SchoolYear;
};

const emptyForm = {
  name: "",
  shortName: "",
  address: "",
  city: "",
  schoolYearId: "",
  isActive: true,
};

export default function FacilitiesPage() {
  const [schoolYears, setSchoolYears] = useState<SchoolYear[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error">("success");

  const activeSchoolYear = useMemo(
    () => schoolYears.find((schoolYear) => schoolYear.isActive),
    [schoolYears],
  );

  async function loadData() {
    setLoading(true);

    try {
      const [schoolYearsResponse, facilitiesResponse] = await Promise.all([
        fetch("/api/school-years", { cache: "no-store" }),
        fetch("/api/facilities", { cache: "no-store" }),
      ]);

      if (!schoolYearsResponse.ok || !facilitiesResponse.ok) {
        throw new Error("Nie udało się pobrać danych.");
      }

      const schoolYearsData: SchoolYear[] = await schoolYearsResponse.json();
      const facilitiesData: Facility[] = await facilitiesResponse.json();

      setSchoolYears(schoolYearsData);
      setFacilities(facilitiesData);

      const active = schoolYearsData.find((schoolYear) => schoolYear.isActive);

      setForm((current) => ({
        ...current,
        schoolYearId:
          current.schoolYearId || active?.id || schoolYearsData[0]?.id || "",
      }));
    } catch {
      setMessageType("error");
      setMessage("Nie udało się pobrać danych placówek.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      const response = await fetch("/api/facilities", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message ?? "Nie udało się zapisać placówki.");
      }

      setMessageType("success");
      setMessage("Placówka została zapisana.");
      setForm({
        ...emptyForm,
        schoolYearId: activeSchoolYear?.id || schoolYears[0]?.id || "",
      });

      await loadData();
    } catch (error) {
      setMessageType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Nie udało się zapisać placówki.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(facility: Facility) {
    const confirmed = window.confirm(
      `Czy na pewno usunąć placówkę „${facility.name}”?`,
    );

    if (!confirmed) {
      return;
    }

    setDeletingId(facility.id);
    setMessage("");

    try {
      const response = await fetch(`/api/facilities/${facility.id}`, {
        method: "DELETE",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message ?? "Nie udało się usunąć placówki.");
      }

      setMessageType("success");
      setMessage(data.message);
      await loadData();
    } catch (error) {
      setMessageType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Nie udało się usunąć placówki.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="module-page">
      <section className="module-intro">
        <div>
          <div className="eyebrow">Struktura organizacyjna</div>
          <h2>Placówki</h2>
          <p>Dodaj przedszkola lub inne jednostki objęte planowaniem.</p>
        </div>
      </section>

      <div className="module-grid">
        <form className="form-card" onSubmit={handleSubmit}>
          <div className="card-heading">
            <div className="card-icon">
              <Plus size={19} />
            </div>
            <div>
              <h3>Dodaj placówkę</h3>
              <p>Wprowadź podstawowe dane jednostki.</p>
            </div>
          </div>

          <div className="form-stack">
            <label className="field">
              <span>Rok szkolny</span>
              <select
                value={form.schoolYearId}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    schoolYearId: event.target.value,
                  }))
                }
                required
              >
                <option value="">Wybierz rok szkolny</option>
                {schoolYears.map((schoolYear) => (
                  <option key={schoolYear.id} value={schoolYear.id}>
                    {schoolYear.name}
                    {schoolYear.isActive ? " - aktywny" : ""}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Pełna nazwa placówki</span>
              <input
                value={form.name}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                placeholder="Przedszkole nr 1"
                required
              />
            </label>

            <label className="field">
              <span>Nazwa skrócona</span>
              <input
                value={form.shortName}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    shortName: event.target.value,
                  }))
                }
                placeholder="P1"
              />
            </label>

            <div className="form-two-columns">
              <label className="field">
                <span>Miasto</span>
                <input
                  value={form.city}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      city: event.target.value,
                    }))
                  }
                  placeholder="Koszalin"
                />
              </label>

              <label className="field">
                <span>Adres</span>
                <input
                  value={form.address}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      address: event.target.value,
                    }))
                  }
                  placeholder="ul. Przykładowa 10"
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
                <strong>Placówka aktywna</strong>
                <span>Będzie dostępna podczas konfiguracji grafiku.</span>
              </div>
            </label>

            <button className="form-submit" type="submit" disabled={saving}>
              {saving ? "Zapisywanie..." : "Zapisz placówkę"}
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
            <div className="card-icon">
              <Building2 size={19} />
            </div>
            <div>
              <h3>Lista placówek</h3>
              <p>Jednostki zapisane w bazie danych.</p>
            </div>
          </div>

          {loading ? (
            <div className="empty-state">Pobieranie danych...</div>
          ) : facilities.length === 0 ? (
            <div className="empty-state">
              <strong>Brak placówek</strong>
              <span>Dodaj pierwszą placówkę za pomocą formularza.</span>
            </div>
          ) : (
            <div className="facility-list">
              {facilities.map((facility) => (
                <article className="facility-row" key={facility.id}>
                  <div className="facility-symbol">
                    <Building2 size={20} />
                  </div>

                  <div className="facility-main">
                    <div className="facility-title">
                      <strong>{facility.name}</strong>

                      {facility.shortName && (
                        <span className="short-name-badge">
                          {facility.shortName}
                        </span>
                      )}

                      {facility.isActive && (
                        <span className="active-badge">
                          <CheckCircle2 size={13} />
                          Aktywna
                        </span>
                      )}
                    </div>

                    <div className="facility-meta">
                      <span>{facility.schoolYear.name}</span>

                      {(facility.city || facility.address) && (
                        <span>
                          <MapPin size={13} />
                          {[facility.address, facility.city]
                            .filter(Boolean)
                            .join(", ")}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    className="delete-button"
                    disabled={deletingId === facility.id}
                    onClick={() => void handleDelete(facility)}
                  >
                    <Trash2 size={16} />
                    {deletingId === facility.id ? "Usuwanie..." : "Usuń"}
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
