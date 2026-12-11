"use client";

import { useEffect, useState } from "react";

type Label = { id: string; name: string; color: string };
type Group = { id: string; name: string };
type Member = { id: string; name: string; email: string; role: string; active: boolean; note: string | null; passwordHash: string | null };
type WaConfig = {
  mode: string;
  evolutionUrl: string | null;
  evolutionKey: string | null;
  evolutionInstance: string | null;
  openwaUrl: string | null;
  openwaKey: string | null;
  openwaSession: string | null;
};
type WaStatus = { mode: string; connected: boolean; state: string; detail: string };
type AiProviderCfgFull = { model: string | null; baseUrl: string | null; enabled: boolean; keySet: boolean };
type AiProviderFull = {
  id: string;
  label: string;
  style: string;
  defaultModel: string;
  models: string[];
  baseUrl: string;
  keyHint: string;
  note: string;
  cfg: AiProviderCfgFull;
};
type AiTestResult = { ok: boolean; latencyMs?: number; error?: string | null };

const COLORS = ["#e74c3c", "#f39c12", "#8e44ad", "#3498db", "#27ae60", "#16a085", "#e67e22", "#2c3e50"];

export default function SettingsPage() {
  const [labels, setLabels] = useState<Label[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [team, setTeam] = useState<Member[]>([]);
  const [newLabel, setNewLabel] = useState("");
  const [newColor, setNewColor] = useState(COLORS[3]);
  const [newGroup, setNewGroup] = useState("");
  const [msg, setMsg] = useState("");
  const [seeding, setSeeding] = useState(false);
  const [waCfg, setWaCfg] = useState<WaConfig | null>(null);
  const [waStatus, setWaStatus] = useState<WaStatus | null>(null);
  const [waQr, setWaQr] = useState<{ qr: string | null; message: string } | null>(null);
  const [waSaveMsg, setWaSaveMsg] = useState("");
  const [waTestPhone, setWaTestPhone] = useState("");
  const [waTestResult, setWaTestResult] = useState("");
  const [waBusy, setWaBusy] = useState("");
  const [aiProviders, setAiProviders] = useState<AiProviderFull[] | null>(null);
  const [aiSaveMsg, setAiSaveMsg] = useState("");
  const [aiBusy, setAiBusy] = useState(""); // "save" ya provider id (test chal raha hai)
  const [aiTest, setAiTest] = useState<Record<string, AiTestResult>>({});

  const loadAi = () => {
    fetch("/api/ai/config")
      .then((r) => r.json())
      .then((d) => setAiProviders(d.providers))
      .catch(() => {});
  };

  useEffect(() => {
    loadAi();
  }, []);

  const patchAi = (id: string, patch: Partial<AiProviderCfgFull>) => {
    setAiProviders((prev) => prev?.map((p) => (p.id === id ? { ...p, cfg: { ...p.cfg, ...patch } } : p)) ?? null);
  };

  const saveAi = async () => {
    if (!aiProviders) return;
    setAiBusy("save");
    setAiSaveMsg("");
    const body: Record<string, AiProviderCfgFull> = {};
    for (const p of aiProviders) body[p.id] = p.cfg;
    const res = await fetch("/api/ai/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const d = await res.json();
    setAiBusy("");
    if (!res.ok) {
      setAiSaveMsg(d.error || "Save failed");
      return;
    }
    setAiProviders(d.providers);
    setAiSaveMsg("✓ Saved — AI Scraper ab in providers se leads banayega");
  };

  const testAi = async (id: string) => {
    setAiBusy(id);
    setAiTest((prev) => ({ ...prev, [id]: { ok: false, error: null } }));
    const res = await fetch("/api/ai/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: id }),
    });
    const d = await res.json();
    setAiBusy("");
    setAiTest((prev) => ({ ...prev, [id]: { ok: !!d.ok, latencyMs: d.latencyMs, error: d.error } }));
  };

  const loadWa = () => {
    fetch("/api/whatsapp/config").then((r) => r.json()).then(setWaCfg).catch(() => {});
  };

  const saveWa = async () => {
    if (!waCfg) return;
    setWaBusy("save");
    setWaSaveMsg("");
    const res = await fetch("/api/whatsapp/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: waCfg.mode,
        evolutionUrl: waCfg.evolutionUrl,
        evolutionKey: waCfg.evolutionKey,
        evolutionInstance: waCfg.evolutionInstance,
        openwaUrl: waCfg.openwaUrl,
        openwaKey: waCfg.openwaKey,
        openwaSession: waCfg.openwaSession,
      }),
    });
    const d = await res.json();
    setWaBusy("");
    if (!res.ok) {
      setWaSaveMsg(d.error || "Save failed");
      return;
    }
    setWaCfg(d);
    setWaSaveMsg("✓ Saved — broadcasts ab isi provider se jayengi");
  };

  const checkWaStatus = async () => {
    setWaBusy("status");
    setWaStatus(null);
    const res = await fetch("/api/whatsapp/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    const d = await res.json();
    setWaBusy("");
    setWaStatus(d);
  };

  const connectWa = async () => {
    setWaBusy("connect");
    setWaQr(null);
    const res = await fetch("/api/whatsapp/connect", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    const d = await res.json();
    setWaBusy("");
    setWaQr({ qr: d.qr, message: d.message || d.state });
  };

  const sendWaTest = async () => {
    setWaBusy("test");
    setWaTestResult("Sending…");
    const res = await fetch("/api/whatsapp/test-send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: waTestPhone }),
    });
    const d = await res.json();
    setWaBusy("");
    setWaTestResult(d.ok ? `✓ Sent${d.id ? ` (id: ${d.id})` : ""}${d.simulated ? " — simulated (demo mode)" : ""}` : `✕ ${d.error || d.detail || "send failed"}`);
  };

  const load = () => {
    fetch("/api/labels").then((r) => r.json()).then(setLabels).catch(() => {});
    fetch("/api/groups").then((r) => r.json()).then(setGroups).catch(() => {});
    fetch("/api/team").then((r) => r.json()).then(setTeam).catch(() => {});
    loadWa();
  };

  useEffect(() => {
    load();
  }, []);

  const addLabel = async () => {
    if (!newLabel.trim()) return;
    const res = await fetch("/api/labels", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newLabel, color: newColor }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setMsg(d.error || "Could not add label");
      return;
    }
    setNewLabel("");
    setMsg("");
    load();
  };

  const deleteLabel = async (id: string) => {
    await fetch(`/api/labels/${id}`, { method: "DELETE" });
    load();
  };

  const addGroup = async () => {
    if (!newGroup.trim()) return;
    const res = await fetch("/api/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newGroup }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setMsg(d.error || "Could not add group");
      return;
    }
    setNewGroup("");
    setMsg("");
    load();
  };

  const deleteGroup = async (id: string) => {
    await fetch(`/api/groups/${id}`, { method: "DELETE" });
    load();
  };

  const reseed = async () => {
    setSeeding(true);
    const res = await fetch("/api/admin/seed", { method: "POST" });
    const j = await res.json().catch(() => ({}));
    setSeeding(false);
    setMsg(
      j?.skipped
        ? "Seed skipped — DB mein real imported data hai, protect ho gaya (wipe ke liye seed.mjs --force use karo)."
        : "Demo data restored."
    );
    load();
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <div className="page-sub">Labels, data aur app setup</div>
        </div>
      </div>

      <div className="two-col">
        <div className="card">
          <h3>Label categories</h3>
          <div className="chips-wrap" style={{ marginBottom: 12 }} data-testid="settings-labels">
            {labels.map((l) => (
              <span key={l.id} className="chip">
                <span className="chip-dot" style={{ background: l.color }} />
                {l.name}
                <button className="icon-btn" style={{ padding: "0 2px", fontSize: 12 }} onClick={() => deleteLabel(l.id)} aria-label={`delete-label-${l.name}`}>
                  ✕
                </button>
              </span>
            ))}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <input className="input" placeholder="New label name…" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} data-testid="new-label-input" />
            <select className="select" style={{ width: 70 }} value={newColor} onChange={(e) => setNewColor(e.target.value)}>
              {COLORS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button className="btn" onClick={addLabel} data-testid="add-label-btn">
              Add
            </button>
          </div>
          {msg && <div className="page-sub" style={{ marginTop: 10 }} data-testid="settings-msg">{msg}</div>}
        </div>

        <div className="card">
          <h3>Groups</h3>
          <div className="chips-wrap" style={{ marginBottom: 12 }} data-testid="settings-groups">
            {groups.map((g) => (
              <span key={g.id} className="chip">
                👥 {g.name}
                <button className="icon-btn" style={{ padding: "0 2px", fontSize: 12 }} onClick={() => deleteGroup(g.id)} aria-label={`delete-group-${g.name}`}>
                  ✕
                </button>
              </span>
            ))}
            {groups.length === 0 && <span className="page-sub">No groups yet.</span>}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <input className="input" placeholder="New group name…" value={newGroup} onChange={(e) => setNewGroup(e.target.value)} data-testid="new-group-input" />
            <button className="btn" onClick={addGroup} data-testid="add-group-btn">
              Add
            </button>
          </div>
        </div>

        <div className="card">
          <h3>Demo data</h3>
          <p className="page-sub" style={{ marginTop: 0 }}>
            Demo dataset (60 contacts) sirf khali DB pe seed hota hai — agar DB mein real imported data hai to ye button use wipe NAHI karega (data
            protection on). Explicit demo reset chahiye to: node prisma/seed.mjs --force
          </p>
          <button className="btn btn-secondary" onClick={reseed} disabled={seeding} data-testid="reseed-btn">
            {seeding ? "Restoring…" : "♻ Reset demo data"}
          </button>
        </div>
      </div>

      <div className="card" style={{ marginTop: 14 }} data-testid="settings-team">
        <h3>Team (Arceus India workspace)</h3>
        <p className="page-sub" style={{ marginTop: 0 }}>
          Live workspace wahi team jo leads assign hoti hai — MANAGER (admin) + CALLERs. Password scrypt hash ke roop mein store hota hai, plain text nahi.
        </p>
        <div style={{ overflowX: "auto" }}>
          <table data-testid="team-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Password</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {team.map((m) => (
                <tr key={m.id} data-testid={`team-row-${m.name}`}>
                  <td style={{ fontWeight: 600 }}>{m.name}</td>
                  <td>{m.email}</td>
                  <td>
                    <span className={`pill`} style={{ background: m.role === "MANAGER" ? "#6d28d91a" : "#128c7e1a", color: m.role === "MANAGER" ? "#6d28d9" : "#128c7e" }}>
                      {m.role}
                    </span>
                  </td>
                  <td>{m.passwordHash ? "set" : "not set"}</td>
                  <td>
                    <span className={m.active ? "badge-saved" : "badge-unsaved"}>{m.active ? "Active" : "Inactive"}</span>
                    {m.note ? <div className="page-sub" style={{ fontSize: 11.5 }}>{m.note}</div> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card" style={{ marginTop: 14 }} data-testid="wa-card">
        <h3>WhatsApp Integration — Evolution API / OpenWA gateway</h3>
        <p className="page-sub" style={{ marginTop: 0 }}>
          Real sending ke liye self-hosted gateway chahiye: <strong>Evolution API</strong> (docker :8080, `apikey` header) ya{" "}
          <strong>OpenWA</strong> (REST gateway :2785, `X-API-Key`). Demo mode (default) mein sends simulate hote hain aur har recipient ke saath{" "}
          <strong>wa.me click-to-chat link</strong> bhi banta hai. Note: unofficial WhatsApp gateways mein ban risk hota hai — dedicated number use karo.
        </p>
        {waCfg && (
          <>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 12 }}>
              <select
                className="select"
                style={{ width: 260 }}
                value={waCfg.mode}
                onChange={(e) => setWaCfg({ ...waCfg, mode: e.target.value })}
                data-testid="wa-mode-select"
              >
                <option value="demo">Demo simulation (default)</option>
                <option value="evolution">Evolution API</option>
                <option value="openwa">OpenWA gateway</option>
              </select>
              <button className="btn btn-secondary" onClick={saveWa} disabled={waBusy === "save"} data-testid="wa-save-btn">
                {waBusy === "save" ? "Saving…" : "💾 Save config"}
              </button>
              <button className="btn btn-secondary" onClick={checkWaStatus} disabled={waBusy === "status"} data-testid="wa-status-btn">
                {waBusy === "status" ? "Checking…" : "🔌 Check connection"}
              </button>
              {waCfg.mode !== "demo" && (
                <button className="btn btn-secondary" onClick={connectWa} disabled={waBusy === "connect"} data-testid="wa-connect-btn">
                  {waBusy === "connect" ? "Connecting…" : "📷 Connect / QR"}
                </button>
              )}
              {waStatus && (
                <span
                  className="pill"
                  style={{
                    background: waStatus.connected ? "#128c7e1a" : "#e74c3c1a",
                    color: waStatus.connected ? "#128c7e" : "#e74c3c",
                  }}
                  data-testid="wa-status-badge"
                  title={waStatus.detail}
                >
                  {waStatus.connected ? "● Connected" : `● ${waStatus.state}`}
                </span>
              )}
            </div>
            {waSaveMsg && (
              <div className="page-sub" style={{ marginTop: 8 }} data-testid="wa-save-msg">
                {waSaveMsg}
              </div>
            )}

            {waCfg.mode === "evolution" && (
              <div style={{ display: "grid", gap: 8, marginTop: 12, maxWidth: 520 }}>
                <input className="input" placeholder="Evolution API URL — e.g. http://localhost:8080" value={waCfg.evolutionUrl || ""} onChange={(e) => setWaCfg({ ...waCfg, evolutionUrl: e.target.value })} data-testid="wa-evo-url" />
                <input className="input" placeholder="API key (GLOBAL_API_KEY)" type="password" value={waCfg.evolutionKey || ""} onChange={(e) => setWaCfg({ ...waCfg, evolutionKey: e.target.value })} data-testid="wa-evo-key" />
                <input className="input" placeholder="Instance name — e.g. arceus-crm" value={waCfg.evolutionInstance || ""} onChange={(e) => setWaCfg({ ...waCfg, evolutionInstance: e.target.value })} data-testid="wa-evo-instance" />
              </div>
            )}
            {waCfg.mode === "openwa" && (
              <div style={{ display: "grid", gap: 8, marginTop: 12, maxWidth: 520 }}>
                <input className="input" placeholder="OpenWA gateway URL — e.g. http://localhost:2785" value={waCfg.openwaUrl || ""} onChange={(e) => setWaCfg({ ...waCfg, openwaUrl: e.target.value })} data-testid="wa-openwa-url" />
                <input className="input" placeholder="API key (data/.api-key)" type="password" value={waCfg.openwaKey || ""} onChange={(e) => setWaCfg({ ...waCfg, openwaKey: e.target.value })} data-testid="wa-openwa-key" />
                <input className="input" placeholder="Session name — e.g. arceus-crm" value={waCfg.openwaSession || ""} onChange={(e) => setWaCfg({ ...waCfg, openwaSession: e.target.value })} data-testid="wa-openwa-session" />
              </div>
            )}

            {waQr && (
              <div style={{ marginTop: 12, display: "flex", gap: 12, alignItems: "center" }}>
                {waQr.qr ? (
                  <img src={waQr.qr.startsWith("data:") ? waQr.qr : `data:image/png;base64,${waQr.qr}`} alt="WhatsApp QR" style={{ width: 160, height: 160, border: "1px solid var(--border)", borderRadius: 8 }} data-testid="wa-qr-img" />
                ) : null}
                <div className="page-sub" data-testid="wa-qr-msg">
                  {waQr.message}
                </div>
              </div>
            )}

            <div style={{ display: "flex", gap: 8, marginTop: 14, alignItems: "center", flexWrap: "wrap" }}>
              <input className="input" style={{ maxWidth: 220 }} placeholder="Test number — e.g. 91981234560" value={waTestPhone} onChange={(e) => setWaTestPhone(e.target.value)} data-testid="wa-test-phone" />
              <button className="btn" onClick={sendWaTest} disabled={waBusy === "test" || !waTestPhone.trim()} data-testid="wa-test-btn">
                {waBusy === "test" ? "Sending…" : "📤 Send test message"}
              </button>
              {waTestResult && (
                <span className="page-sub" data-testid="wa-test-result">
                  {waTestResult}
                </span>
              )}
            </div>
          </>
        )}
        <p className="page-sub" style={{ marginTop: 12 }}>
          Webhook (inbound replies) ke liye gateway mein URL set karo: <code>{`<crm-url>`}/api/whatsapp/webhook</code> — lead ka reply automatically
          contact ke follow-up timeline mein note ban jata hai.
        </p>
      </div>

      <div className="card" style={{ marginTop: 14 }} data-testid="ai-card">
        <h3>AI Providers — AI Scraper module</h3>
        <p className="page-sub" style={{ marginTop: 0 }}>
          Free-tier LLM API keys <strong>backend se</strong> set hoti hain — <code>node scripts/set-ai-keys.mjs set &lt;provider&gt; &lt;key&gt;</code>{" "}
          (SQLite mein save; frontend pe koi key input nahi, API responses mein key ka field hi nahi aata).{" "}
          <a href="/ai-scraper">🤖 AI Scraper</a> page se in keys se leads generate hoti hain. Koi <em>ek</em> provider bhi kaafi hai; Auto mode enabled
          providers ki fallback chain banata hai (pehla fail → agla try). <strong>Demo</strong> provider bina key ke offline sample leads deta hai.
        </p>
        {aiProviders && (
          <>
            <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
              {aiProviders.map((p) => (
                <div
                  key={p.id}
                  style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "10px 12px" }}
                  data-testid={`ai-row-${p.id}`}
                >
                  <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                    <label style={{ minWidth: 180 }}>
                      <input
                        type="checkbox"
                        data-testid={`ai-enabled-${p.id}`}
                        checked={p.cfg.enabled}
                        onChange={(e) => patchAi(p.id, { enabled: e.target.checked })}
                      />{" "}
                      <strong>{p.label}</strong>
                    </label>
                    {p.id !== "demo" && (
                      <>
                        <span
                          className="pill"
                          data-testid={`ai-keystate-${p.id}`}
                          style={{
                            background: p.cfg.keySet ? "rgba(39,174,96,.12)" : "rgba(231,76,60,.12)",
                            color: p.cfg.keySet ? "#27ae60" : "#e74c3c",
                            borderRadius: 999,
                            padding: "4px 12px",
                            fontSize: 12,
                            fontWeight: 600,
                          }}
                        >
                          {p.cfg.keySet ? "🔑 key set (backend)" : "key not set — backend se daalo"}
                        </span>
                        <select
                          className="select"
                          data-testid={`ai-model-${p.id}`}
                          value={p.cfg.model || p.defaultModel}
                          onChange={(e) => patchAi(p.id, { model: e.target.value === p.defaultModel ? null : e.target.value })}
                          style={{ maxWidth: 250 }}
                          title="Model — provider ke known models (default highlighted value null store hota hai)"
                        >
                          {(p.models.includes(p.cfg.model || p.defaultModel) ? p.models : [...p.models, p.cfg.model as string]).map((m) => (
                            <option key={m} value={m}>
                              {m}
                              {m === p.defaultModel ? " (default)" : ""}
                            </option>
                          ))}
                        </select>
                        <button
                          className="btn btn-sm btn-secondary"
                          data-testid={`ai-test-${p.id}`}
                          onClick={() => testAi(p.id)}
                          disabled={aiBusy === p.id || !p.cfg.keySet}
                          title={p.cfg.keySet ? "Chhota ping bhejta hai" : "Pehle backend se key set karo: node scripts/set-ai-keys.mjs set " + p.id + " <key>"}
                        >
                          {aiBusy === p.id ? "Testing…" : "🧪 Test"}
                        </button>
                      </>
                    )}
                    <span className="page-sub">{p.note}</span>
                  </div>
                  {aiTest[p.id] && (
                    <div
                      className="page-sub"
                      style={{ marginTop: 6, color: aiTest[p.id].ok ? "#27ae60" : "#e74c3c" }}
                      data-testid={`ai-test-res-${p.id}`}
                    >
                      {aiTest[p.id].ok
                        ? `✓ OK — ${aiTest[p.id].latencyMs}ms`
                        : `✗ ${aiTest[p.id].error || "test failed"}`}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div style={{ marginTop: 12, display: "flex", gap: 10, alignItems: "center" }}>
              <button className="btn" onClick={saveAi} disabled={aiBusy === "save"} data-testid="ai-save-btn">
                {aiBusy === "save" ? "Saving…" : "💾 Save AI config"}
              </button>
              {aiSaveMsg && (
                <span className="page-sub" data-testid="ai-save-msg">
                  {aiSaveMsg}
                </span>
              )}
            </div>
          </>
        )}
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <h3>Install as app (PWA)</h3>
        <p className="page-sub" style={{ marginTop: 0 }}>
          Arceus CRM ek PWA hai — browser ke menu se <strong>Install app</strong> / <strong>Add to Home Screen</strong> choose karo, phone mein
          apne app jaise chalega, offline bhi khulega (last visited pages cached rehte hain).
        </p>
      </div>
    </div>
  );
}
