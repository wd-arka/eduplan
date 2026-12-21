"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock3,
  DoorOpen,
  Plus,
  Trash2,
  Users,
  Pencil,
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

type Group = {
  id: string;
  name: string;
  groupNumber: number | null;
  ageGroup: string | null;
  room: string | null;
  childrenCount: number;
  openTime: string;
  closeTime: string;
  isActive: boolean;
  schoolYear: SchoolYear;
  facility: {
    id: string;
    name: string;
    shortName: string | null;
  } | null;
};

const emptyForm = {
  schoolYearId: "",
  facilityId: "",
  groupNumber: "",
  name: "",
  ageGroup: "",
  room: "",
  childrenCount: "0",
  openTime: "06:30",
  closeTime: "16:30",
  isActive: true,
};

export default function GroupsPage() {
  const [schoolYears, setSchoolYears] = useState<SchoolYear[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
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

  const sortedGroups = useMemo(
    () =>
      [...groups].sort((a, b) => {
        const aNumber = a.groupNumber ?? Number.MAX_SAFE_INTEGER;
        const bNumber = b.groupNumber ?? Number.MAX_SAFE_INTEGER;

        return (
          aNumber - bNumber ||
          a.name.localeCompare(b.name, "pl", { sensitivity: "base" })
        );
      }),
    [groups],
  );

  async function loadData() {
    setLoading(true);

    try {
      const [schoolYearsResponse, facilitiesResponse, groupsResponse] =
        await Promise.all([
          fetch("/api/school-years", { cache: "no-store" }),
          fetch("/api/facilities", { cache: "no-store" }),
          fetch("/api/groups", { cache: "no-store" }),
        ]);

      if (
        !schoolYearsResponse.ok ||
        !facilitiesResponse.ok ||
        !groupsResponse.ok
      ) {
        throw new Error("Nie udało się pobrać danych.");
      }

      const schoolYearsData: SchoolYear[] = await schoolYearsResponse.json();
      const facilitiesData: Facility[] = await facilitiesResponse.json();
      const groupsData: Group[] = await groupsResponse.json();

      setSchoolYears(schoolYearsData);
      setFacilities(facilitiesData);
      setGroups(groupsData);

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
      setMessage("Nie udało się pobrać danych grup.");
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
      const response = await fetch(editingId ? `/api/groups/${editingId}` : "/api/groups", {
        method: editingId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...form,
          groupNumber: Number(form.groupNumber),
          childrenCount: Number(form.childrenCount),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message ?? "Nie udało się zapisać grupy.");
      }

      setMessageType("success");
      setMessage(editingId ? "Zmiany w grupie zostały zapisane." : "Grupa została zapisana.");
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
          : "Nie udało się zapisać grupy.",
      );
    } finally {
      setSaving(false);
    }
  }

  function handleEdit(group: Group) {
    setEditingId(group.id);
    setMessage("");
    setForm({
      schoolYearId: group.schoolYear.id,
      facilityId: group.facility?.id ?? "",
      groupNumber: group.groupNumber ? String(group.groupNumber) : "",
      name: group.name,
      ageGroup: group.ageGroup ?? "",
      room: group.room ?? "",
      childrenCount: String(group.childrenCount ?? 0),
      openTime: group.openTime,
      closeTime: group.closeTime,
      isActive: group.isActive,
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

  async function handleDelete(group: Group) {
    const confirmed = window.confirm(
      `Czy na pewno usunąć grupę „${group.name}”?`,
    );

    if (!confirmed) {
      return;
    }

    setDeletingId(group.id);
    setMessage("");

    try {
      const response = await fetch(`/api/groups/${group.id}`, {
        method: "DELETE",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message ?? "Nie udało się usunąć grupy.");
      }

      setMessageType("success");
      setMessage(data.message);
      await loadData();
    } catch (error) {
      setMessageType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Nie udało się usunąć grupy.",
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
          <h2>Grupy</h2>
          <p>
            Zdefiniuj grupy dzieci oraz ich podstawowe godziny funkcjonowania.
          </p>
        </div>
      </section>

      <div className="module-grid groups-module-grid">
        <form className="form-card" onSubmit={handleSubmit}>
          <div className="card-heading">
            <div className="card-icon">
              {editingId ? <Pencil size={19} /> : <Plus size={19} />}
            </div>
            <div>
              <h3>{editingId ? "Edytuj grupę" : "Dodaj grupę"}</h3>
              <p>{editingId ? "Zmień dane grupy i zapisz aktualizację." : "Uzupełnij dane organizacyjne grupy."}</p>
            </div>
          </div>

          <div className="form-stack">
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

            <label className="field">
              <span>Numer grupy</span>
              <input
                type="number"
                min="1"
                max="999"
                step="1"
                value={form.groupNumber}
                onChange={(event) => setForm((current) => ({ ...current, groupNumber: event.target.value }))}
                placeholder="1"
                required
              />
            </label>

            <label className="field">
              <span>Nazwa grupy</span>
              <input
                value={form.name}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                placeholder="Motylki"
                required
              />
            </label>

            <div className="form-two-columns">
              <label className="field">
                <span>Grupa wiekowa</span>
                <input
                  value={form.ageGroup}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      ageGroup: event.target.value,
                    }))
                  }
                  placeholder="5-6 lat"
                />
              </label>

              <label className="field">
                <span>Sala</span>
                <input
                  value={form.room}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      room: event.target.value,
                    }))
                  }
                  placeholder="Sala 4"
                />
              </label>
            </div>

            <label className="field">
              <span>Liczba dzieci</span>
              <input
                type="number"
                min="0"
                max="99"
                value={form.childrenCount}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    childrenCount: event.target.value,
                  }))
                }
                required
              />
            </label>

            <div className="form-two-columns">
              <label className="field">
                <span>Godzina otwarcia</span>
                <input
                  type="time"
                  value={form.openTime}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      openTime: event.target.value,
                    }))
                  }
                  required
                />
              </label>

              <label className="field">
                <span>Godzina zamknięcia</span>
                <input
                  type="time"
                  value={form.closeTime}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      closeTime: event.target.value,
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
                <strong>Grupa aktywna</strong>
                <span>Będzie uwzględniana podczas układania grafiku.</span>
              </div>
            </label>

            <div className="form-action-row">
              <button className="form-submit" type="submit" disabled={saving}>
                {saving ? "Zapisywanie..." : editingId ? "Zapisz zmiany" : "Zapisz grupę"}
              </button>
              {editingId && (
                <button className="cancel-edit-button" type="button" onClick={cancelEdit} disabled={saving}>
                  <X size={16} /> Anuluj edycję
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
              <Users size={19} />
            </div>
            <div>
              <h3>Lista grup</h3>
              <p>Grupy zapisane w bazie danych.</p>
            </div>
          </div>

          {loading ? (
            <div className="empty-state">Pobieranie danych...</div>
          ) : groups.length === 0 ? (
            <div className="empty-state">
              <strong>Brak grup</strong>
              <span>Dodaj pierwszą grupę za pomocą formularza.</span>
            </div>
          ) : (
            <div className="group-list">
              {sortedGroups.map((group) => (
                <article className="group-row" key={group.id}>
                  <div className="group-symbol">
                    <Users size={20} />
                  </div>

                  <div className="group-main">
                    <div className="group-title">
                      <strong>{group.groupNumber ? `${group.groupNumber}. ${group.name}` : group.name}</strong>

                      {group.isActive && (
                        <span className="active-badge">
                          <CheckCircle2 size={13} />
                          Aktywna
                        </span>
                      )}
                    </div>

                    <div className="group-meta">
                      <span>{group.facility?.name ?? "Brak placówki"}</span>
                      <span>{group.schoolYear.name}</span>

                      {group.ageGroup && (
                        <span>{group.ageGroup}</span>
                      )}

                      <span>
                        <Users size={13} />
                        {group.childrenCount} dzieci
                      </span>

                      {group.room && (
                        <span>
                          <DoorOpen size={13} />
                          {group.room}
                        </span>
                      )}

                      <span>
                        <Clock3 size={13} />
                        {group.openTime} - {group.closeTime}
                      </span>
                    </div>
                  </div>

                  <div className="teacher-actions">
                    <button type="button" className="edit-button" onClick={() => handleEdit(group)}>
                      <Pencil size={16} /> Edytuj
                    </button>
                    <button type="button" className="delete-button" disabled={deletingId === group.id} onClick={() => void handleDelete(group)}>
                      <Trash2 size={16} />
                      {deletingId === group.id ? "Usuwanie..." : "Usuń"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
