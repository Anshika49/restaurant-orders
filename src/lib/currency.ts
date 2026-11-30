const INR_INPUT_PATTERN = /^\d+(?:\.\d{1,2})?$/;
const MAX_PAISE = 100_000_000; // INR 1,000,000.00 upper bound well within 32-bit int

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export type PaiseParseResult =
  | { ok: true; pricePaise: number }
  | { ok: false; error: string };

/**
 * Converts a user-supplied INR amount (e.g. "249.50" or "250") into integer paise
 * using exact decimal digit parsing so floating-point rounding cannot occur.
 */
export function parseInrToPaise(raw: string | number): PaiseParseResult {
  const normalized =
    typeof raw === "number"
      ? Number.isFinite(raw)
        ? String(raw)
        : ""
      : raw.trim();

  if (!normalized) {
    return { ok: false, error: "Price in INR is required." };
  }

  if (normalized.startsWith("-")) {
    return { ok: false, error: "Price must be greater than zero." };
  }

  if (!INR_INPUT_PATTERN.test(normalized)) {
    return {
      ok: false,
      error: "Enter a valid INR amount with up to 2 decimal places.",
    };
  }

  const [rupeesPart, fractionPart = ""] = normalized.split(".");
  const rupees = Number.parseInt(rupeesPart, 10);
  const paise = Number.parseInt(fractionPart.padEnd(2, "0"), 10);

  if (!Number.isSafeInteger(rupees) || !Number.isSafeInteger(paise)) {
    return { ok: false, error: "Price is too large." };
  }

  const totalPaise = rupees * 100 + paise;

  if (!Number.isSafeInteger(totalPaise) || totalPaise <= 0) {
    return { ok: false, error: "Price must be greater than zero." };
  }

  if (totalPaise > MAX_PAISE) {
    return {
      ok: false,
      error: "Price cannot exceed ₹10,00,000.00.",
    };
  }

  return { ok: true, pricePaise: totalPaise };
}

/**
 * Formats integer paise for display in INR using Indian numbering conventions.
 */
export function formatPaiseToInr(pricePaise: number): string {
  return inrFormatter.format(pricePaise / 100);
}

/**
 * Formats integer paise into a plain decimal INR string suitable for numeric form inputs.
 */
export function formatPaiseForInput(pricePaise: number): string {
  const rupees = Math.floor(pricePaise / 100);
  const paise = pricePaise % 100;
  return `${rupees}.${String(paise).padStart(2, "0")}`;
}
