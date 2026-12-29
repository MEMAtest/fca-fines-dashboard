/**
 * Finds the industry of a record whose regulator gave no usable label. Three
 * kinds of evidence, best first: what the case says, the party's own name,
 * and a regulator that supervises only one industry. What none of them settles
 * stays unknown. Used only through sectorSql.ts.
 *
 * Patterns are PostgreSQL regular expressions. No question marks: saved alerts
 * replace the first one with a parameter.
 */
type Rule = readonly [industry: string, pattern: string];

/** What the case itself says: the law it cites, or the sector the notice names. For regulators that cover several industries. */
export const CASE_RULES: ReadonlyArray<readonly [regulator: string, ...Rule]> = [
  // FCA notices name the sector: "breaches of PRIN in the claims management sector".
  ["FCA", "Pensions", "in the (pensions|pensions and investments|funeral plans and pensions) (sector|market)"],
  ["FCA", "Insurance", "in the (general insurance[a-z &]*|life insurance[a-z &]*|insurance intermediar(y|ies)|funeral plans) (sector|market)"],
  ["FCA", "Credit and lending", "in the (consumer credit|credit brok(ing|er)|mortgages) (sector|market)|consumer credit"],
  ["FCA", "Investments", "in the (investment advi[a-z]+[a-z &]*|asset management|wealth management[a-z &]*|investments) (sector|market)|pension transfer advice"],
  ["FCA", "Banking", "in the (retail bank[a-z]*|investment bank[a-z]*|investment and retail bank|wholesale banking|corporate bank[a-z]*|retail bank, [a-z ]+|retail banking, [a-z ]+) (sector|market)"],
  ["FCA", "Payments", "in the (payment services|payment systems|e-money) (sector|market)"],
  ["FCA", "Securities and capital markets", "in the (trading firms*|trading|issuer|wholesale[a-z ]*|sponsor|recognised investment exchanges|investment banking and trading firm) (sector|market)|^market abuse|insider dealing|(for|of|to|committ[a-z]*|engag[a-z]* in) market abuse|market abuse regulation"],
  ["FCA", "Accounting and audit", "in the audit sector"],
  ["FCA", "Other industries", "claims* management"],
  ["CNBV", "Currency exchange", "centro cambiario"],
  ["CNBV", "Securities and capital markets", "\\yLMV\\y"],
  ["FSCA", "Insurance", "policyholder protection|\\y(LTIA|STIA)\\y|funeral"],
  ["FSCA", "Insurance", "(short|long)-term insurance act|\\yinsurance act"],
  ["FSCA", "Pensions", "pension funds act"],
  ["FSCA", "Investments", "collective investment schemes"],
  ["FSCA", "Securities and capital markets", "financial markets act|securities services act"],
  ["TWFSC", "Investments", "securities investment (trust|consult)|investment trust co"],
  ["TWFSC", "Insurance", "\\yinsurance"],
  ["TWFSC", "Banking", "\\y(commercial bank|bank)\\y"],
  ["TWFSC", "Securities and capital markets", "securities|futures|listed company|public company|responsible person|tender offer|insider"],
];

/** What the party's own name says it does. The first match wins, so the more exact comes first.
 * The middle item lists pieces of words: a name with none of them skips the pattern, which is slow. */
