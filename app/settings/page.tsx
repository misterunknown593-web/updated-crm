"use client";
import { useCallback, useEffect, useState } from "react";
import { api, errorMessage } from "@/lib/http";
import { Member, Named } from "@/lib/types";
type WaConfig = {
  mode: string;
  evolutionUrl: string | null;
  evolutionInstance: string | null;
  openwaUrl: string | null;
  openwaSession: string | null;
};
export default function Settings() {
  const [labels, setLabels] = useState<Named[]>([]),
    [groups, setGroups] = useState<Named[]>([]),
    [team, setTeam] = useState<Member[]>([]),
    [wa, setWa] = useState<WaConfig | null>(null);
  const [label, setLabel] = useState(""),
    [group, setGroup] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [msg, setMsg] = useState(""),
    [status, setStatus] = useState(""),
    [phone, setPhone] = useState("");
  const [memberForm, setMemberForm] = useState({
    name: "",
    email: "",
    role: "CALLER",
  });
  const load = useCallback(async () => {
    const [l, g, t, w] = await Promise.all([
      api<Named[]>("/api/labels"),
      api<Named[]>("/api/groups"),
      api<Member[]>("/api/team"),
      api<WaConfig>("/api/whatsapp/config"),
    ]);
    setLabels(l);
    setGroups(g);
    setTeam(t);
    setWa(w);
  }, []);
  useEffect(() => {
    load().catch((e) => setError(errorMessage(e)));
  }, [load]);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMsg("");
    try {
      await fn();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const add = (kind: string, name: string) =>
    run(async () => {
      await api(`/api/${kind}`, {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      if (kind === "labels") setLabel("");
      else setGroup("");
      await load();
    });
  const remove = (kind: string, id: string) =>
    run(async () => {
      await api(`/api/${kind}/${id}`, { method: "DELETE" });
      await load();
    });
  return (
    <>
      <h1>Settings</h1>
      <p className="page-sub">Workspace configuration · administrator access</p>
      {error && (
        <p role="alert" data-testid="settings-msg">
          {error}
        </p>
      )}
      {msg && (
        <p role="status" data-testid="settings-msg">
          {msg}
        </p>
      )}
      <div className="two-col">
        {[
          {
            kind: "labels",
            title: "Label categories",
            items: labels,
            value: label,
            setter: setLabel,
          },
          {
            kind: "groups",
            title: "Groups",
            items: groups,
            value: group,
            setter: setGroup,
          },
        ].map(({ kind, title, items, value, setter }) => (
          <div className="card" key={kind}>
            <h3>{title}</h3>
            <div className="chips-wrap" data-testid={`settings-${kind}`}>
              {items.map((item) => (
                <span className="chip" key={item.id}>
                  {item.name}
                  <button
                    disabled={busy}
                    aria-label={`delete-${kind === "labels" ? "label" : "group"}-${item.name}`}
                    onClick={() => remove(kind, item.id)}
                  >
                    ✕
                  </button>
                </span>
              ))}
            </div>
            <div className="toolbar">
              <input
                aria-label={`New ${kind}`}
                data-testid={
                  kind === "labels" ? "new-label-input" : "new-group-input"
                }
                value={value}
                onChange={(e) => setter(e.target.value)}
              />
              <button
                disabled={busy || !value.trim()}
                data-testid={
                  kind === "labels" ? "add-label-btn" : "add-group-btn"
                }
                onClick={() => add(kind, value)}
              >
                Add
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="card" data-testid="settings-team">
        <h3>Team</h3>
        <p className="page-sub">
          Assignment identities only. Sign-in uses the server administrator
          password; team credentials are never returned to the browser.
        </p>
        <table data-testid="team-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {team.map((m) => (
              <tr key={m.id} data-testid={`team-row-${m.name}`}>
                <td>{m.name}</td>
                <td>{m.email}</td>
                <td>{m.role}</td>
                <td>
                  {m.active ? "Active" : "Inactive"}{" "}
                  <button
                    disabled={busy}
                    aria-label={`toggle-member-${m.name}`}
                    onClick={() =>
                      run(async () => {
                        await api(`/api/team/${m.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({ active: !m.active }),
                        });
                        await load();
                      })
                    }
                  >
                    {m.active ? "Deactivate" : "Activate"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <form
          className="toolbar"
          style={{ marginTop: 16 }}
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await api("/api/team", {
                method: "POST",
                body: JSON.stringify(memberForm),
              });
              setMemberForm({ name: "", email: "", role: "CALLER" });
              await load();
            });
          }}
        >
          <label>
            Member name
            <input
              required
              data-testid="member-name"
              value={memberForm.name}
              onChange={(e) =>
                setMemberForm({ ...memberForm, name: e.target.value })
              }
            />
          </label>
          <label>
            Member email
            <input
              required
              type="email"
              data-testid="member-email"
              value={memberForm.email}
              onChange={(e) =>
                setMemberForm({ ...memberForm, email: e.target.value })
              }
            />
          </label>
          <label>
            Assignment role
            <select
              value={memberForm.role}
              onChange={(e) =>
                setMemberForm({ ...memberForm, role: e.target.value })
              }
            >
              <option>CALLER</option>
              <option>MANAGER</option>
            </select>
          </label>
          <button disabled={busy} data-testid="add-member">
            Add assignment member
          </button>
        </form>
      </div>
      <div className="card" data-testid="wa-card">
        <h3>WhatsApp integration</h3>
        <p className="page-sub">
          Demo mode only simulates messages. Real sending requires a server-side
          gateway allowlist, API key, and explicit WA_SEND_ENABLED=1. Keys
          cannot be read or changed in the browser.
        </p>
        {wa && (
          <>
            <div className="toolbar">
              <label>
                Provider
                <select
                  data-testid="wa-mode-select"
                  value={wa.mode}
                  onChange={(e) => setWa({ ...wa, mode: e.target.value })}
                >
                  <option value="demo">Demo simulation</option>
                  <option value="evolution">Evolution API</option>
                  <option value="openwa">OpenWA gateway</option>
                </select>
              </label>
              <button
                disabled={busy}
                data-testid="wa-save-btn"
                onClick={() =>
                  run(async () => {
                    const saved = await api<WaConfig>("/api/whatsapp/config", {
                      method: "POST",
                      body: JSON.stringify(wa),
                    });
                    setWa(saved);
                    setMsg("Saved WhatsApp configuration");
                  })
                }
              >
                Save config
              </button>
              <button
                disabled={busy}
                data-testid="wa-status-btn"
                onClick={() =>
                  run(async () => {
                    const result = await api<{ state: string }>(
                      "/api/whatsapp/status",
                      { method: "POST", body: "{}" },
                    );
                    setStatus(result.state);
                  })
                }
              >
                Check connection
              </button>
              {status && <span data-testid="wa-status-badge">{status}</span>}
            </div>
            {wa.mode !== "demo" && (
              <div className="toolbar">
                <label>
                  Gateway URL
                  <input
                    data-testid={
                      wa.mode === "evolution" ? "wa-evo-url" : "wa-openwa-url"
                    }
                    value={
                      (wa.mode === "evolution"
                        ? wa.evolutionUrl
                        : wa.openwaUrl) || ""
                    }
                    onChange={(e) =>
                      setWa({
                        ...wa,
                        [wa.mode === "evolution"
                          ? "evolutionUrl"
                          : "openwaUrl"]: e.target.value || null,
                      })
                    }
                  />
                </label>
                <label>
                  Instance / session
                  <input
                    value={
                      (wa.mode === "evolution"
                        ? wa.evolutionInstance
                        : wa.openwaSession) || ""
                    }
                    onChange={(e) =>
                      setWa({
                        ...wa,
                        [wa.mode === "evolution"
                          ? "evolutionInstance"
                          : "openwaSession"]: e.target.value || null,
                      })
                    }
                  />
                </label>
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const result = await api<{ message: string }>(
                        "/api/whatsapp/connect",
                        { method: "POST", body: "{}" },
                      );
                      setMsg(result.message);
                    })
                  }
                >
                  Connect / QR status
                </button>
              </div>
            )}
            <div className="toolbar">
              <input
                aria-label="Test phone"
                data-testid="wa-test-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+919812345678"
              />
              <button
                disabled={busy || !phone}
                data-testid="wa-test-btn"
                onClick={() =>
                  run(async () => {
                    const result = await api<{ simulated: boolean }>(
                      "/api/whatsapp/test-send",
                      { method: "POST", body: JSON.stringify({ phone }) },
                    );
                    setMsg(
                      result.simulated
                        ? "Simulated message; nothing sent"
                        : "Gateway accepted message",
                    );
                  })
                }
              >
                Send test message
              </button>
            </div>
          </>
        )}
      </div>
      <div className="card">
        <h3>Database administration</h3>
        <p>
          Seeding and resets are CLI-only. No browser request can reset this
          workspace. See README for backups, migrations, imports, and synthetic
          demo fixtures.
        </p>
      </div>
      <div className="card">
        <h3>Sign out</h3>
        <button
          onClick={() =>
            run(async () => {
              await api("/api/auth/logout", { method: "POST" });
              window.location.assign("/login");
            })
          }
          disabled={busy}
        >
          Sign out
        </button>
      </div>
    </>
  );
}
