"use client";
import { useCallback, useEffect, useState } from "react";
import { api, errorMessage } from "@/lib/http";
import { STATUSES } from "@/lib/seed.mjs";
import { Contact, Member, Named } from "@/lib/types";
type Filter = {
  statuses?: string[];
  labels?: string[];
  groupIds?: string[];
  assigneeIds?: string[];
  saved?: string;
  recentChats?: boolean;
};
type Form = {
  id?: string;
  name: string;
  phone: string;
  company: string;
  email: string;
  status: string;
  saved: boolean;
  assigneeId: string;
  labelIds: string[];
};
const empty: Form = {
  name: "",
  phone: "",
  company: "",
  email: "",
  status: "Fresh AI",
  saved: false,
  assigneeId: "",
  labelIds: [],
};
export default function Contacts() {
  const [data, setData] = useState<{ contacts: Contact[]; total: number }>({
      contacts: [],
      total: 0,
    }),
    [labels, setLabels] = useState<Named[]>([]),
    [groups, setGroups] = useState<Named[]>([]),
    [team, setTeam] = useState<Member[]>([]);
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState<Filter>({}),
    [page, setPage] = useState(1),
    [form, setForm] = useState<Form | null>(null),
    [error, setError] = useState(""),
    [formError, setFormError] = useState(""),
    [busy, setBusy] = useState(false),
    [revision, setRevision] = useState(0),
    [note, setNote] = useState(""),
    [notes, setNotes] = useState<{ id: string; note: string }[]>([]);
  const refresh = () => setRevision((n) => n + 1);
  const formId = form?.id;
  useEffect(() => {
    setNote("");
    setNotes([]);
    if (!formId) return;
    const c = new AbortController();
    api<{ followUps: { id: string; note: string }[] }>(
      `/api/contacts/${formId}`,
      { signal: c.signal },
    )
      .then((d) => setNotes(d.followUps))
      .catch((e) => {
        if (!c.signal.aborted) setFormError(errorMessage(e));
      });
    return () => c.abort();
  }, [formId]);
  async function addNote() {
    if (!formId || !note.trim() || busy) return;
    setBusy(true);
    setFormError("");
    try {
      await api("/api/followups", {
        method: "POST",
        body: JSON.stringify({ contactId: formId, note, mode: "Note" }),
      });
      const data = await api<{ followUps: { id: string; note: string }[] }>(
        `/api/contacts/${formId}`,
      );
      setNotes(data.followUps);
      setNote("");
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const load = useCallback(
    (signal?: AbortSignal) =>
      api<{ contacts: Contact[]; total: number }>(
        `/api/contacts?q=${encodeURIComponent(query)}&f=${encodeURIComponent(JSON.stringify(filter))}&page=${page}&pageSize=100`,
        { signal },
      ).then(setData),
    [query, filter, page],
  );
  useEffect(() => {
    const c = new AbortController();
    load(c.signal).catch((e) => {
      if (!c.signal.aborted) setError(errorMessage(e));
    });
    return () => c.abort();
  }, [load, revision]);
  useEffect(() => {
    Promise.all([
      api<Named[]>("/api/labels"),
      api<Named[]>("/api/groups"),
      api<Member[]>("/api/team"),
    ])
      .then(([l, g, t]) => {
        setLabels(l);
        setGroups(g);
        setTeam(t.filter((m) => m.active));
      })
      .catch((e) => setError(errorMessage(e)));
  }, []);
  const apply = (patch: Filter) => {
    setFilter((f) => ({ ...f, ...patch }));
    setPage(1);
  };
  const chip = (
    label: string,
    testid: string,
    active: boolean,
    click: () => void,
  ) => (
    <button
      key={testid}
      className={`chip ${active ? "active" : ""}`}
      data-testid={testid}
      onClick={click}
    >
      {label}
    </button>
  );
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form || busy) return;
    setBusy(true);
    setFormError("");
    try {
      const { id, ...input } = form;
      await api(id ? `/api/contacts/${id}` : "/api/contacts", {
        method: id ? "PATCH" : "POST",
        body: JSON.stringify({
          ...input,
          assigneeId: input.assigneeId || null,
        }),
      });
      setForm(null);
      refresh();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function remove(id: string) {
    if (busy) return;
    setBusy(true);
    try {
      await api(`/api/contacts/${id}`, { method: "DELETE" });
      refresh();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function exportCsv() {
    setBusy(true);
    try {
      let all: Contact[] = [];
      let p = 1,
        total = 0;
      do {
        const result = await api<{ contacts: Contact[]; total: number }>(
          `/api/contacts?q=${encodeURIComponent(query)}&f=${encodeURIComponent(JSON.stringify(filter))}&page=${p++}&pageSize=200`,
        );
        all = all.concat(result.contacts);
        total = result.total;
        if (!result.contacts.length) break;
      } while (all.length < total);
      const escape = (value: string) =>
        '"' +
        (/^[=+\-@\t\r]/.test(value) ? "'" + value : value).replaceAll(
          '"',
          '""',
        ) +
        '"';
      const csv = [
        ["Name", "Phone", "Company"],
        ...all.map((c) => [c.name, c.phone, c.company || ""]),
      ]
        .map((row) => row.map(escape).join(","))
        .join("\r\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "arceus-contacts.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Contacts</h1>
          <div className="page-sub">{data.total} contacts matched</div>
        </div>
        <div className="toolbar">
          <button
            data-testid="add-contact-btn"
            onClick={() => {
              setForm({ ...empty });
              setFormError("");
            }}
          >
            Add Contact
          </button>
          <button
            className="btn-secondary"
            data-testid="export-csv"
            onClick={exportCsv}
            disabled={busy}
          >
            Export CSV
          </button>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="card">
        <input
          aria-label="Search contacts"
          data-testid="contact-search"
          placeholder="Search name, phone or company…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
        />
        <div className="chips-wrap" style={{ marginTop: 15 }}>
          {chip(
            "Recent chats",
            "filter-recent-chats",
            !!filter.recentChats,
            () => apply({ recentChats: !filter.recentChats }),
          )}
          {chip(
            "Contacts",
            "filter-contacts-chip",
            filter.saved === "saved",
            () => apply({ saved: "saved" }),
          )}
          {chip(
            "Unsaved",
            "filter-unsaved-chip",
            filter.saved === "unsaved",
            () => apply({ saved: "unsaved" }),
          )}
          {Object.keys(filter).length > 0 && (
            <button
              className="chip"
              data-testid="clear-filters"
              onClick={() => {
                setFilter({});
                setPage(1);
              }}
            >
              Clear filters
            </button>
          )}
        </div>
        <div className="chips-wrap">
          {STATUSES.map((s: string) =>
            chip(s, `filter-status-${s}`, !!filter.statuses?.includes(s), () =>
              apply({ statuses: [s] }),
            ),
          )}
        </div>
        <div className="chips-wrap">
          {labels.map((l) =>
            chip(
              l.name,
              `filter-label-${l.name}`,
              !!filter.labels?.includes(l.id),
              () => apply({ labels: [l.id] }),
            ),
          )}
          {groups.map((g) =>
            chip(
              g.name,
              `filter-group-${g.name}`,
              !!filter.groupIds?.includes(g.id),
              () => apply({ groupIds: [g.id] }),
            ),
          )}
        </div>
        <div className="chips-wrap">
          {team.map((m) =>
            chip(
              m.name,
              `filter-assignee-${m.name}`,
              !!filter.assigneeIds?.includes(m.id),
              () => apply({ assigneeIds: [m.id] }),
            ),
          )}
        </div>
      </div>
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Phone</th>
              <th>Status</th>
              <th>Labels</th>
              <th>Assignee</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {data.contacts.map((c) => (
              <tr key={c.id} data-testid="contact-row">
                <td>
                  {c.name}
                  <br />
                  <small>{c.company}</small>
                </td>
                <td>{c.phone}</td>
                <td>{c.status}</td>
                <td>{c.labels.map((l) => l.name).join(", ")}</td>
                <td data-testid={`assignee-cell-${c.name}`}>
                  {c.assignee?.name || "Unassigned"}
                </td>
                <td>
                  <button
                    aria-label={`edit-${c.name}`}
                    onClick={() => {
                      setForm({
                        id: c.id,
                        name: c.name,
                        phone: c.phone,
                        company: c.company || "",
                        email: c.email || "",
                        status: c.status,
                        saved: c.saved,
                        assigneeId: c.assigneeId || "",
                        labelIds: c.labels.map((l) => l.id),
                      });
                      setFormError("");
                    }}
                  >
                    Edit
                  </button>
                  <button
                    disabled={busy}
                    aria-label={`delete-${c.name}`}
                    onClick={() => remove(c.id)}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data.contacts.length && (
          <p className="empty">No matching contacts.</p>
        )}
        <div className="toolbar" style={{ marginTop: 15 }}>
          <button disabled={page === 1} onClick={() => setPage((n) => n - 1)}>
            Previous
          </button>
          <span>Page {page}</span>
          <button
            disabled={page * 100 >= data.total}
            onClick={() => setPage((n) => n + 1)}
          >
            Next
          </button>
        </div>
      </div>
      {form && (
        <div className="modal" role="dialog" aria-label="Contact editor">
          <form onSubmit={save}>
            <div className="toolbar">
              <h3>{form.id ? "Edit contact" : "Add Contact"}</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setForm(null)}
              >
                ✕
              </button>
            </div>
            {formError && (
              <p role="alert" data-testid="form-error">
                {formError}
              </p>
            )}
            {(["name", "phone", "company", "email"] as const).map((key) => (
              <label key={key}>
                {key}
                <input
                  required={key === "name" || key === "phone"}
                  data-testid={`input-${key}`}
                  value={form[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                />
              </label>
            ))}
            <label>
              Status
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                {STATUSES.map((s: string) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Assignee
              <select
                data-testid="input-assignee"
                value={form.assigneeId}
                onChange={(e) =>
                  setForm({ ...form, assigneeId: e.target.value })
                }
              >
                <option value="">Unassigned</option>
                {team.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="inline">
              <input
                type="checkbox"
                checked={form.saved}
                onChange={(e) => setForm({ ...form, saved: e.target.checked })}
              />
              Saved contact
            </label>
            <div className="chips-wrap">
              {labels.map((l) => (
                <button
                  type="button"
                  className={`chip ${form.labelIds.includes(l.id) ? "active" : ""}`}
                  key={l.id}
                  data-testid={`form-label-${l.name}`}
                  onClick={() =>
                    setForm({
                      ...form,
                      labelIds: form.labelIds.includes(l.id)
                        ? form.labelIds.filter((id) => id !== l.id)
                        : [...form.labelIds, l.id],
                    })
                  }
                >
                  {l.name}
                </button>
              ))}
            </div>
            <section hidden={!form.id}>
              <h3>Follow-up notes</h3>
              <div data-testid="followup-list">
                {notes.map((n) => (
                  <p key={n.id}>{n.note}</p>
                ))}
              </div>
              <label>
                Add note
                <textarea
                  data-testid="followup-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
              <button
                type="button"
                data-testid="followup-add"
                disabled={busy || !note.trim()}
                onClick={addNote}
              >
                Add note
              </button>
            </section>
            <button data-testid="save-contact" disabled={busy}>
              Save contact
            </button>
          </form>
        </div>
      )}
    </>
  );
}
