import { request, FullConfig } from "@playwright/test";
import { writeFile } from "node:fs/promises";
export default async function setup(config: FullConfig) {
  const api = await request.newContext({
    baseURL: config.projects[0].use.baseURL,
  });
  try {
    const response = await api.post("/api/auth/login", {
      data: { password: process.env.CRM_ADMIN_PASSWORD },
    });
    if (!response.ok())
      throw new Error(`Test login failed: ${response.status()}`);
    const state = await api.storageState();
    // The test server is HTTP loopback. Only the local test client's cookie is downgraded;
    // production responses still always use Secure cookies.
    state.cookies = state.cookies.map((cookie) => ({
      ...cookie,
      secure: false,
    }));
    await writeFile(process.env.E2E_AUTH_STATE!, JSON.stringify(state), {
      mode: 0o600,
    });
  } finally {
    await api.dispose();
  }
}
