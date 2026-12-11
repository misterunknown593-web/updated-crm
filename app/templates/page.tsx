"use client";
import { useCallback, useEffect, useState } from "react";
import { api, errorMessage } from "@/lib/http";
type Template = { id?: string; name: string; category: string; body: string };
export default function Templates() {
  const [rows, setRows] = useState<Template[]>([]),
    [form, setForm] = useState<Template | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const load = useCallback(
    () => api<Template[]>("/api/templates").then(setRows),
    [],
  );
  useEffect(() => {
    load().catch((e) => setError(errorMessage(e)));
  }, [load]);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-head">
        <h1>Templates</h1>
        <button
          data-testid="add-template-btn"
          onClick={() => setForm({ name: "", category: "Sales", body: "" })}
        >
          Add template
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="grid">
        {rows.map((t) => (
          <article className="card" data-testid="template-card" key={t.id}>
            <h3>{t.name}</h3>
            <p>{t.body}</p>
            <div className="toolbar">
              <button
                data-testid={`edit-template-${t.name}`}
                onClick={() => setForm(t)}
              >
                Edit
              </button>
              <button
                disabled={busy}
                data-testid={`delete-template-${t.name}`}
                onClick={() =>
                  run(async () => {
                    await api(`/api/templates/${t.id}`, { method: "DELETE" });
                    await load();
                  })
                }
              >
                Delete
              </button>
            </div>
          </article>
        ))}
      </div>
      {form && (
        <div className="modal" role="dialog" aria-label="Template editor">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                const { id, ...data } = form;
                await api(id ? `/api/templates/${id}` : "/api/templates", {
                  method: id ? "PATCH" : "POST",
                  body: JSON.stringify(data),
                });
                setForm(null);
                await load();
              });
            }}
          >
            <h3>Template</h3>
            <label>
              Name
              <input
                required
                data-testid="template-name-input"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
            <label>
              Category
              <select
                data-testid="template-category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                <option>Sales</option>
                <option>Onboarding</option>
              </select>
            </label>
            <label>
              Message
              <textarea
                required
                data-testid="template-body-input"
                value={form.body}
                onChange={(e) => setForm({ ...form, body: e.target.value })}
              />
            </label>
            <div className="toolbar">
              {["name", "company", "phone"].map((key) => (
                <button
                  type="button"
                  data-testid={`template-var-${key}`}
                  key={key}
                  onClick={() =>
                    setForm({ ...form, body: form.body + `{{${key}}}` })
                  }
                >{`{{${key}}}`}</button>
              ))}
            </div>
            <button disabled={busy} data-testid="save-template">
              Save
            </button>
            <button type="button" onClick={() => setForm(null)}>
              Cancel
            </button>
            {error && <p role="alert">{error}</p>}
          </form>
        </div>
      )}
    </>
  );
}
