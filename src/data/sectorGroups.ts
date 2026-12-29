// Exact evidence labels only. A job title, notice type or party name is not a sector.
export const aliases: Record<string, readonly string[]> = {
  "Banking": ["bank", "banking", "banking organization", "credit institution", "instituciones de banca de desarrollo", "instituciones de banca múltiple", "institución de banca múltiple", "major bank", "oficinas de representación y agencias de bancos extranjeros"],
  "Payments": ["instituciones de fondos de pago electrónico", "instituciones de fondos pago electrónico", "money transfer companies", "participantes en redes de medios de disposición relevantes", "payment card issuers", "payment service provider", "payments", "payments firm", "transmisores de dinero"],
  "Fintech": ["fintech", "instituciones de financiamiento colectivo"],
  "Fintech or payments": ["fintech/payment services"],
  "Crypto": ["crypto", "crypto asset service provider", "virtual asset service provider"],
  "Investments": ["asesores de inversión", "asesores en inversión", "asesores en inversión personas fisicas", "asesores en inversión personas físicas", "asesores en inversión personas morales", "asesores en inversión personas morales no independientes", "fondos de inversión", "fondos de inversión de capitales", "fund manager", "investment", "investment firm", "investment fund managers", "sociedades operadoras de fondos de inversión en instrumentos de deuda y de renta variable", "sociedades de inversión de renta variable", "sociedades distribuidoras de acciones de fondos de inversión", "sociedades distribuidoras de acciones de sociedades de inversión", "sociedades distribuidoras integrales de acciones de sociedades de inversión", "sociedades operadoras de fondos de inversión", "sociedades operadoras de fondos de inversión de capitales", "sociedades operadoras de sociedades de inversión de renta variable e instrumentos de deuda", "sociedades operadoras limitadas de fondos de inversión", "sociedades y entidades financieras distribuidoras de acciones de fondos de inversión"],
  "Securities and capital markets": ["listed company", "bolsas de valores", "casa de bolsa", "casas de bolsa", "capital market entity", "capital market operator", "contrapartes centrales de valores", "credit rating agency", "emisoras", "instituciones calificadoras de valores", "instituciones para el depósito de valores", "listed company", "organismos autorregulatorios del mercado de valores", "proveedores de precios", "securities", "securities brokers and market operators", "sociedades que administren sistemas para facilitar operaciones con valores", "trade repository"],
  "Insurance": ["insurance", "insurance company", "insurance companies", "insurer", "ufficio centrale italiano"],
  "Credit and lending": ["consumer credit firm", "credit union", "credit cooperatives", "factoring companies", "federaciones de entidades de ahorro y crédito popular", "leasing companies", "mortgage lenders", "sociedades cooperativas de ahorro y prestamo", "sociedades cooperativas de ahorro y préstamo", "sociedades financieras de objeto multiple, entidades no reguladas", "sociedades financieras de objeto multiple, entidades reguladas", "sociedades financieras de objeto múltiple", "sociedades financieras de objeto múltiple, entidades no reguladas", "sociedades financieras populares", "sociedades financieras de objeto limitado", "sociedades de ahorro y préstamo", "uniones de crédito"],
  "Currency exchange": ["centros cambiarios", "casas de cambio", "currency exchange houses"],
  "Pensions": ["pension fund managers", "pension schemes", "pension trustee or scheme"],
  "Trust services": ["trust office"],
  "Financial services (unspecified)": ["bank or financial institution", "banks and financial institutions", "empresas de servicios complementarios o conexos de banca", "empresas de servicios complementarios o conexos de grupos financieros", "empresas de servicios complementarios o conexos de organizaciones auxiliares", "fideicomisos públicos de fomento económico financiero", "finance insurance and credit", "financial entity", "financial institution", "financial services", "fondo de supervisión auxiliar de sociedades cooperativas de ahorro y préstamo", "sociedades controladoras de grupos financieros", "sociedades de información crediticia", "supervised financial institution"],
  "Accounting and audit": ["accountancy scheme / audit", "accountancy scheme / non-audit", "audit enforcement procedure / audit", "auditores externos"],
  "Legal services": ["legal", "notaries and registrars"],
  "Real estate": ["land or property services", "property", "real estate brokers and developers"],
  "Technology and telecoms": ["online technology and telecoms", "technology", "telecommunications"],
  "Public services": ["central government", "criminal justice", "local government", "regulators"],
  "Health and social care": ["health", "pharmaceutical", "social care"],
  "Education": ["education", "education and childcare"],
  "Charities and non-profits": ["charitable and voluntary", "non profit"],
  "Energy and utilities": ["energy", "utilities"],
  "Retail and manufacturing": ["national retail sales", "retail and manufacture"],
  "Other industries": ["almacenes generales de depósito", "appraiser", "auction houses", "cash-in-transit companies", "casinos and gaming operators", "customs agents", "free trade zone users", "hospitality", "maritime", "marketing", "media", "professional sports organisations", "transport and leisure", "freelance marketing"],
};
export const UNCLASSIFIED = "Unclassified";
export const UNKNOWN_SECTOR = "Sector not recorded";
export const SECTOR_GROUPS: readonly string[] = [...Object.keys(aliases), UNCLASSIFIED, UNKNOWN_SECTOR];
const index = new Map<string,string>();
for (const [group, labels] of Object.entries(aliases)) {
  for (const label of [group.toLowerCase(), ...labels]) index.set(label,group);
}
export function sectorGroup(label?: string | null, regulator?: string) {
  // BDI assigns this placeholder to every subject, including people.
  if (regulator === "BDI" && label === "Credit Institution") return UNCLASSIFIED;
  const key = label?.trim().toLowerCase();
  return !key || key === "n/a" || key === UNKNOWN_SECTOR.toLowerCase() ? UNKNOWN_SECTOR : index.get(key) ?? UNCLASSIFIED;
}
/** The sector the server gave a record, which also knows UK firms by name, or else the one its category says. */
export const recordSector = (record: { sector?: string | null; firm_category: string | null; regulator: string }) => record.sector || sectorGroup(record.firm_category, record.regulator);
export function selectedSector(label?: string | null) {
  return !label || label === "All" ? "All" : label.split(",").map(part => sectorGroup(part)).join(",");
}
