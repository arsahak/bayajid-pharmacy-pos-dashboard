/**
 * The rack place of a product. People write it as "A-3" or "A-1-2"; it is stored
 * as { shelf, bin, aisle }.
 */
const SEPARATOR = /[-_/]/;

export const parseRack = (text: string) => {
  const [shelf, bin = "", ...rest] = text.split(SEPARATOR).map((part) => part.trim());
  return shelf
    ? { shelf, bin, aisle: rest.join("-") }
    : { shelf: text.trim(), bin: "", aisle: "" };
};

/** { shelf: "A", bin: "3" } -> "A-3". Older products may hold JSON or plain text. */
export const rackText = (location: unknown): string => {
  if (!location) return "";
  if (typeof location === "string") {
    try {
      return rackText(JSON.parse(location));
    } catch {
      return location;
    }
  }
  if (typeof location !== "object") return String(location);
  const { shelf, bin, aisle } = location as { shelf?: string; bin?: string; aisle?: string };
  return [shelf, bin, aisle]
    .map((part) => (part || "").trim())
    .join("-")
    .replace(/-+$/, "");
};
