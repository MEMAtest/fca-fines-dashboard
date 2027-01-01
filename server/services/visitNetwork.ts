import { isIP } from "node:net";
import type { SqlClient } from "../db.js";
import type { NetworkKind, NetworkOwner } from "./networkKinds.js";
import { asksNotToBeFollowed } from "./visitDetails.js";

type Headers = Record<string, string | string[] | undefined>;

/** Whose network a visit came from. The address is only compared with the list: it is not saved, and neither is a miss. */
export async function findNetwork(sql: SqlClient, headers: Headers = {}): Promise<NetworkOwner | null> {
  if (asksNotToBeFollowed(headers)) return null;
  const sent = headers["x-forwarded-for"], address = (Array.isArray(sent) ? sent[0] : sent)?.split(",")[0].trim().replace(/^::ffff:(?=\d+\.)/i, "") ?? "";
  if (!isIP(address)) return null;
  try {
    const [found] = await sql(
      `SELECT kind, name FROM (SELECT last, kind, name FROM public.visit_networks WHERE first <= $1::inet ORDER BY first DESC LIMIT 1) AS nearest WHERE last >= $1::inet`,
      [address],
    );
    return found ? { kind: found.kind as NetworkKind, name: found.name ? String(found.name) : null } : null;
  } catch (error) {
    // Never the message: a database error can repeat the address.
    console.error("Network look-up failed", (error as { code?: string })?.code ?? "");
    return null;
  }
}
