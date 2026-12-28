/**
 * The title and description a search result shows. Google cuts off long ones, so
 * every page passes through here: once for the page Google reads, once in the
 * browser. Social cards keep the full wording.
 */
export const TITLE_ROOM = 62;
export const DESCRIPTION_ROOM = 160;

const SITE = " | RegActions";

/** The first wording that fits, or the last one if none does. */
export const firstToFit = (...wordings: string[]) => wordings.find((text) => text.length <= TITLE_ROOM) ?? wordings[wordings.length - 1];

const cut = (text: string, room: number) => `${text.slice(0, room - 1).replace(/\s+\S*$/, "").replace(/[\s,;:|&-]+$/, "")}…`;

export function listingTitle(title: string): string {
  const bare = title.endsWith(SITE) ? title.slice(0, -SITE.length) : title;
  const lead = bare.split(" | ")[0];
  const best = firstToFit(title, bare, lead.length >= 20 ? lead : bare);
  return best.length <= TITLE_ROOM ? best : cut(best, TITLE_ROOM);
}

/** Whole sentences where they fit; otherwise cut at a word. */
export function listingDescription(description: string): string {
  const text = description.replace(/\s+/g, " ").trim();
  if (text.length <= DESCRIPTION_ROOM) return text;
  let kept = "";
  for (const sentence of text.split(/(?<=[a-z0-9)%][.?!])(?<!\b(?:St|Dr|Mr|Mrs|Ltd|Inc|Co|Corp|No|vs|plc)\.)\s+(?=[A-Z0-9£$€])/)) {
    const next = kept ? `${kept} ${sentence}` : sentence;
    if (next.length > DESCRIPTION_ROOM) break;
    kept = next;
  }
  return kept.length >= 70 ? kept : cut(text, DESCRIPTION_ROOM);
}
