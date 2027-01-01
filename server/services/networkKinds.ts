/**
 * What kind of organisation runs a network, judged from the name it is registered under.
 * `firm` is a bank, law firm, regulator, university or similar. `company` is any other company with its own network,
 * and some of those are small internet companies. `hosting` is a data centre, where programs run and people do not.
 * Everything else gives null and is never recorded: internet providers, company security services that hide the real
 * network, and names that could be a person's. A word that is also a surname (Banks, Goldman, Law) is never enough alone.
 */
export type NetworkKind = "firm" | "company" | "hosting";
export interface NetworkOwner { kind: NetworkKind; name: string | null }

const any = (...parts: string[]) => new RegExp(parts.join("|"), "i");
const GATEWAY = any("zscaler", "netskope", "cloudflare", "akamai", "fastly", "palo[ -]alto net", "forcepoint", "menlo sec", "\\bcisco", "opendns", "\\biboss", "\\bapple inc", "cato net", "prolexic");
/** Says data centre whatever else is in the name, so "Capital Online Data Service" is not taken for a firm. */
const SURELY_HOSTING = any("hosting", "hosted", "cloud", "data ?cent(er|re)", "data service", "\\bvps\\b", "servers?\\b", "colocation", "dedicated");
const HOSTING = any(
  "\\bhost", "\\bamazon", "google(?!.fiber)", "microsoft", "digitalocean", "hetzner", "\\bovh", "linode", "vultr", "constant company", "leaseweb", "contabo", "tencent", "alibaba", "aliyun", "huawei", "bytedance",
  "byteplus", "\\boracle", "scaleway", "m247", "datacamp", "cdn77", "hostinger", "godaddy", "namecheap", "\\bionos", "rackspace", "equinix", "softlayer", "kamatera", "g-?core labs", "baidu", "\\bproxy", "\\bvpn",
);
const TELECOMS = any("tele(com|fon|phone|net|kom|comun)", "broadband", "\\bisp\\b", "wideopenwest", "internet (service|provider|exchange)", "cable", "wireless", "mobile", "\\bfib(er|re)\\b");
/** Nobody is called these, so they are enough by themselves. */
const INSTITUTION = any(
  "\\bbank\\b", "\\bbanco\\b", "banca\\b", "\\bbanque\\b", "bancorp", "sparkasse", "raiffeisen", "insurance", "assurance", "assicura", "versicherung", "seguros", "\\bfinanc(e|ial)\\b", "securities", "investments?\\b", "asset management",
  "\\bpensions?\\b", "\\bllp\\b", "\\blaw (firm|office|offices|school|society)\\b", "solicitors", "attorneys", "advocates", "universi", "\\bcollege\\b", "\\bschools?\\b", "\\binstitut", "\\bminist(ry|erio|ere|erie)\\b",
  "government", "regulator", "\\bauthority\\b", "\\bcommission\\b", "\\bcouncil\\b", "parliament", "treasury", "stock exchange", "\\bbourse\\b", "\\bpolice (service|department|force)\\b",
  "hsbc", "barclays", "lloyds", "natwest", "citigroup", "goldman sachs", "morgan stanley", "deloitte", "kpmg", "pricewaterhouse", "\\bpwc\\b", "ernst ?& ?young", "accenture", "mastercard", "paypal", "refinitiv", "thomson reuters",
);
/** Could be a surname or an ordinary word, so these count only in a registered company's name. */
const WITH_SUFFIX = any("\\bcapital\\b", "financ", "finanz", "invest", "wealth", "\\bfunds?\\b", "\\blaw\\b", "\\blegal\\b", "payments?\\b", "santander", "\\bgoldman\\b", "nomura", "\\bvisa\\b", "bloomberg", "moody'?s?\\b", "mckinsey", "\\bbank");
const PROVIDER = any(
  "tele", "broadband", "internet", "mobile", "cellular", "cable", "fib(er|re)", "optic", "wireless", "\\bisp\\b", "communicat", "comunica", "\\bcomm?s?\\b", "network", "net\\b", "satellite", "vodafone", "orange", "comcast",
  "verizon", "at&t", "sky uk", "virgin media", "talktalk", "gigaclear", "hutchison", "\\bkcom\\b", "airtel", "\\bjio\\b", "online", "wi-?fi", "link\\b", "provedor", "provider", "digital", "\\bdata\\b", "\\bit\\b", "tech",
  "systems", "solutions", "informatica", "comput", "software",
);
const COMPANY = /\b(ltd|limited|inc|llc|lp|plc|corp|corporation|company|gmbh|ag|s\.?a|sas|sarl|b\.?v|n\.?v|s\.?p\.?a|s\.?c\.?p\.?a|s\.?r\.?l|ab|a\/s|oyj?|pty|pte|bhd|kg|group|holdings?)\.?$/i;
/** A network this large belongs to an internet provider, whatever its name says. */
const PROVIDER_SIZE = 300_000;

/** "HSBC-UK HSBC Bank plc" and "NETSKOPE - Netskope Inc" both start with a code that means nothing to a reader. A first word that could be the name itself stays. */
export function networkName(registered: string): string {
  const text = registered.replace(/\s+/g, " ").trim(), dash = text.indexOf(" - "), before = text.slice(0, dash);
  let name = text;
  if (dash > 0 && (!before.includes(" ") || before === before.toUpperCase())) name = text.slice(dash + 3);
  else {
    const space = text.indexOf(" "), code = text.slice(0, space), rest = text.slice(space + 1);
    const isCode = /[_\d]/.test(code) || (code.includes("-") && (code === code.toUpperCase() || /-as$/i.test(code))) || rest.toLowerCase().startsWith(code.toLowerCase());
    if (space > 0 && rest.includes(" ") && isCode) name = rest;
  }
  // Some are registered as the same name twice.
  const [once, again] = name.split(" - ");
  return (once === again ? once : name).trim().slice(0, 80).trim();
}

export function networkOwner(registered: string, addresses: number): NetworkOwner | null {
  const name = networkName(registered), isCompany = COMPANY.test(name);
  if (!name || GATEWAY.test(registered)) return null;
  if (SURELY_HOSTING.test(registered)) return { kind: "hosting", name: null };
  if (!TELECOMS.test(registered) && (INSTITUTION.test(name) || (isCompany && WITH_SUFFIX.test(name)))) return { kind: "firm", name };
  if (HOSTING.test(registered)) return { kind: "hosting", name: null };
  return isCompany && addresses < PROVIDER_SIZE && !PROVIDER.test(registered) ? { kind: "company", name } : null;
}