export const NAME_RULES: ReadonlyArray<readonly [industry: string, pieces: string, pattern: string]> = [
  ["Accounting and audit", "audit|account|kpmg|deloitte|pricewaterhouse|ernst|grant thornton|bdo|mazars",
    "auditor(es|ia|ía|s)\\y|\\y(certified public accountant|chartered accountants|accountants|accounting|kpmg|deloitte|pricewaterhousecoopers|ernst & young|grant thornton|bdo|mazars|auditing)\\y"],
  ["Legal services", "attorney|solicitor|advogad|abogad|law firm|notar",
    "\\y(attorneys|solicitors|advogados|abogados|law firm|notar(y|ies))\\y"],
  ["Insurance", "insur|assur|assicur|segur|poji|sigorta|versicherung|funeral|life l|life a|life & p|life and p|보험",
    "\\y(insurance|insurer|insurers|reinsurance|assurance|resseguro[s]*|reaseguros|seguros|seguradora|assicurazion[ei]|poji[sš][tť]ovna|sigorta|versicherung|funeral|life (limited|ltd|assurance|& pensions*|and pensions*))\\y|insurance|보험"],
  ["Pensions", "pensi|previd|retirement|provident|employee benef|penzij",
    "\\y(pension|pensions|pensiones|previd[eê]ncia|retirement scheme|provident fund|employee benefits|penzijn[ií])\\y"],
  ["Credit and lending", "cooperativa|sicoob|sicredi|cresol|credit|crédito|consorcio|consórcio|leasing|mercantil|factoring|hipotecari|mortgage|loans|lending|microfin|zalozna|založna|zálozna|záložna|kampeli|대부|캐피탈",
    "cooperativa.* cr[eé]dito|cooperativa de ahorro|\\y(sicoob|sicredi|cresol|credit union|cons[oó]rcios*|leasing|arrendamento mercantil|factoring|mutuos hipotecarios|mortgage|loans|lending|cash loans|microfinance|cr[eé]dito,* *financiamento|sociedade de cr[eé]dito|z[aá]lo[zž]na|kampeli[cč]ka)\\y|대부|캐피탈"],
  ["Securities and capital markets", "corretora",
    "corretora.*c[aâ]mbio.*(t[ií]tulos|valores)"],
  ["Currency exchange", "cambio|câmbio|exchange|de change|směn|smen",
    "\\y(casa de c[aâ]mbio|casas de cambio|corretora de c[aâ]mbio|exchange house|money exchange|bureau de change|bureaux de change|sm[eě]n[aá]rna)\\y"],
  ["Crypto", "crypto|bitcoin|virtual asset|blockchain|binance|coinbase|kraken|payward|terraform|nexo|celsius|blockfi|ripple|bittrex|bitfinex|tether|ftx|genesis global|poloniex",
    "crypto|bitcoin|virtual asset|blockchain|\\y(binance|coinbase|kraken|payward|terraform (labs|and)|nexo capital|celsius network|blockfi|ripple labs|bittrex|bitfinex|tether|ftx|genesis global|poloniex)\\y"],
  ["Payments", "pagamento|payment|money transfer|remittance|pago",
    "\\y(institui[cç][aã]o de pagamento[s]*|payment institution|payment services|payments|money transfer|remittance|remittances|instituc[ií]on de pago)\\y"],
  ["Securities and capital markets", "securities|futures|stockbrok|stock exch|corretora|distribuidora|dtvm|ctvm|valores|bolsa|clasificadora|cenn|menkul|증권",
    "\\y(securities|futures|stockbrokers|stock exchange|corretora de (t[ií]tulos|valores)|distribuidora de t[ií]tulos|dtvm|ctvm|t[ií]tulos e valores|corredores de bolsa|casa de bolsa|clasificadora de riesgo|obchodn[ií]k s cenn[yý]mi pap[ií]ry|menkul)\\y|증권"],
  ["Banking", "bank|banco|banque|banca|bancorp|bancshares|caixa|building soc|sporitelna|spořitelna|savings|은행",
    "\\y(bank|banks|banka|bankas[iı]|bankasi|banco|banque|banca|bancorp|bancshares|caixa econ[oô]mica|unibanco|building society|spo[rř]itelna|savings and loan)\\y|은행"],
  ["Investments", "asset man|fund|fondo|sicav|raif|wealth|investment|capital man|investi|portf|gestora|자산운용|투자자문",
    "\\y(asset management|fund|funds|fundo|fundos|fondo de inversi[oó]n|general de fondos|sicav|raif|wealth management|wealth|investment management|investment managers|investment fund|capital management|fund management|fund managers|investi[cč]n[ií] (fond|spole[cč]nost)|equity fund|portf[oö]y|gestora de recursos)\\y|자산운용|투자자문"],
  ["Trust services", "trust|fiduciar|corporate serv|service provider",
    "\\y(trust company|trustees|trustee|trust services|fiduciar[yi]|corporate services|company service provider)\\y"],
  ["Real estate", "estate|realt|propert|inmobil|imobil|incorporadora|homes",
    "\\y(estate agents*|estate agency|real estate|realty|realtors|properties|property|inmobiliaria|imobili[aá]ri[ao]|incorporadora|homes)\\y"],
  ["Retail and manufacturing", "industria|indústria|comercio|comércio|comercial|importa|manufactur|motors|toyota|nissan|automotive|jewel|supermerc|alimentos|farmac",
    "\\y(ind[uú]strias*|com[eé]rcio|comercial|importa[cç][aã]o|manufacturing|motors|toyota|nissan|automotive|jewellers|supermercados*|alimentos|farmac[eê]utica)\\y"],
];

/**
 * Names clear enough to beat a regulator's remit or the law a case cites: an auditor or a
 * crypto firm fined by a securities regulator. A factory fined there is a listed company, so it stays.
 */
export const CLEAR_NAMES: readonly string[] = ["Accounting and audit", "Legal services", "Insurance", "Pensions", "Crypto", "Payments", "Banking", "Investments"];
/** Crypto exchanges and issuers that regulators file as banks, payment firms or securities firms. */
export const CRYPTO_BRANDS = ["coinbase", "binance", "bittrex", "kraken", "payward", "bybit", "aux cayes", "huobi", "peken global", "hdr global trading", "ripple", "terraform"];
/** Names that would mislead: several companies in one case, a person called Banks, a scam named after a bank, and a company in an accounting scandal. */
export const UNCLEAR_NAME = "(ltd|plc|limited|inc[.]*)(,| and) .*(ltd|plc|limited|inc)|^banks,|prime bank scheme|accounting (scandal|fraud)";
/** Broker and bank regulators, whose parties are what the regulator covers, and the FCA, whose notices name the sector. */
export const NAME_COMES_LATER: readonly string[] = ["FINRA", "CIRO", "FDIC", "OCC", "FRB", "ECB", "IVASS", "FRC", "FCA", "PRA"];

/** Regulators whose remit is one industry. Only used when nothing better is known. */
export const REMITS: Readonly<Record<string, readonly string[]>> = {
  // Listed companies and private people fined under market rules count here, whatever else they do.
  "Securities and capital markets": ["FINRA", "CIRO", "SEC", "CVM", "OSC", "SEBI", "CYSEC", "SPK", "SESC", "CNV", "CMVM", "CNMV", "SFC", "AMMC", "GHSEC", "NGSEC", "SC"],
  // Includes people who worked at a bank and were fined or banned for it.
  "Banking": ["FDIC", "OCC", "FRB", "ECB"],
  "Insurance": ["IVASS"],
  "Accounting and audit": ["FRC"],
};
