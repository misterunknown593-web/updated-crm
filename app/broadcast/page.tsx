"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, errorMessage } from "@/lib/http";
import { STATUSES } from "@/lib/seed.mjs";
import { Contact } from "@/lib/types";
type Template = { id: string; name: string; body: string };
export default function Broadcast() {
  const router = useRouter();
  const [step, setStep] = useState(1),
    [templates, setTemplates] = useState<Template[]>([]),
    [status, setStatus] = useState(""),
    [recipients, setRecipients] = useState<Contact[]>([]),
    [total, setTotal] = useState(0),
    [message, setMessage] = useState(""),
    [name, setName] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [provider, setProvider] = useState("");
  useEffect(() => {
    Promise.all([
      api<Template[]>("/api/templates"),
      api<{ mode: string }>("/api/whatsapp/config"),
    ])
      .then(([t, w]) => {
        setTemplates(t);
        setProvider(w.mode);
      })
      .catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(() => {
    const c = new AbortController();
    api<{ contacts: Contact[]; total: number }>(
      `/api/contacts?pageSize=200&f=${encodeURIComponent(JSON.stringify(status ? { statuses: [status] } : {}))}`,
      { signal: c.signal },
    )
      .then((d) => {
        setRecipients(d.contacts);
        setTotal(d.total);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(errorMessage(e));
      });
    return () => c.abort();
  }, [status]);
  async function send() {
    if (busy) return;
    setBusy(true);
    setError("");
    let createdId: string | undefined;
    try {
      const c = await api<{ id: string }>("/api/campaigns", {
        method: "POST",
        body: JSON.stringify({
          name,
          message,
          contactIds: recipients.map((c) => c.id),
        }),
      });
      createdId = c.id;
      await api(`/api/campaigns/${c.id}/run`, { method: "POST", body: "{}" });
      router.push(`/campaigns/${c.id}`);
    } catch (e) {
      setError(
        `${errorMessage(e)}${createdId ? `. Campaign ${createdId} was created; check Campaigns before sending again.` : ""}`,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h1>Broadcast</h1>
      <p className="page-sub">
        Review recipients and content before creating a campaign. Only send to
        opted-in recipients.
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="toolbar">
        {[1, 2, 3, 4].map((n) => (
          <span
            className={`chip ${step === n ? "active" : ""}`}
            key={n}
            data-testid={`wizard-step-${n}`}
          >
            {n} · {["Provider", "Recipients", "Message", "Review"][n - 1]}
          </span>
        ))}
      </div>
      <div className="card" data-testid={`wizard-step-${step}-panel`}>
        {step === 1 && (
          <>
            <h3>1. Sending provider</h3>
            <p data-testid="number-card">Provider: {provider || "Loading…"}</p>
            <p>
              {provider === "demo"
                ? "Demo simulation: no messages will be sent."
                : "Real gateway selected. Sending must also be enabled on the server."}
            </p>
            <button
              disabled={!provider}
              data-testid="bc-next-number"
              onClick={() => setStep(2)}
            >
              Choose recipients
            </button>
          </>
        )}
        {step === 2 && (
          <>
            <h3>2. Choose recipients</h3>
            <label>
              Lead status
              <select
                data-testid="broadcast-status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">All statuses</option>
                {STATUSES.map((s: string) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <p>
              <strong data-testid="bc-count">{total}</strong> contacts matched
            </p>
            {total > 200 && (
              <p role="alert">
                Narrow your selection to at most 200 recipients.
              </p>
            )}
            <div className="toolbar">
              <button onClick={() => setStep(1)}>Back</button>
              <button
                data-testid="select-leads-btn"
                disabled={!total || total > 200}
                onClick={() => setStep(3)}
              >
                Select {total} Leads
              </button>
            </div>
          </>
        )}
        {step === 3 && (
          <>
            <h3>3. Write message</h3>
            <div className="toolbar">
              {templates.map((t) => (
                <button
                  className="chip"
                  key={t.id}
                  data-testid={`template-card-${t.name}`}
                  onClick={() => setMessage(t.body)}
                >
                  {t.name}
                </button>
              ))}
            </div>
            <label>
              Message
              <textarea
                data-testid="bc-message"
                value={message}
                maxLength={4000}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
            <div className="toolbar">
              {["name", "phone", "company"].map((key) => (
                <button
                  className="chip"
                  key={key}
                  onClick={() => setMessage((m) => m + `{{${key}}}`)}
                >{`{{${key}}}`}</button>
              ))}
            </div>
            <p data-testid="bc-preview">
              {message.replace(
                /\{\{(name|phone|company)\}\}/g,
                (_, key: "name" | "phone" | "company") =>
                  recipients[0]?.[key] || "",
              )}
            </p>
            <div className="toolbar">
              <button onClick={() => setStep(2)}>Back</button>
              <button
                disabled={!message.trim()}
                data-testid="template-next"
                onClick={() => setStep(4)}
              >
                Review
              </button>
            </div>
          </>
        )}
        {step === 4 && (
          <>
            <h3>4. Review and confirm</h3>
            <p data-testid="confirm-recipients">
              {total} leads ·{" "}
              {provider === "demo" ? "Simulated delivery" : "Real delivery"}
            </p>
            <p>{message}</p>
            <label>
              Campaign name
              <input
                data-testid="bc-campaign-name"
                value={name}
                maxLength={120}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <div className="toolbar" style={{ marginTop: 16 }}>
              <button disabled={busy} onClick={() => setStep(3)}>
                Back
              </button>
              <button
                disabled={busy || !name.trim()}
                data-testid="confirm-send"
                onClick={send}
              >
                {busy
                  ? "Sending…"
                  : provider === "demo"
                    ? "Run simulation"
                    : "Confirm send"}
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
