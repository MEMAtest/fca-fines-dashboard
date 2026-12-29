/**
 * Penalties read by hand from each FinCEN order (data/fincenPenalties.json), found by the order's address.
 *
 * FinCEN often lets one payment satisfy several regulators. The part that is already on another
 * regulator's entry is left out of `counted`; a part paid to a body RegActions does not record
 * (the Justice Department, the CFTC, the New York Stock Exchange) stays in, or it would vanish.
 */
import orders from "../data/fincenPenalties.json" with { type: "json" };
import { SHARED_MARKER } from "./sharedAmounts.js";

export interface FincenOrder {
  path: string;
  date: string;
  firm: string;
  assessed: number;
  counted: number;
  alsoRecordedBy?: string;
  note?: string;
  quote: string;
  scanned?: boolean;
}

export const FINCEN_ORDERS: FincenOrder[] = orders.orders;

const byPath = new Map(FINCEN_ORDERS.map((order) => [order.path, order]));

export function fincenOrder(url: string): FincenOrder | null {
  try {
    return byPath.get(new URL(url).pathname) ?? null;
  } catch {
    return null;
  }
}

const usd = (amount: number) => `USD ${amount.toLocaleString("en-US")}`;

/** What the case page says about the money, in full sentences without a final full stop. */
export function fincenOrderSentences(order: FincenOrder): string[] {
  const lines = [`FinCEN assessed a civil money penalty of ${usd(order.assessed)}`];
  if (order.alsoRecordedBy) {
    lines.push(order.counted > 0
      ? `${usd(order.assessed - order.counted)} of it is on the entry for ${order.alsoRecordedBy}, so it is ${SHARED_MARKER} and ${usd(order.counted)} is shown here`
      : `The same payment is on the entry for ${order.alsoRecordedBy}, so it is ${SHARED_MARKER} there`);
  }
  if (order.note) lines.push(order.note.replace(/\.$/, ""));
  return lines;
}
