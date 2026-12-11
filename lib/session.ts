const encoder = new TextEncoder();
const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
async function signature(value: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32)
    throw new Error("Authentication is not configured");
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return hex(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}
export async function createSession() {
  const value = `${Date.now() + 8 * 60 * 60 * 1000}.${crypto.randomUUID()}`;
  return `${value}.${await signature(value)}`;
}
export async function validSession(token: string | undefined) {
  if (!token || token.length > 200) return false;
  const [expiry, nonce, supplied, extra] = token.split(".");
  if (
    extra ||
    !nonce ||
    !supplied ||
    !/^\d+$/.test(expiry) ||
    Number(expiry) <= Date.now() ||
    Number(expiry) > Date.now() + 8 * 60 * 60 * 1000
  )
    return false;
  try {
    const expected = await signature(`${expiry}.${nonce}`);
    let mismatch = expected.length ^ supplied.length;
    for (let i = 0; i < expected.length; i++)
      mismatch |= expected.charCodeAt(i) ^ (supplied.charCodeAt(i) || 0);
    return mismatch === 0;
  } catch {
    return false;
  }
}
