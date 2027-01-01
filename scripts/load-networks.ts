/**
 * Turns the public list of networks (iptoasn.com, ip2asn-combined.tsv.gz, public domain) into rows for visit_networks.
 *   npx tsx scripts/load-networks.ts <ip2asn-combined.tsv.gz> > networks.tsv
 * Then, in one transaction: TRUNCATE public.visit_networks; \copy public.visit_networks FROM networks.tsv
 */
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";
import { networkOwner } from "../server/services/networkKinds.js";

interface Range { first: string; last: string; number: string; name: string }
const file = process.argv[2];
if (!file) throw new Error("Give the path of ip2asn-combined.tsv.gz");

const size = (address: string) => address.split(".").reduce((sum, part) => sum * 256 + Number(part), 0);
const ranges: Range[] = [], addresses = new Map<string, number>();
for await (const line of createInterface({ input: createReadStream(file).pipe(createGunzip()) })) {
  const [first, last, number, , name] = line.split("\t");
  if (!name || number === "0") continue;
  ranges.push({ first, last, number, name });
  if (!first.includes(":")) addresses.set(number, (addresses.get(number) ?? 0) + size(last) - size(first) + 1);
}

const clean = (text: string) => text.replace(/[\\\t\r\n\u0000-\u001f]/g, " ").trim();
const totals: Record<string, number> = {};
for (const { first, last, number, name } of ranges) {
  const owner = networkOwner(name, addresses.get(number) ?? 0);
  if (!owner) continue;
  totals[owner.kind] = (totals[owner.kind] ?? 0) + 1;
  process.stdout.write(`${first}\t${last}\t${owner.kind}\t${owner.name ? clean(owner.name) : "\\N"}\n`);
}
console.error(JSON.stringify({ read: ranges.length, kept: totals }));
