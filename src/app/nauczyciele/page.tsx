"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  GraduationCap,
  Mail,
  Phone,
  Pencil,
  Plus,
  Trash2,
  X,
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
  schoolYear: SchoolYear;
};

type Teacher = {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  employmentFraction: number;
  weeklyHours: number;
  pensumHours: number;
  isActive: boolean;
  schoolYear: SchoolYear;
  facility: {
    id: string;
    name: string;
    shortName: string | null;
  };
};

const emptyForm = {
  schoolYearId: "",
  facilityId: "",
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  employmentFraction: "1",
  weeklyHours: "40",
  pensumHours: "25",
  isActive: true,
};

export default function TeachersPage() {
  const [schoolYears, setSchoolYears] = useState<SchoolYear[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error">("success");

  const filteredFacilities = useMemo(
    () =>
      facilities.filter(
        (facility) => facility.schoolYear.id === form.schoolYearId,
      ),
    [facilities, form.schoolYearId],
  );

  async function loadData() {
    setLoading(true);

    try {
      const [schoolYearsResponse, facilitiesResponse, teachersResponse] =
        await Promise.all([
          fetch("/api/school-years", { cache: "no-store" }),
          fetch("/api/facilities", { cache: "no-store" }),
          fetch("/api/teachers", { cache: "no-store" }),
        ]);

      if (
        !schoolYearsResponse.ok ||
        !facilitiesResponse.ok ||
        !teachersResponse.ok
      ) {
        throw new Error("Nie udało się pobrać danych.");
      }

      const schoolYearsData: SchoolYear[] = await schoolYearsResponse.json();
      const facilitiesData: Facility[] = await facilitiesResponse.json();
      const teachersData: Teacher[] = await teachersResponse.json();

      setSchoolYears(schoolYearsData);
      setFacilities(facilitiesData);
      setTeachers(teachersData);

      const active = schoolYearsData.find((item) => item.isActive);
      const selectedYearId =
        form.schoolYearId || active?.id || schoolYearsData[0]?.id || "";

      const firstFacility = facilitiesData.find(
        (facility) => facility.schoolYear.id === selectedYearId,
      );

      setForm((current) => ({
        ...current,
        schoolYearId: selectedYearId,
        facilityId:
          current.facilityId &&
          facilitiesData.some((item) => item.id === current.facilityId)
            ? current.facilityId
            : firstFacility?.id || "",
      }));
    } catch {
      setMessageType("error");
      setMessage("Nie udało się pobrać danych nauczycieli.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  function handleSchoolYearChange(schoolYearId: string) {
    const firstFacility = facilities.find(
      (facility) => facility.schoolYear.id === schoolYearId,
    );

    setForm((current) => ({
      ...current,
      schoolYearId,
      facilityId: firstFacility?.id || "",
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      const response = await fetch(
        editingId ? `/api/teachers/${editingId}` : "/api/teachers",
        {
        method: editingId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...form,
          employmentFraction: Number(form.employmentFraction),
          weeklyHours: Number(form.weeklyHours),
          pensumHours: Number(form.pensumHours),
        }),
      },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message ?? "Nie udało się zapisać nauczyciela.");
      }

      setMessageType("success");
      setMessage(
        editingId
          ? "Dane nauczyciela zostały zaktualizowane."
          : "Nauczyciel został zapisany.",
      );

      setEditingId(null);
      setForm((current) => ({
        ...emptyForm,
        schoolYearId: current.schoolYearId,
        facilityId: current.facilityId,
      }));

      await loadData();
    } catch (error) {
      setMessageType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Nie udało się zapisać nauczyciela.",
      );
    } finally {
      setSaving(false);
    }
  }

  function handleEdit(teacher: Teacher) {
    setEditingId(teacher.id);
    setMessage("");
    setForm({
      schoolYearId: teacher.schoolYear.id,
      facilityId: teacher.facility.id,
      firstName: teacher.firstName,
      lastName: teacher.lastName,
      email: teacher.email ?? "",
      phone: teacher.phone ?? "",
      employmentFraction: String(teacher.employmentFraction),
      weeklyHours: String(teacher.weeklyHours),
      pensumHours: String(teacher.pensumHours),
      isActive: teacher.isActive,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setMessage("");
    setForm((current) => ({
      ...emptyForm,
      schoolYearId: current.schoolYearId,
      facilityId: current.facilityId,
    }));
  }

  async function handleDelete(teacher: Teacher) {
    const confirmed = window.confirm(
      `Czy na pewno usunąć nauczyciela ${teacher.firstName} ${teacher.lastName}?`,
    );

    if (!confirmed) {
      return;
    }

    setDeletingId(teacher.id);
    setMessage("");

    try {
      const response = await fetch(`/api/teachers/${teacher.id}`, {
        method: "DELETE",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message ?? "Nie udało się usunąć nauczyciela.");
      }

      setMessageType("success");
      setMessage(data.message);
      if (editingId === teacher.id) {
        cancelEdit();
      }
      await loadData();
    } catch (error) {
      setMessageType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Nie udało się usunąć nauczyciela.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="module-page">
      <section className="module-intro">
        <div>
          <div className="eyebrow">Zespół</div>
          <h2>Nauczyciele</h2>
          <p>
            Dodaj pracowników pedagogicznych oraz ich podstawowe parametry czasu pracy.
          </p>
        </div>
      </section>

      <div className="module-grid teachers-module-grid">
        <form className="form-card" onSubmit={handleSubmit}>
          <div className="card-heading">
            <div className="card-icon">
              {editingId ? <Pencil size={19} /> : <Plus size={19} />}
            </div>
            <div>
              <h3>{editingId ? "Edytuj nauczyciela" : "Dodaj nauczyciela"}</h3>
              <p>{editingId ? "Zmień dane pracownika i zapisz aktualizację." : "Wprowadź dane pracownika."}</p>
            </div>
          </div>

          <div className="form-stack">
            {editingId && (
              <div className="editing-banner">
                <Pencil size={17} />
                <div>
                  <strong>Tryb edycji</strong>
                  <span>Zmiany zostaną zapisane w istniejącej kartotece nauczyciela.</span>
                </div>
              </div>
            )}
            <label className="field">
              <span>Rok szkolny</span>
              <select
                value={form.schoolYearId}
                onChange={(event) =>
                  handleSchoolYearChange(event.target.value)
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
              <span>Placówka</span>
              <select
                value={form.facilityId}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    facilityId: event.target.value,
                  }))
                }
                required
              >
                <option value="">Wybierz placówkę</option>
                {filteredFacilities.map((facility) => (
                  <option key={facility.id} value={facility.id}>
                    {facility.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="form-two-columns">
              <label className="field">
                <span>Imię</span>
                <input
                  value={form.firstName}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      firstName: event.target.value,
                    }))
                  }
                  placeholder="Anna"
                  required
                />
              </label>

              <label className="field">
                <span>Nazwisko</span>
                <input
                  value={form.lastName}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      lastName: event.target.value,
                    }))
                  }
                  placeholder="Nowak"
                  required
                />
              </label>
            </div>

            <div className="form-two-columns">
              <label className="field">
                <span>E-mail</span>
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      email: event.target.value,
                    }))
                  }
                  placeholder="anna.nowak@example.pl"
                />
              </label>

              <label className="field">
                <span>Telefon</span>
                <input
                  value={form.phone}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      phone: event.target.value,
                    }))
                  }
                  placeholder="500 600 700"
                />
              </label>
            </div>

            <div className="form-three-columns">
              <label className="field">
                <span>Wymiar etatu</span>
                <input
                  type="number"
                  min="0.01"
                  max="1"
                  step="0.01"
                  value={form.employmentFraction}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      employmentFraction: event.target.value,
                    }))
                  }
                  required
                />
              </label>

              <label className="field">
                <span>Godziny tygodniowo</span>
                <input
                  type="number"
                  min="0.5"
                  max="80"
                  step="0.5"
                  value={form.weeklyHours}
                  onChange={(event) =>
                    setForm((current) => {
                      const weeklyHours = event.target.value;
                      const weekly = Number(weeklyHours);
                      const pensum = Number(current.pensumHours);
                      return {
                        ...current,
                        weeklyHours,
                        pensumHours: Number.isFinite(weekly) && weekly >= 0 && pensum > weekly ? weeklyHours : current.pensumHours,
                      };
                    })
                  }
                  required
                />
              </label>

              <label className="field">
                <span>Pensum</span>
                <input
                  type="number"
                  min="0"
                  max="80"
                  step="0.5"
                  value={form.pensumHours}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      pensumHours: event.target.value,
                    }))
                  }
                  required
                />
              </label>
            </div>

            <p className="weekly-hours-hint">
              W polu „Godziny tygodniowo” można wpisać także małą wartość, np. 2 godziny dla nauczyciela religii. Jeśli pensum będzie wyższe, system obniży je do podanej liczby godzin.
            </p>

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
                <strong>Nauczyciel aktywny</strong>
                <span>Będzie uwzględniany podczas układania grafiku.</span>
              </div>
            </label>

            <div className="form-action-row">
              <button className="form-submit" type="submit" disabled={saving}>
                {saving
                  ? "Zapisywanie..."
                  : editingId
                    ? "Zapisz zmiany"
                    : "Zapisz nauczyciela"}
              </button>

              {editingId && (
                <button
                  className="cancel-edit-button"
                  type="button"
                  onClick={cancelEdit}
                  disabled={saving}
                >
                  <X size={16} />
                  Anuluj edycję
                </button>
              )}
            </div>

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
              <GraduationCap size={19} />
            </div>
            <div>
              <h3>Lista nauczycieli</h3>
              <p>Pracownicy zapisani w bazie danych.</p>
            </div>
          </div>

          {loading ? (
            <div className="empty-state">Pobieranie danych...</div>
          ) : teachers.length === 0 ? (
            <div className="empty-state">
              <strong>Brak nauczycieli</strong>
              <span>Dodaj pierwszego nauczyciela za pomocą formularza.</span>
            </div>
          ) : (
            <div className="teacher-list">
              {teachers.map((teacher) => (
                <article className={`teacher-row ${editingId === teacher.id ? "is-editing" : ""}`} key={teacher.id}>
                  <div className="teacher-avatar">
                    {teacher.firstName.slice(0, 1)}
                    {teacher.lastName.slice(0, 1)}
                  </div>

                  <div className="teacher-main">
                    <div className="teacher-title">
                      <strong>
                        {teacher.firstName} {teacher.lastName}
                      </strong>

                      {teacher.isActive && (
                        <span className="active-badge">
                          <CheckCircle2 size={13} />
                          Aktywny
                        </span>
                      )}
                    </div>

                    <div className="teacher-meta">
                      <span>
                        <Building2 size={13} />
                        {teacher.facility.name}
                      </span>

                      <span>
                        <BriefcaseBusiness size={13} />
                        {teacher.employmentFraction.toLocaleString("pl-PL")} etatu
                      </span>

                      <span>
                        Pensum: {teacher.pensumHours.toLocaleString("pl-PL")} h
                      </span>

                      <span>
                        Tydzień: {teacher.weeklyHours.toLocaleString("pl-PL")} h
                      </span>

                      {teacher.email && (
                        <span>
                          <Mail size={13} />
                          {teacher.email}
                        </span>
                      )}

                      {teacher.phone && (
                        <span>
                          <Phone size={13} />
                          {teacher.phone}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="teacher-actions">
                    <button
                      type="button"
                      className="edit-button"
                      onClick={() => handleEdit(teacher)}
                      disabled={saving || deletingId === teacher.id}
                    >
                      <Pencil size={16} />
                      Edytuj
                    </button>

                    <button
                      type="button"
                      className="delete-button"
                      disabled={deletingId === teacher.id}
                      onClick={() => void handleDelete(teacher)}
                    >
                      <Trash2 size={16} />
                      {deletingId === teacher.id ? "Usuwanie..." : "Usuń"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      <style jsx>{`
        .teacher-row.is-editing {
          outline: 2px solid #8fb0f2;
          outline-offset: -2px;
          background: #f7faff;
        }

        .teacher-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
          justify-content: flex-end;
        }

        .edit-button,
        .cancel-edit-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          border: 1px solid #c9d7f2;
          background: #eef4ff;
          color: #2459c4;
          border-radius: 10px;
          padding: 9px 12px;
          font-weight: 750;
          cursor: pointer;
        }

        .cancel-edit-button {
          background: #fff;
          color: #4f5d73;
          border-color: #d5dce8;
          min-height: 42px;
        }

        .edit-button:disabled,
        .cancel-edit-button:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }

        .editing-banner {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          padding: 12px 14px;
          border: 1px solid #b9cdf7;
          border-radius: 12px;
          background: #eef4ff;
          color: #1d4ea9;
        }

        .editing-banner div {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .editing-banner span {
          font-size: 12px;
          color: #526b9b;
        }

        .form-action-row {
          display: grid;
          gap: 8px;
        }

        @media (max-width: 700px) {
          .teacher-actions {
            width: 100%;
            justify-content: stretch;
          }

          .teacher-actions button {
            flex: 1;
          }
        }
      `}</style>
    </div>
  );
}
