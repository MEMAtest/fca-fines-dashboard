import type { FirmSummary } from "../types.js";

export const FIRM_PAGE_SIZE = 20;
export type FirmSort = "total" | "name" | "fines" | "latest";
export const FIRM_SORTS: { value: FirmSort; label: string }[] = [
  { value: "total", label: "Largest total" },
  { value: "name", label: "Name A-Z" },
  { value: "fines", label: "Most fines" },
  { value: "latest", label: "Most recent" },
];

const initial = (name: string) => {
  const first = name.trim().normalize("NFD").charAt(0).toUpperCase();
  return /[A-Z]/.test(first) ? first : "0-9";
};

export const firmLetters = (firms: FirmSummary[]) => [...new Set(firms.map((firm) => initial(firm.name)))].sort();

/** Search, first letter and order. "total" keeps the order the server ranked them in. */
export function listFirms(firms: FirmSummary[], { query, letter, sort }: { query: string; letter: string; sort: FirmSort }) {
  const term = query.trim().toLowerCase();
  const list = firms.filter((firm) =>
    (!term || firm.name.toLowerCase().includes(term)) && (!letter || initial(firm.name) === letter));
  if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name, "en-GB"));
  if (sort === "fines") list.sort((a, b) => b.fineCount - a.fineCount);
  if (sort === "latest") list.sort((a, b) => String(b.latestDate ?? "").localeCompare(String(a.latestDate ?? "")));
  return list;
}
