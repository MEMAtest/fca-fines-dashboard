/**
 * What kind of organisation runs a network, judged from the name it is registered under.
 * `firm` is a bank, law firm, regulator, university or similar. `company` is any other company with its own network,
 * and some of those are small internet companies. `hosting` is a data centre, where programs run and people do not.
 * Everything else gives null and is never recorded: internet providers, company security services that hide the real
 * network, and names that could be a person's.
 */
export type NetworkKind = "firm" | "company" | "hosting";
export interface NetworkOwner { kind: NetworkKind; name: string | null }

const any = (...parts: string[]) => new RegExp(parts.join("|"), "i");
const GATEWAY = any("zscaler", "netskope", "cloudflare", "akamai", "fastly", "palo[ -]alto net", "forcepoint", "menlo sec", "\\bcisco", "opendns", "\\biboss", "\\bapple inc", "cato net", "prolexic");
const HOSTING = any(
  "hosting", "hosted", "\\bhost", "cloud", "data ?cent(er|re)", "\\bvps\\b", "servers?\\b", "colocation", "\\bamazon", "google(?!.fiber)", "microsoft", "digitalocean", "hetzner", "\\bovh", "linode", "vultr",
  "constant company", "leaseweb", "contabo", "tencent", "alibaba", "aliyun", "huawei", "bytedance", "byteplus", "\\boracle", "scaleway", "m247", "datacamp", "cdn77", "hostinger", "godaddy", "namecheap", "\\bionos",
  "rackspace", "equinix", "softlayer", "kamatera", "g-?core labs", "ucloud", "baidu", "dedicated", "\\bproxy", "\\bvpn",
);
const TELECOMS = any("tele(com|fon|phone|net|kom|comun)", "broadband", "\\bisp\\b", "wideopenwest", "internet (service|provider|exchange)", "cable", "wireless", "mobile", "\\bfib(er|re)\\b");
const FIRM = any(
  "\\bbank", "banc[ao]?\\b", "sparkasse", "raiffeisen", "banque", "bancorp", "\\bcapital\\b", "insurance", "assurance", "assicura", "versicherung", "seguros", "financ", "finanz", "securities", "investment", "investor", "asset management", "wealth",
  "\\bfunds?\\b", "pension", "\\bllp\\b", "\\blaw\\b", "\\blegal\\b", "solicitor", "advocat", "attorney", "deloitte", "kpmg", "pricewaterhouse", "\\bpwc\\b", "\\bernst\\b", "accenture", "mckinsey", "universi", "\\bcollege\\b",
  "\\bschools?\\b", "\\binstitut", "minist(ry|er)", "government", "regulator", "authority", "commission", "council", "parliament", "treasury", "\\bpayments?\\b", "stock exchange", "bourse", "hsbc", "barclays", "lloyds", "natwest",
  "santander", "citigroup", "goldman", "morgan stanley", "nomura", "mastercard", "\\bvisa\\b", "paypal", "bloomberg", "refinitiv", "thomson reuters", "moody", "\\bpolice\\b",
);
const PROVIDER = any(
  "tele", "broadband", "internet", "mobile", "cellular", "cable", "fib(er|re)", "wireless", "\\bisp\\b", "communicat", "comunica", "\\bcomm?s?\\b", "network", "net\\b", "satellite", "vodafone", "orange", "comcast", "verizon",
  "at&t", "sky uk", "virgin media", "airtel", "\\bjio\\b", "online", "wi-?fi", "link\\b", "provedor", "provider", "digital", "\\bdata\\b", "\\bit\\b", "tech", "systems", "solutions", "informatica", "comput", "software",
);
const COMPANY = /\b(ltd|limited|inc|llc|plc|corp|corporation|company|gmbh|ag|s\.?a|sas|sarl|b\.?v|n\.?v|s\.?p\.?a|s\.?r\.?l|ab|a\/s|oyj?|pty|pte|bhd|kg|group|holdings?)\.?$/i;
/** A network this large belongs to an internet provider, whatever its name says. */
const PROVIDER_SIZE = 300_000;

/** "HSBC-UK HSBC Bank plc" and "NETSKOPE - Netskope Inc" both start with a short code that means nothing to a reader. */
export function networkName(registered: string): string {
  const text = registered.replace(/\s+/g, " ").trim(), dash = text.indexOf(" - ");
  let name = text;
  if (dash > 0 && (!text.slice(0, dash).includes(" ") || text.slice(0, dash) === text.slice(0, dash).toUpperCase())) name = text.slice(dash + 3);
  else {
    const [code, ...rest] = text.split(" ");
    const after = rest.join(" ");
    const isCode = /[-_]/.test(code) || /\d/.test(code) || code === code.toUpperCase() || after.toLowerCase().startsWith(code.toLowerCase());
    if (rest.length >= 2 && isCode) name = after;
  }
  // Some are registered as the same name twice.
  const [once, again] = name.split(" - ");
  return (once === again ? once : name).trim().slice(0, 80).trim();
}

export function networkOwner(registered: string, addresses: number): NetworkOwner | null {
  const name = networkName(registered);
  if (!name || GATEWAY.test(registered)) return null;
  if (FIRM.test(name) && !TELECOMS.test(registered)) return { kind: "firm", name };
  if (HOSTING.test(registered)) return { kind: "hosting", name: null };
  if (PROVIDER.test(registered) || addresses >= PROVIDER_SIZE || !COMPANY.test(name)) return null;
  return { kind: "company", name };
}
