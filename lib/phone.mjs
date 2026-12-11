import { parsePhoneNumberFromString } from "libphonenumber-js";
export function normalizePhone(value, country = "IN") {
  if (typeof value !== "string" || value.length > 50)
    throw new Error("Invalid phone number");
  let input = value.trim();
  if (/^00/.test(input)) input = "+" + input.slice(2);
  // Legacy CRM exports store country codes without a plus sign.
  if (
    !input.startsWith("+") &&
    !input.startsWith("0") &&
    input.replace(/\D/g, "").length > 10
  )
    input = "+" + input;
  const phone = parsePhoneNumberFromString(input, country);
  if (!phone?.isValid() || phone.ext) throw new Error("Invalid phone number");
  return phone.number;
}
