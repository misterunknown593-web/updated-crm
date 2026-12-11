"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, errorMessage } from "@/lib/http";
type Campaign = {
  id: string;
  name: string;
  status: string;
  sentCount: number;
  failedCount: number;
  total: number;
};
export default function Campaigns() {
  const [rows, setRows] = useState<Campaign[]>([]),
    [error, setError] = useState("");
  useEffect(() => {
    api<Campaign[]>("/api/campaigns")
      .then(setRows)
      .catch((e) => setError(errorMessage(e)));
  }, []);
  return (
    <>
      <h1>Campaigns</h1>
      <p className="page-sub">
        Delivery history. “Sent” means gateway acceptance, not verified
        delivery.
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Campaign</th>
              <th>Status</th>
              <th>Sent / Total</th>
              <th>Failed</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr data-testid="campaign-row" key={c.id}>
                <td>
                  <Link href={`/campaigns/${c.id}`}>{c.name}</Link>
                </td>
                <td>{c.status}</td>
                <td>
                  {c.sentCount} / {c.total}
                </td>
                <td>{c.failedCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p>No campaigns yet.</p>}
      </div>
    </>
  );
}
