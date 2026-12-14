/**
 * GST state codes (the first two digits of a GSTIN), and matching the state
 * typed on an address to its code. Used to decide CGST + SGST (same state)
 * or IGST (another state) and to print the place of supply.
 */
export const GST_STATE_CODES: Record<string, string> = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
};

const squash = (value: string) =>
  value
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z]/g, "");

// Older or informal spellings people type.
const ALIASES: Record<string, string> = {
  orissa: "21",
  pondicherry: "34",
  newdelhi: "07",
  nctofdelhi: "07",
  delhinct: "07",
  uttaranchal: "05",
  jammuandkashmir: "01",
  jandk: "01",
  andamanandnicobar: "35",
  andaman: "35",
  daman: "26",
  damananddiu: "26",
  dadraandnagarhaveli: "26",
  tamilnadu: "33",
  tn: "33",
  ap: "37",
  up: "09",
  mp: "23",
  wb: "19",
};

const BY_NAME = new Map(
  Object.entries(GST_STATE_CODES).map(([code, name]) => [squash(name), code]),
);

/** The GST code for a state name as typed on an address, or null. */
export function gstStateCode(
  stateName: string | null | undefined,
): string | null {
  if (!stateName) return null;
  const key = squash(stateName);
  if (!key) return null;
  return BY_NAME.get(key) ?? ALIASES[key] ?? null;
}

export function gstStateName(code: string | null | undefined): string | null {
  return code ? (GST_STATE_CODES[code] ?? null) : null;
}

const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** Normalises a GSTIN (upper case, no spaces) and checks its shape. */
export function cleanGstin(value: string | null | undefined): string | null {
  if (!value) return null;
  const gstin = value.replace(/\s+/g, "").toUpperCase();
  return GSTIN_PATTERN.test(gstin) && GST_STATE_CODES[gstin.slice(0, 2)]
    ? gstin
    : null;
}

/** The seller's state code, read from the first two digits of the GSTIN. */
export function stateCodeFromGstin(
  gstin: string | null | undefined,
): string | null {
  const clean = cleanGstin(gstin);
  return clean ? clean.slice(0, 2) : null;
}
