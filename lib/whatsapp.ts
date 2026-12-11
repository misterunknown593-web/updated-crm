import { prisma } from "@/lib/prisma";
import { normalizePhone } from "@/lib/phone.mjs";
export type WaConfig = {
  mode: string;
  evolutionUrl: string | null;
  evolutionInstance: string | null;
  openwaUrl: string | null;
  openwaSession: string | null;
};
export const defaultWa: WaConfig = {
  mode: "demo",
  evolutionUrl: null,
  evolutionInstance: null,
  openwaUrl: null,
  openwaSession: null,
};
export async function waConfig(): Promise<WaConfig> {
  const value = await prisma.appSetting.findUnique({
    where: { key: "whatsapp" },
  });
  return value ? { ...defaultWa, ...JSON.parse(value.value) } : defaultWa;
}
async function gateway(config: WaConfig, path: string, body?: object) {
  const evolution = config.mode === "evolution";
  const base = evolution ? config.evolutionUrl : config.openwaUrl;
  const key = evolution
    ? process.env.EVOLUTION_API_KEY
    : process.env.OPENWA_API_KEY;
  // Exact server-side origin allowlist, no arbitrary browser-controlled fetch destinations or redirects.
  if (
    !base ||
    !process.env.WA_GATEWAY_ORIGIN ||
    new URL(base).origin !== new URL(process.env.WA_GATEWAY_ORIGIN).origin ||
    new URL(base).username ||
    new URL(base).password ||
    !key
  )
    throw new Error(
      "Configure WA_GATEWAY_ORIGIN and the gateway API key on the server",
    );
  const response = await fetch(new URL(path, new URL(base).origin), {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      [evolution ? "apikey" : "X-API-Key"]: key,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  if (!response.ok)
    throw new Error(
      `WhatsApp gateway rejected the request (${response.status}); check server logs at the gateway`,
    );
  return response.json();
}
export async function sendWhatsApp(
  phone: string,
  text: string,
  config: WaConfig,
) {
  const number = normalizePhone(phone).slice(1);
  if (config.mode === "demo")
    return { id: `DEMO-${crypto.randomUUID()}`, simulated: true };
  if (process.env.WA_SEND_ENABLED !== "1" || process.env.CRM_E2E === "1")
    throw new Error("Real WhatsApp sending is disabled");
  const data =
    config.mode === "evolution"
      ? await gateway(
          config,
          `/message/sendText/${encodeURIComponent(config.evolutionInstance || "")}`,
          { number, text },
        )
      : await gateway(config, "/sendText", {
          sessionId: config.openwaSession,
          to: `${number}@c.us`,
          text,
        });
  return { id: String(data.key?.id || data.id || ""), simulated: false };
}
export async function waOperation(operation: string, config: WaConfig) {
  if (config.mode === "demo")
    return {
      mode: "demo",
      connected: false,
      state: "demo",
      detail: "Simulation only",
      qr: null,
      message: "Demo mode does not require pairing",
    };
  const evo = config.mode === "evolution";
  const data = await gateway(
    config,
    evo
      ? `/instance/${operation === "connect" ? "connect" : "connectionState"}/${encodeURIComponent(config.evolutionInstance || "")}`
      : operation === "connect"
        ? "/getQrCode"
        : "/getConnectionState",
    evo ? undefined : { sessionId: config.openwaSession },
  );
  const state =
    data.instance?.state || data.state || data.response || "unknown";
  return {
    mode: config.mode,
    connected: state === "open" || state === "CONNECTED",
    state,
    detail: String(state),
    qr: data.base64 || data.qr || null,
    message: String(state),
  };
}
