import { load } from "cheerio";
import { parse } from "csv-parse/sync";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { resolveCountry, getCountryByIso2 } from "../../src/data/countries.js";
import { origins, type Origin } from "./evidenceOrigins.js";
import { recordedCrime } from "./recordedCrime.js";
import { surveyRows } from "./findex.js";

const digest = (input: string | Buffer) => createHash("sha256").update(input).digest("hex");
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();
function ensure(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}
const synonyms: Record<string, string> = {
  Kiribati: "KI",
  Naoero: "NR",
  "Republic of Moldova": "MD",
  "St. Kitts and Nevis": "KN",
  "St. Lucia": "LC",
  "St. Vincent and the Grenadines": "VC",
  "United Republic of Tanzania": "TZ",
  Congo: "CG",
  "Bolivia (Plurinational State of)": "BO",
  "Venezuela (Bolivarian Republic of)": "VE",
  "Iran (Islamic Republic of)": "IR",
  "Micronesia (Federated States of)": "FM",
  "Netherlands (Kingdom of the)": "NL",
  "Bahamas (The)": "BS",
  "Democratic People's Republic of Korea (DPRK)": "KP",
  "Democratic People’s Republic of Korea (North Korea)": "KP",
  "Democratic People’s Republic of Korea (DPRK)": "KP",
  "Afghanistan/the Taliban": "AF",
  "United Kingdom of Great Britain and Northern Ireland": "GB",
};
function code(name: string) {
  const key = Object.prototype.hasOwnProperty.call(synonyms, name) ? synonyms[name] : name;
  if (["KI", "FM"].includes(key)) return key; // retained separately; never assigned to a neighbour
  const hit = resolveCountry(key);
  ensure(hit, "Unmapped country: " + name);
  return hit.iso2;
}
const csv = (s: string): string[][] => parse(s, { bom: true, skip_empty_lines: true });
function table(s: string) {
  const $ = load(s);
  return $("tr")
    .toArray()
    .map((tr) =>
      $(tr)
        .children("th,td")
        .toArray()
        .map((td) => tidy($(td).text())),
    );
}
function iso(date: string) {
  const clean = date.replace(/\s+(?:a|A|AA|d)$/, "");
  ensure(/^\d\d? [a-zA-Z]+ \d{4}$/.test(clean), "Unexpected date " + date);
  return new Date(clean + " UTC").toISOString().slice(0, 10);
}
function unique<T>(rows: [string, T][]) {
  ensure(new Set(rows.map(([c]) => c)).size === rows.length, "Duplicate source identity");
  return Object.fromEntries(rows.sort(([a], [b]) => a.localeCompare(b)));
}
export function euTable(s: string) {
  const [header, ...rows] = table(s);
  ensure(
    header?.join("|") === "High-risk third country|Date of entry into force" && rows.length >= 15,
    "Incomplete EU table",
  );
  return unique(rows.map(([country, date]) => [code(country), iso(date)]));
}
function treaty(s: string) {
  const $ = load(s);
  const head = $("tr").filter(
    (_, tr) => $(tr).children().length === 3 && tidy($(tr).children().first().text()) === "Participant",
  );
  ensure(head.length === 1 && head.text().includes("Ratification"), "Treaty table changed");
  const entries: [string, string][] = [];
  for (const tr of head.nextAll("tr").toArray()) {
    const [name, , action] = $(tr)
      .children()
      .toArray()
      .map((c) => tidy($(c).text()));
    if (!action || name === "European Union") continue;
    entries.push([code(name.replace(/ [\d, ]+$/, "")), iso(action)]);
  }
  ensure(entries.length > 165, "Truncated treaty table");
  return unique(entries);
}
export function eoir(s: string) {
  const [header, ...rows] = csv(s);
  ensure(
    header[0] === "Jurisdiction" &&
      header[2].includes("Overall") &&
      header[3].includes("Ownership") &&
      rows.length >= 300,
    "OECD schema changed",
  );
  const history: Record<string, { year: number; overall: string; ownership: string }[]> = {};
  for (const [name, year, overall, ownership] of rows) {
    if (!name.includes("(Round 2")) continue;
    const id = /^:([a-z]{2}):/.exec(name)?.[1]?.toUpperCase();
    ensure(
      id && (getCountryByIso2(id) || ["FO", "GL", "FM"].includes(id)) && /^20\d{2}$/.test(year),
      "Review OECD mapping " + name,
    );
    if (overall.startsWith("Phase 1 only")) continue;
    for (const rating of [overall, ownership])
      ensure(
        /^(Compliant|Largely Compliant|Partially Compliant|Non-Compliant)$/.test(rating),
        "Review rating " + rating,
      );
    const reviews = (history[id] ??= []);
    ensure(!reviews.some((r) => r.year === Number(year)), "Same-year OECD reviews " + id);
    reviews.push({ year: Number(year), overall, ownership });
    reviews.sort((a, b) => a.year - b.year);
  }
  ensure(Object.keys(history).length > 120, "Partial EOIR");
  return history;
}
function programmes(raw: (id: Origin) => string) {
  function lists(id: "ca" | "au", selector: string) {
    const $ = load(raw(id));
    return $(selector)
      .toArray()
      .map((ul) =>
        $(ul)
          .children("li")
          .toArray()
          .map((li) => tidy($(li).text())),
      );
  }
  const canada = lists("ca", "main .well ul")[0];
  ensure(
    canada.includes("Belarus") && canada.includes("Zimbabwe") && !canada.includes("Liberia"),
    "Canada current/repealed lists changed",
  );
  const australia = lists("au", "main article ul");
  const excluded = [
    "Al Shabaab",
    "Counter-Terrorism",
    "ISIL (Da'esh) and Al-Qaida",
    "Former Federal Republic of Yugoslavia",
  ];
  ensure(
    australia.length === 4 && australia[1].includes("Russia/Ukraine") && australia[3].includes("Syria"),
    "Australia schema changed",
  );
  const au = [...australia[0], ...australia[1], ...australia[3]].filter((n) => !excluded.includes(n));
  const $ = load(raw("ch"));
  const state = JSON.parse($("#__NUXT_DATA__").text());
  const titles: string[] = state
    .filter((v: { metaInfos?: number; linkLabel?: number }) => v?.metaInfos && v?.linkLabel)
    .map((v: { title: number }) => tidy(state[v.title]));
  const swiss: Record<string, string> = {
    // SECO /de/massnahmen-gegenueber-kongo explicitly names the Democratic Republic.
    Kongo: "CD",
    "Russland / Situation in der Ukraine": "RU UA",
    Irak: "IQ",
    Libyen: "LY",
    Nordkorea: "KP",
    Belarus: "BY",
    Nicaragua: "NI",
    Sudan: "SD",
    Iran: "IR",
    Moldau: "MD",
    Südsudan: "SS",
    Syrien: "SY",
    Somalia: "SO",
    Myanmar: "MM",
    "Zentralafrikanische Republik": "CF",
    Guatemala: "GT",
    Burundi: "BI",
    "Guinea-Bissau": "GW",
    Jemen: "YE",
    Haiti: "HT",
    Venezuela: "VE",
    Guinea: "GN",
    Simbabwe: "ZW",
    Libanon: "LB",
  };
  const jp = table(raw("jp")).map((row) => row[0]);
  // Only explicit geographic headings. No mapping by the nationality of named people.
  const japan: Record<string, string> = {
    イラク前政権: "IQ",
    コンゴ民主共和国: "CD",
    スーダンにおける: "SD",
    北朝鮮のミサイル: "KP",
    ソマリアに対する: "SO",
    リビアのカダフィ: "LY",
    シリアのアル: "SY",
    ロシア連邦の特定銀行: "RU",
    資産凍結等の措置の対象となるベラルーシ: "BY",
    中央アフリカ共和国: "CF",
    イエメン共和国: "YE",
    南スーダン: "SS",
    イランの拡散: "IR",
    マリ共和国: "ML",
    ハイチにおける: "HT",
  };
  ensure(
    Object.keys(japan).every((prefix) => jp.some((title) => title?.startsWith(prefix))),
    "Japan headings changed",
  );
  ensure(
    Object.keys(swiss).every((title) => titles.includes(title)),
    "Swiss directory changed",
  );
  return {
    ca: canada.map((name) => code(name.replace(/ \(linked to .+$/, ""))).sort(),
    au: au.flatMap((name) => (name === "Russia/Ukraine" ? ["RU", "UA"] : [code(name)])).sort(),
    ch: Object.values(swiss)
      .flatMap((v) => v.split(" "))
      .sort(),
    jp: Object.values(japan).sort(),
  };
}

export function fincen(s: string) {
  const rows = table(s);
  ensure(
    rows.length >= 35 && rows[0][3] === "Final Rule" && rows[0][4] === "Rescinded",
    "FinCEN schema changed",
  );
  const named: Record<string, string> = {
    "Burma****": "MM",
    "Democratic People’s Republic of Korea": "KP",
    "Islamic Republic of Iran": "IR",
  };
  ensure(
    s.includes("conditional-exception-to-bank-secrecy-act-regulations-relating-to-the-burma"),
    "Check Myanmar exception",
  );
  return unique(
    Object.entries(named).map(([label, id]) => {
      const hit = rows.filter((row) => row[0] === label);
      ensure(
        hit.length === 1 && /^(\d{1,2}\/){2}\d{4}$/.test(hit[0][3]) && ["", "---"].includes(hit[0][4]),
        "Review rule " + id,
      );
      const [m, d, y] = hit[0][3].split("/");
      return [id, [y, m.padStart(2, "0"), d.padStart(2, "0")].join("-")];
    }),
  );
}

export function panamaReports(licence: string, data: Buffer) {
  const {result} = JSON.parse(licence);
  ensure(result.id === "e1c36a93-0f51-4373-8e59-941e49a461e2" && result.license_id === "cc-by"
    && result.resources.some((r:{url:string;format:string}) => r.url === origins.panamaFraud && r.format === "CSV"),
    "Check Panama reuse licence and CSV source");
  const [header, ...rows]: string[][] = parse(data.toString("latin1"), {delimiter:";",skip_empty_lines:true});
  ensure(header.join(";") === "DENUNCIA;AÑO;Mes;ÁREA GEOGRÁFICA;DELITO GENÉRICO;DELITO ESPECÍFICO", "Check Panama columns");
  const months = ["enero","febrero","marzo","abril","mayo","junio"];
  const counts = months.map(()=>0);
  let software = 0;
  for (const [type,year,month,,,offence] of rows) {
    const index = months.indexOf(month);
    ensure(type === "Denuncia" && year === "2026" && index >= 0 && /^Art\. 22[0-6] - /.test(offence), "Unknown Panama record");
    counts[index]++;
    if (offence.startsWith("Art. 226 - ")) software++;
  }
  // Independently reconciled with the PGN November 2026 bulletin, table 1.
  ensure(counts.join() === "575,523,615,566,555,561" && software === 149, "Review revised Panama figures");
  return { reports:rows.length, software };
}

export function compile(dir: string) {
  const files = readdirSync(dir);
  const meta = {} as Record<Origin, { url: string; hash: string; at: string; fingerprint: string }>;
  const data = {} as Record<Origin, Buffer>;
  const raw = (id: Origin) => data[id].toString("utf8");
  for (const id of Object.keys(origins) as Origin[]) {
    const file = files
      .filter((f) => f.startsWith(id + "-") && f.endsWith(".json"))
      .sort()
      .pop();
    ensure(file, "No capture: " + id);
    const { hash, url, at } = JSON.parse(readFileSync(join(dir, file), "utf8"));
    ensure(
      url === origins[id] && /^[a-f0-9]{64}$/.test(hash) && new Date(at).toISOString() === at,
      "Invalid metadata: " + id,
    );
    const buf = (data[id] = readFileSync(join(dir, hash)));
    ensure(digest(buf) === hash, "SHA-256 mismatch: " + id);
    meta[id] = { url, hash, at, fingerprint: hash };
  }
  const mark = (id: Origin, value: unknown) => {
    meta[id].fingerprint = digest(JSON.stringify(value));
  };
  for (const id of ["vg","bm","ky","bs"] as const) {
    ensure(raw(id).startsWith("%PDF-") && data[id].length > 100000, "Missing assessment " + id);
  }
  for (const id of ["je","gg"] as const) {
    const $ = load(raw(id));
    const content = tidy($("h1,h2,p").text());
    ensure(content.includes(id === "je" ? "Money Laundering (2023)" : "December 2023"), "Check assessment index " + id);
    mark(id, [content, $("a[href]").toArray().map(a => $(a).attr("href")).filter(h => /NRA|assessment|\.pdf/i.test(h!))]);
  }
  const offences = recordedCrime(raw("estat"));
  const panama = panamaReports(raw("panamaLicence"),data.panamaFraud);
  const pkg = JSON.parse(raw("panamaLicence")).result;
  mark("panamaLicence",[pkg.id,pkg.license_id,pkg.metadata_modified]);
  mark("estat", offences);
  ensure(meta.glossary.hash === "8eb99754e6e18d6831c133cc743d8207cc657baedc3447588a574fd3d935f923", "Review Findex question definitions");
  const findex = surveyRows(raw("findex"));
  ensure(Object.keys(findex).length >= 75, "Incomplete Findex data");
  mark("findex", findex);
  const sg = load(raw("singapore"));
  const tableRows = sg("table tr").toArray().map(row => sg(row).find("th,td").toArray().map(cell => sg(cell).text().trim()));
  ensure(tableRows[0]?.[1] === "2025Numeric" && tableRows[0][2] === "2024Numeric"
    && sg("body").text().includes("Open Data Licence"), "Review Singapore years or licence");
  function series(name:string) {
    const matches = tableRows.filter(row => row[0] === name);
    ensure(matches.length === 1 && matches[0].length >= 3 && matches[0].slice(1,3).every(n=>/^\d+$/.test(n)),
      "Review Singapore series " + name);
    return {current:Number(matches[0][1]), previous:Number(matches[0][2])};
  }
  const singapore = { combined:series("Scams & Cybercrimes Cases Recorded"), scams:series("Scams") };
  ensure(singapore.scams.current <= singapore.combined.current && singapore.scams.previous <= singapore.combined.previous,
    "Review Singapore counts");
  mark("singapore", singapore);
  const eu = euTable(raw("eu"));
  mark("eu", eu);
  const notice = tidy(load(raw("notice"))("main").text());
  ensure(
    notice.includes("Iraq, Kuwait and Papua New Guinea") &&
      /delists Algeria, Côte d.Ivoire, Democratic Republic of Congo, Monaco, and Namibia/.test(notice) &&
      notice.includes("following scrutiny"),
    "EU amendment changed",
  );
  mark("notice", notice);
  const fin = fincen(raw("fin"));
  mark("fin", table(raw("fin")));
  const regimes = programmes(raw);
  for (const id of ["jp", "ca", "au"] as const) {
    const $ = load(raw(id));
    mark(id, id === "jp" ? table(raw(id)) : tidy($("main").text()));
  }
  const ch = JSON.parse(load(raw("ch"))("#__NUXT_DATA__").text());
  mark(
    "ch",
    ch
      .filter((v: { metaInfos?: number }) => v?.metaInfos)
      .map((v: { title: number; url: number }) => [ch[v.title], ch[v.url]]),
  );
  ensure(
    raw("oecdData").includes(origins.oecdm) && raw("oecdm").includes("Last update: 8 December 2026"),
    "New OECD release: review before switching",
  );
  mark("oecdm", origins.oecdm);
  const reviews = eoir(raw("csv"));
  const pa = load(raw("pa"));
  const reports = pa("a[href*='.pdf']")
    .toArray()
    .map((a) => pa(a).attr("href")!);
  const prefixes=["Guia-sobre-la-Evaluacion-Sectorial","Informe-de-Evaluacion-Nacional","Guia-de-Beneficiarios-Finales","Evaluacion-Sectorial-de-Riesgo-de-Personas","Actualizacion-del-Capitulo-V","Estrategia-nacional","Analisis-Comparativo-del-Delito","Evaluacion-Nacional-de-Riesgos"];
  ensure(
    reports.length === prefixes.length &&
      reports.every((url,i) => url.startsWith("https://cnbc.mef.gob.pa/wp-content/") && url.split("/").pop()?.startsWith(prefixes[i])),
    "Review Panama documents",
  );
  mark("pa", reports);
  for (const id of ["us", "uk", "canada", "nz"] as const) {
    const $ = load(raw(id));
    const content = tidy($("main").text());
    ensure(/national risk assessment/i.test(content), "Missing assessment " + id);
    mark(id, content);
  }
  ensure(raw("australia").startsWith("%PDF-"), "AUSTRAC PDF missing");
  const toc = treaty(raw("toc")),
    protocol = treaty(raw("protocol"));
  mark("toc", toc);
  mark("protocol", protocol);
  const sdg = JSON.parse(raw("traffic"));
  ensure(
    sdg.totalPages === 1 && sdg.totalElements === sdg.data.length && sdg.totalElements > 10000,
    "Partial trafficking data",
  );
  ensure(csv(raw("gangs"))[0][3] === "Category" && csv(raw("victims"))[0][6] === "Source", "UNODC schema");
  // Publication monitoring only for UNODC/SDG, no republishing their rows.
  const wciText = execFileSync(
    "pdftotext",
    ["-layout", "-f", "2", "-l", "4", join(dir, meta.wci.hash), "-"],
    { encoding: "utf8" },
  );
  const entries: [string, { rank: number; mentions: number }][] = [];
  for (const m of wciText.matchAll(/^\s*(\d+)\s+(\d+)\s+(.+?)\s+\d+\.\d+\s+/gm)) {
    if (Number(m[2]) >= 5) entries.push([code(tidy(m[3])), { rank: Number(m[1]), mentions: Number(m[2]) }]);
  }
  ensure(entries.length === 38, "Check WCI overall table " + entries.length);
  const wci = unique(entries);
  ensure(
    meta.ic3.hash === "7d1fe453237654d2edcf89b0dd6b8b4b2e633fc1d5d5cfbd7dad5f7c1604a0a2",
    "Recheck IC3 page 24",
  );
  const wires = {
    HK: 1858,
    MX: 1782,
    ID: 1685,
    VN: 1583,
    PH: 1538,
    CN: 1301,
    IN: 918,
    CR: 831,
    GB: 767,
    AE: 550,
  };
  const complaints = {
    CA: 7479,
    IN: 5879,
    JP: 5764,
    GB: 4106,
    DE: 3056,
    PH: 2725,
    BR: 2686,
    FR: 2326,
    CO: 2222,
    AU: 2069,
    MX: 1654,
    ZA: 1532,
    PK: 1514,
    NG: 1219,
    GR: 1205,
    IR: 1101,
    CN: 1030,
    ES: 993,
    TR: 944,
    IT: 918,
  };
  // IC3 2025 p.28, same pinned PDF as p.24. Locations of complainants.
  const territories = { AS:188, GU:171, VI:125 };
  return { meta, eu, fin, regimes, reviews, reports, toc, protocol, wci, wires, complaints, offences, panama, findex, territories, singapore };
}
