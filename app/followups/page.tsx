"use client";
import { useEffect, useState } from "react";
import { api, errorMessage } from "@/lib/http";
type FollowUp = {
  id: string;
  note: string;
  mode: string;
  createdAt: string;
  contact: { name: string };
  member: { id: string; name: string } | null;
};
export default function Followups() {
  const [rows, setRows] = useState<FollowUp[]>([]),
    [query, setQuery] = useState(""),
    [member, setMember] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api<FollowUp[]>("/api/followups", { signal: controller.signal })
      .then(setRows)
      .catch((e) => {
        if (!controller.signal.aborted) setError(errorMessage(e));
      });
    return () => controller.abort();
  }, []);
  const members = Array.from(
    new Map(
      rows.filter((r) => r.member).map((r) => [r.member!.id, r.member!]),
    ).values(),
  );
  const filtered = rows.filter(
    (r) =>
      (!member || r.member?.id === member) &&
      `${r.note} ${r.contact.name}`.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <>
      <h1>Follow-ups</h1>
      <p className="page-sub">Latest 200 workspace notes</p>
      {error && <p role="alert">{error}</p>}
      <div className="card">
        <input
          aria-label="Search follow-ups"
          data-testid="followup-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="chips-wrap" style={{ marginTop: 15 }}>
          <button
            className="chip"
            data-testid="fu-caller-all"
            onClick={() => setMember("")}
          >
            All callers
          </button>
          {members.map((m) => (
            <button
              className="chip"
              data-testid={`fu-caller-${m.name}`}
              key={m.id}
              onClick={() => setMember(m.id)}
            >
              {m.name}
            </button>
          ))}
        </div>
        {filtered.map((r) => (
          <article data-testid="followup-row" className="card" key={r.id}>
            <strong>{r.contact.name}</strong> · {r.member?.name || "Unassigned"}{" "}
            · {r.mode}
            <p>{r.note}</p>
            <small>{new Date(r.createdAt).toLocaleString()}</small>
          </article>
        ))}
        {!filtered.length && <p>No matching follow-ups.</p>}
      </div>
    </>
  );
}
