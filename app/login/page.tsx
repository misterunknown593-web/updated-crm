"use client";
import { useState } from "react";
import { api, errorMessage } from "@/lib/http";
export default function Login() {
  const [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <div className="card" style={{ maxWidth: 460, margin: "80px auto" }}>
      <h1>Sign in</h1>
      <p className="page-sub">
        Use the administrator password configured on your server.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          setError("");
          try {
            await api("/api/auth/login", {
              method: "POST",
              body: JSON.stringify({ password }),
            });
            window.location.assign("/");
          } catch (e) {
            setError(errorMessage(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Administrator password
          <input
            required
            autoComplete="current-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} style={{ marginTop: 16 }}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
