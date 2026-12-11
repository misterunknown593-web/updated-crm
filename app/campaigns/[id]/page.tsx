"use client";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, errorMessage } from "@/lib/http";
type Campaign = {
  id: string;
  name: string;
  status: string;
  total: number;
  sentCount: number;
  failedCount: number;
  messages: {
    id: string;
    status: string;
    error: string | null;
    providerId: string | null;
    contact: { name: string; phone: string };
  }[];
};
export default function CampaignDetail() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<Campaign | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    const c = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const d = await api<Campaign>(`/api/campaigns/${id}`, {
          signal: c.signal,
        });
        if (c.signal.aborted) return;
        setData(d);
        if (d.status === "Running") timer = setTimeout(poll, 2000);
      } catch (e) {
        if (!c.signal.aborted) setError(errorMessage(e));
      }
    };
    poll();
    return () => {
      c.abort();
      clearTimeout(timer);
    };
  }, [id]);
  return (
    <>
      {error && <p role="alert">{error}</p>}
      {data ? (
        <>
          <h1 data-testid="campaign-title">{data.name}</h1>
          <p className="page-sub">
            {data.status} ·{" "}
            {data.messages.some((m) => m.providerId?.startsWith("DEMO-"))
              ? "Synthetic simulation"
              : "Gateway acceptance is not delivery confirmation"}
          </p>
          <div className="toolbar">
            Total: <strong data-testid="campaign-total">{data.total}</strong>{" "}
            Sent: <strong data-testid="campaign-sent">{data.sentCount}</strong>{" "}
            Failed:{" "}
            <strong data-testid="campaign-failed">{data.failedCount}</strong>
          </div>
          <div className="card">
            <table>
              <thead>
                <tr>
                  <th>Recipient</th>
                  <th>Status</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {data.messages.map((m) => (
                  <tr data-testid="message-row" key={m.id}>
                    <td>
                      {m.contact.name}
                      <br />
                      {m.contact.phone}
                    </td>
                    <td>{m.status}</td>
                    <td>{m.error || m.providerId}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.status === "Running" && (
            <p>
              Sending in progress. After a server interruption, inspect gateway
              records before any manual recovery; campaigns are not
              automatically retried.
            </p>
          )}
        </>
      ) : (
        !error && <p>Loading campaign…</p>
      )}
    </>
  );
}
