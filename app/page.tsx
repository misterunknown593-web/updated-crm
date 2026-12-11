"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, errorMessage } from "@/lib/http";
type Stats = {
  total: number;
  newLeads: number;
  customers: number;
  messagesSent: number;
  bySource: Record<string, number>;
  recentCampaigns: { id: string; name: string; status: string }[];
};
export default function Dashboard() {
  const [data, setData] = useState<Stats | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api<Stats>("/api/stats", { signal: controller.signal })
      .then(setData)
      .catch((e) => {
        if (!controller.signal.aborted) setError(errorMessage(e));
      });
    return () => controller.abort();
  }, []);
  return (
    <>
      <h1>Dashboard</h1>
      <p className="page-sub">Your workspace at a glance</p>
      {error && <p role="alert">{error}</p>}
      {data ? (
        <>
          <div className="grid">
            {[
              ["total", "Contacts", data.total],
              ["leads", "New leads", data.newLeads],
              ["customers", "Customers", data.customers],
              ["messages", "Messages sent", data.messagesSent],
            ].map(([id, label, value]) => (
              <div className="kpi" data-testid={`kpi-${id}`} key={id}>
                <span>{label}</span>
                <div className="kpi-num">{value}</div>
              </div>
            ))}
          </div>
          <div className="two-col">
            <div className="card">
              <h3>Lead sources</h3>
              {Object.entries(data.bySource).map(([name, count]) => (
                <div key={name}>
                  <div className="bar-label">
                    {name} · {count}
                  </div>
                  <div
                    className="bar"
                    style={{
                      width: `${Math.max(1, (count / Math.max(data.total, 1)) * 100)}%`,
                    }}
                  />
                </div>
              ))}
            </div>
            <div className="card">
              <h3>Recent campaigns</h3>
              {data.recentCampaigns.length ? (
                data.recentCampaigns.map((c) => (
                  <p key={c.id}>
                    <Link href={`/campaigns/${c.id}`}>{c.name}</Link> ·{" "}
                    {c.status}
                  </p>
                ))
              ) : (
                <p className="page-sub">No campaigns yet.</p>
              )}
            </div>
          </div>
        </>
      ) : (
        !error && <p>Loading dashboard…</p>
      )}
    </>
  );
}
