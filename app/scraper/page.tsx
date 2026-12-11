"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, errorMessage } from "@/lib/http";

type ScrapeJob = {
  id: string;
  query: string;
  maxResults: number;
  lang: string;
  status: string; // running | done | failed
  mode: string | null; // obscura | chrome | demo
  resultCount: number;
  importedCount: number;
  error: string | null;
  createdAt: string;
};
type ScrapeResult = {
  id: string;
  name: string;
  category: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  rating: number | null;
  reviews: number | null;
  googleUrl: string | null;
  imported: boolean;
  contactId: string | null;
};
type Member = { id: string; name: string; role: string; active: boolean };
type Config = { mode: string; obscuraConfigured: boolean; note: string };

const STATUS_COLORS: Record<string, string> = {
  running: "#f39c12",
  syncing: "#f39c12", // transient — worker results DB mein ingest ho rahe hain
  done: "#27ae60",
  failed: "#e74c3c",
};

export default function ScraperPage() {
  const [config, setConfig] = useState<Config | null>(null);
  const [admin, setAdmin] = useState<Member | null>(null);
  const [team, setTeam] = useState<Member[]>([]);
  const [jobs, setJobs] = useState<ScrapeJob[]>([]);
  const [results, setResults] = useState<ScrapeResult[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [max, setMax] = useState("20");
  const [assigneeId, setAssigneeId] = useState("");
  const [checked, setChecked] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [starting, setStarting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [detailJobId, setDetailJobId] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    const data = await api<ScrapeJob[]>("/api/scrape");
    if (!Array.isArray(data)) throw new Error("Invalid job list");
    setJobs(data);
    return data;
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    api<Config>("/api/scrape/config", { signal: controller.signal })
      .then(setConfig)
      .catch((e) => {
        if (!controller.signal.aborted) setMsg(errorMessage(e));
      });
    api<Member[]>("/api/team", { signal: controller.signal })
      .then((d) => {
        setTeam(d.filter((m) => m.active));
        const manager = d.find((m) => m.role === "MANAGER" && m.active);
        setAdmin(manager || null);
        if (manager) setAssigneeId(manager.id);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setMsg(errorMessage(e));
      });
    loadJobs().catch((e) => setMsg(errorMessage(e)));
    return () => controller.abort();
  }, [loadJobs]);

  const hasRunning = jobs.some(
    (j) => j.status === "running" || j.status === "syncing",
  );
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    // Serial polling prevents overlapping requests. Abort + job identity prevent stale results.
    setResults([]);
    setChecked([]);
    setDetailJobId(null);
    const poll = async () => {
      try {
        if (hasRunning) await loadJobs();
        if (controller.signal.aborted) return;
        if (selected) {
          const data = await api<{ results: ScrapeResult[] }>(
            `/api/scrape/${selected}`,
            { signal: controller.signal },
          );
          if (!controller.signal.aborted) {
            setResults(data.results);
            setDetailJobId(selected);
          }
        }
      } catch (e) {
        if (!controller.signal.aborted) setMsg(errorMessage(e));
      } finally {
        if (hasRunning && !controller.signal.aborted)
          timer = setTimeout(poll, 2000);
      }
    };
    poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [selected, hasRunning, loadJobs]);

  const start = async () => {
    if (starting) return;
    if (!query.trim()) {
      setMsg("Enter a search query");
      return;
    }
    setStarting(true);
    setMsg("");
    try {
      const data = await api<ScrapeJob>("/api/scrape", {
        method: "POST",
        body: JSON.stringify({ query: query.trim(), max: Number(max) }),
      });
      await loadJobs();
      setSelected(data.id);
      setQuery("");
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setStarting(false);
    }
  };

  const importResults = async (resultIds?: string[]) => {
    if (!selected || detailJobId !== selected || importing) return;
    const jobId = selected;
    setImporting(true);
    setMsg("");
    try {
      const data = await api<{
        imported: number;
        skippedDuplicates: number;
        skippedNoPhone: number;
      }>(`/api/scrape/${jobId}/import`, {
        method: "POST",
        body: JSON.stringify({
          ...(resultIds ? { resultIds } : {}),
          assigneeId: assigneeId || null,
        }),
      });
      setMsg(
        `✓ ${data.imported} contacts imported · ${data.skippedDuplicates} duplicates skipped · ${data.skippedNoPhone} no-phone skipped`,
      );
      setChecked([]);
      // Clearing selection prevents an old import response from replacing a newly selected job.
      setSelected(null);
      setResults([]);
      setDetailJobId(null);
      await loadJobs();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setImporting(false);
    }
  };

  const toggleChecked = (id: string) =>
    setChecked((p) =>
      p.includes(id) ? p.filter((x) => x !== id) : [...p, id],
    );
  const selectedJob = jobs.find((j) => j.id === selected) || null;
  const importable = results.filter((r) => !r.imported);

  return (
    <div data-testid="scraper-page">
      <div className="page-head">
        <div>
          <h1>Lead scraper · demo</h1>
          <div className="page-sub">
            Synthetic sample businesses only. This checkout does not include a
            live Google Maps crawler.
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {admin && (
            <span
              className="pill"
              style={{ background: "#6d28d91a", color: "#6d28d9" }}
              data-testid="scraper-admin-badge"
            >
              👤 {admin.name} (MANAGER)
            </span>
          )}
          {config && (
            <span
              className="pill"
              style={{
                background:
                  config.mode === "obscura"
                    ? "#128c7e1a"
                    : config.mode === "chrome"
                      ? "#3498db1a"
                      : "#f39c121a",
                color:
                  config.mode === "obscura"
                    ? "#128c7e"
                    : config.mode === "chrome"
                      ? "#3498db"
                      : "#f39c12",
              }}
              data-testid="scraper-config-badge"
              title={config.note}
            >
              {config.mode === "obscura"
                ? "🛡 Obscura (stealth)"
                : config.mode === "chrome"
                  ? "🌐 Chrome headless"
                  : "🧪 Demo mode"}
            </span>
          )}
        </div>
      </div>

      <div className="card">
        <h3>New scrape</h3>
        <div
          style={{
            display: "flex",
            gap: 8,
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <input
            className="input"
            style={{ flex: 1, minWidth: 220 }}
            placeholder="Search query — e.g. 'pouch packing machine in Mumbai'"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && start()}
            data-testid="scraper-query"
          />
          <select
            className="select"
            style={{ width: 110 }}
            value={max}
            onChange={(e) => setMax(e.target.value)}
            data-testid="scraper-max"
            title="Max results"
          >
            {[5, 10, 20, 40, 60, 120].map((n) => (
              <option key={n} value={n}>
                max {n}
              </option>
            ))}
          </select>
          <button
            className="btn"
            onClick={start}
            disabled={starting || importing}
            data-testid="scraper-start"
          >
            {starting ? "Starting…" : "🔍 Start scrape"}
          </button>
        </div>
        {msg && (
          <div
            className="page-sub"
            style={{ marginTop: 10 }}
            data-testid="scraper-import-msg"
          >
            {msg}{" "}
            {msg.includes("contacts imported") && (
              <Link href="/contacts" style={{ color: "#128c7e" }}>
                Open Contacts →
              </Link>
            )}
          </div>
        )}
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <h3>Scrape jobs</h3>
        <div style={{ overflowX: "auto" }}>
          <table data-testid="scraper-jobs-table">
            <thead>
              <tr>
                <th>Query</th>
                <th>Status</th>
                <th>Mode</th>
                <th>Results</th>
                <th>Imported</th>
                <th>Date</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr
                  key={j.id}
                  data-testid="scraper-row"
                  style={{ fontWeight: selected === j.id ? 600 : 400 }}
                >
                  <td style={{ maxWidth: 260 }}>{j.query}</td>
                  <td>
                    <span
                      className="pill"
                      style={{
                        background: `${STATUS_COLORS[j.status] || "#888"}1a`,
                        color: STATUS_COLORS[j.status] || "#888",
                      }}
                      data-testid={`scraper-job-status-${j.id}`}
                    >
                      {j.status}
                    </span>
                    {j.status === "failed" && j.error && (
                      <div
                        className="page-sub"
                        style={{ fontSize: 11.5, maxWidth: 220 }}
                      >
                        {j.error}
                      </div>
                    )}
                  </td>
                  <td>{j.mode || "—"}</td>
                  <td>{j.resultCount}</td>
                  <td>{j.importedCount}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {new Date(j.createdAt).toLocaleString()}
                  </td>
                  <td>
                    <button
                      className="btn btn-secondary btn-sm"
                      disabled={importing}
                      onClick={() => setSelected(j.id)}
                      data-testid={`scraper-open-results-${j.id}`}
                    >
                      Results
                    </button>
                  </td>
                </tr>
              ))}
              {jobs.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    style={{
                      textAlign: "center",
                      color: "var(--muted)",
                      padding: 24,
                    }}
                  >
                    No scrape jobs yet — upar query likho aur Start dabao.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedJob && (
        <div
          className="card"
          style={{ marginTop: 14 }}
          data-testid="scraper-results-panel"
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 10,
              flexWrap: "wrap",
              alignItems: "center",
            }}
          >
            <h3 style={{ margin: 0 }}>
              Results — “{selectedJob.query}” ({selectedJob.resultCount})
            </h3>
            <div
              style={{
                display: "flex",
                gap: 8,
                alignItems: "center",
                flexWrap: "wrap",
              }}
            >
              <select
                className="select"
                style={{ width: 190 }}
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                data-testid="scraper-assignee"
                title="Assign imported leads to"
              >
                {team.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.role})
                  </option>
                ))}
              </select>
              {checked.length > 0 && (
                <button
                  className="btn btn-secondary"
                  disabled={importing || detailJobId !== selected}
                  onClick={() => importResults(checked)}
                  data-testid="scraper-import-selected"
                >
                  Import selected ({checked.length})
                </button>
              )}
              <button
                className="btn"
                onClick={() => importResults()}
                disabled={
                  importing ||
                  detailJobId !== selected ||
                  importable.length === 0
                }
                data-testid="scraper-import-all"
              >
                ⬇ Import all to Contacts ({importable.length})
              </button>
            </div>
          </div>
          <div style={{ overflowX: "auto", marginTop: 12 }}>
            <table data-testid="scraper-results-table">
              <thead>
                <tr>
                  <th style={{ width: 34 }}></th>
                  <th>Business</th>
                  <th>Category</th>
                  <th>Rating</th>
                  <th>Phone</th>
                  <th>Website</th>
                  <th>Address</th>
                  <th>Imported</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.id} data-testid="scraper-result-row">
                    <td>
                      {!r.imported && (
                        <input
                          type="checkbox"
                          checked={checked.includes(r.id)}
                          onChange={() => toggleChecked(r.id)}
                          aria-label={`select-${r.name}`}
                          style={{ accentColor: "#128c7e" }}
                        />
                      )}
                    </td>
                    <td style={{ fontWeight: 600 }}>
                      {r.googleUrl && /^https?:\/\//i.test(r.googleUrl) ? (
                        <a
                          href={r.googleUrl}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: "inherit" }}
                        >
                          {r.name}
                        </a>
                      ) : (
                        r.name
                      )}
                    </td>
                    <td>{r.category || "—"}</td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {r.rating != null ? `★ ${r.rating}` : "—"}{" "}
                      {r.reviews != null ? (
                        <span className="page-sub">({r.reviews})</span>
                      ) : null}
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>{r.phone || "—"}</td>
                    <td>
                      {r.website && /^https?:\/\//i.test(r.website) ? (
                        <a
                          href={r.website}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: "#128c7e", fontSize: 13 }}
                        >
                          site
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td style={{ maxWidth: 220, fontSize: 13 }}>
                      {r.address || "—"}
                    </td>
                    <td>
                      {r.imported ? (
                        <span className="badge-saved">
                          ✓{" "}
                          {r.contactId ? (
                            <Link href="/contacts" style={{ color: "inherit" }}>
                              in Contacts
                            </Link>
                          ) : (
                            "in Contacts"
                          )}
                        </span>
                      ) : (
                        <span style={{ color: "var(--muted)" }}>—</span>
                      )}
                    </td>
                  </tr>
                ))}
                {results.length === 0 && (
                  <tr>
                    <td
                      colSpan={8}
                      style={{
                        textAlign: "center",
                        color: "var(--muted)",
                        padding: 24,
                      }}
                    >
                      {selectedJob.status === "running"
                        ? "Scraping chal raha hai…"
                        : "No results."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
