import { Banknote, CandlestickChart, Landmark, PiggyBank, Search, ShieldCheck, Umbrella } from "lucide-react";
import { getOfficialAuthorityLogo, normalizeAuthorityHost } from "../data/authorityLogoFiles.js";
import { LIVE_REGULATOR_NAV_ITEMS } from "../data/regulatorCoverage.js";
import { REGULATOR_LOGO_FILES } from "../data/regulatorLogoFiles.js";
import { getRenderableOfficialRegulatorLogo } from "../data/regulatorLogos.js";
import type { RegulatorySignalAuthority, RegulatorySignalRole } from "../data/regulatorySignal.js";
import { RegulatorMark } from "./RegulatorMark.js";
import "../styles/authority-mark.css";

/**
 * A visual signifier beside each authority.
 *
 * Three rules, in order:
 * 1. If the authority matches one of the tracked regulators (by exact normalised
 *    name or dedicated official website host) and we hold its official logo,
 *    draw that official logo.
 * 2. Else if we hold a verified official authority logo for its exact website
 *    host in `authorityLogoFiles.ts`, draw that logo.
 * 3. Otherwise draw a quiet mandate icon (central bank, securities, insurance,
 *    pensions, or financial intelligence).
 */

const MANDATE_ICON: Record<RegulatorySignalRole, typeof Landmark> = {
  central_banking: Landmark,
  prudential_supervision: ShieldCheck,
  securities: CandlestickChart,
  insurance: Umbrella,
  pensions: PiggyBank,
  financial_intelligence: Search,
};

/**
 * Shared parent portals or third-party asset CDNs that must never be used to
 * identify a single regulator by hostname alone.
 */
const EXCLUDED_LOGO_HOSTS = new Set([
  "gov.uk",
  "assets.publishing.service.gov.uk",
  "cdn.cookielaw.org",
  "ucarecdn.com",
  "fsa.go.jp",
]);

function normalise(value: string): string {
  return value.toLowerCase().replace(/[^a-z]/g, "").replace(/^the/, "");
}

/** Built once: 643 authorities × 80-odd regulators is not worth repeating per render. */
const REGULATOR_BY_NAME = new Map<string, string>();
const REGULATOR_BY_HOST = new Map<string, string>();
for (const regulator of LIVE_REGULATOR_NAV_ITEMS) {
  for (const candidate of [regulator.fullName, regulator.name]) {
    const key = normalise(candidate);
    if (key && !REGULATOR_BY_NAME.has(key)) REGULATOR_BY_NAME.set(key, regulator.code);
  }
  const logo = REGULATOR_LOGO_FILES[regulator.code];
  if (logo?.sourceType === "official-site") {
    const host = normalizeAuthorityHost(logo.sourceUrl);
    if (
      host &&
      !EXCLUDED_LOGO_HOSTS.has(host) &&
      !host.endsWith(".gov.uk") &&
      !REGULATOR_BY_HOST.has(host)
    ) {
      REGULATOR_BY_HOST.set(host, regulator.code);
    }
  }
}

/** The tracked regulator whose official logo we may draw for this authority, if any. */
export function officialLogoRegulatorCode(authorityName: string, website?: string | null): string | null {
  const host = normalizeAuthorityHost(website);
  const code =
    REGULATOR_BY_NAME.get(normalise(authorityName)) ??
    (host ? REGULATOR_BY_HOST.get(host) : undefined);
  if (!code) return null;
  return getRenderableOfficialRegulatorLogo(code, "light", "small") ? code : null;
}

export function AuthorityMark({ authority }: { authority: RegulatorySignalAuthority }) {
  const code = officialLogoRegulatorCode(authority.name, authority.website);
  if (code) {
    return <RegulatorMark regulator={code} label={authority.name} size="small" className="authority-mark__logo" />;
  }

  const authorityLogo = getOfficialAuthorityLogo(authority.website);
  if (authorityLogo) {
    return (
      <span
        className={`authority-mark__logo authority-mark__official${authorityLogo.backgroundMode === "light-box-required" ? " authority-mark__official--boxed" : ""}`}
      >
        <img
          src={authorityLogo.assetPath}
          alt=""
          className="authority-mark__img"
          loading="lazy"
          decoding="async"
        />
      </span>
    );
  }

  const roles = authority.mandate.length ? authority.mandate : authority.roles;
  const Icon = MANDATE_ICON[roles[0] as RegulatorySignalRole] ?? Banknote;
  return (
    <span className="authority-mark" aria-hidden="true">
      <Icon size={14} strokeWidth={2} />
    </span>
  );
}

export default AuthorityMark;
