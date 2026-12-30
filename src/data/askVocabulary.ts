import { controls, sectors, themes } from "./ask.js";
import { distance, nameTokens } from "./askNames.js";
import { COUNTRIES } from "./countries.js";
import { ASK_REGULATORS as regulators } from "./askRegulators.js";

/** What a word or phrase in a question refers to. */
export type Meaning =
  | { kind: "code" | "country" | "topic" | "control" | "sector"; value: string }
  | { kind: "outside"; value: string; what: "regulator" | "country"; iso2?: string }
  | { kind: "generic" | "filler" };

const list = (text: string) => text.trim().split(/\s*\n\s*|\s*,\s*/).filter(Boolean);
const words = (text: string) => text.trim().split(/\s+/);

/** Other ways people refer to a regulator we cover. */
const REGULATORS: Record<string, string> = {
  FRB: "the fed, federal reserve, us federal reserve, us fed, federal reserve bank", SEC: "us sec, securities and exchange commission, securities exchange commission",
  PRA: "bank of england, the bank of england, boe, uk pra, uk prudential regulator, bank of england pra",
  CMA: "competition and markets authority, the competition and markets authority, competition markets authority, uk cma, uk competition regulator, uk competition watchdog, uk competition authority",
  ICO: "information commissioner, the information commissioner, information commissioners, information commission, information commissioners office, uk ico, data protection regulator, uk data protection regulator, data regulator, privacy regulator, data watchdog, privacy watchdog",
  FRC: "uk frc, uk audit regulator, audit regulator, audit watchdog, accounting watchdog, accountancy watchdog, uk accounting regulator",
  OFSI: "uk ofsi, office for financial sanctions implementation, uk sanctions regulator, uk sanctions office",
  PSR: "uk psr, payments regulator, uk payments regulator, payments watchdog, payment services regulator",
  TPR: "uk tpr, pensions regulator, pension regulator, the pension regulator, uk pensions regulator, pensions watchdog",
  SRA: "uk sra, solicitors regulator, solicitors watchdog, solicitor regulation authority, solicitors regulatory authority, legal regulator, uk legal regulator",
  FCA: "uk fca, british regulator, uk regulator, uk watchdog, uk financial regulator, city watchdog, city regulator, financial services authority, fsa",
  BaFin: "baffin, bafin germany, german regulator, german watchdog", CBI: "ireland central bank, irish central bank, irish regulator", CNMV: "spanish regulator", DNB: "dutch central bank",
  SEBI: "indian regulator", FINMA: "swiss regulator", MAS: "singapore regulator", ASIC: "australian regulator", BDI: "banca ditalia, italian central bank",
  FMANZ: "fma new zealand, new zealand regulator", FMAAT: "austrian fma, austrian regulator", FSMA: "belgian regulator", FISE: "swedish regulator, swedish fsa, fi sweden",
  FTDK: "danish regulator, danish fsa, finanstilsynet denmark", FTNO: "norwegian regulator, norwegian fsa", FINFSA: "finnish regulator, finnish fsa, finfsa", CSSF: "luxembourg regulator",
  TWFSC: "taiwanese regulator, taiwan fsc, fsc taiwan", FSS: "korean regulator, fss", SARBPA: "sarb, south african reserve bank", GHSEC: "ghanaian sec, sec ghana", NGSEC: "nigerian sec, sec nigeria",
  CBN: "nigerian central bank", CYSEC: "cypriot regulator, cyprus regulator", MFSA: "maltese regulator, malta regulator", IOMFSA: "iomfsa, isle of man fsa", ECB: "european central bank",
  HKMA: "hong kong central bank", SC: "malaysian regulator, sc malaysia", SPK: "turkish regulator, cmb turkey", CNBCZ: "czech regulator", BCB: "brazilian central bank, central bank of brazil", SESC: "japanese regulator",
  OSC: "ontario", IVASS: "italian insurance regulator",
  OCC: "office of the comptroller, comptroller of the currency", CBUAE: "uae central bank", DFSA: "dubai regulator", FSRA: "adgm regulator", JFSC: "jersey regulator", GFSC: "guernsey regulator",
};
/** Real bodies whose actions Ask does not search. Saying so is better than an empty answer. */
const OUTSIDE = "ofcom, ofgem, serious fraud office, sfo, hmrc, solicitors disciplinary tribunal, sdt, japanese fsa, japan fsa, financial services agency, gambling commission, financial ombudsman, cftc, cfpb, nydfs, doj, department of justice, ftc, esma, eba, amla";

const COUNTRY_WORDS: Record<string, string> = {
  GB: "uk, united kingdom, britain, great britain, british, england, scotland, wales", US: "us, usa, america, united states, united states of america, american, the states",
  AE: "uae, emirates, emirati, dubai, abu dhabi, united arab emirates", DE: "german", FR: "french", ES: "spanish", IE: "irish, republic of ireland", NL: "dutch, holland, the netherlands", IT: "italian",
  CH: "swiss", SE: "swedish", NO: "norwegian", DK: "danish", FI: "finnish", PT: "portuguese", AT: "austrian", BE: "belgian", LU: "luxembourgish", MT: "maltese", CY: "cypriot", CZ: "czech, czechia, czech republic",
  HK: "hong kong", SG: "singaporean", JP: "japanese", IN: "indian", AU: "australian, aussie", NZ: "new zealander, kiwi", CA: "canadian", BR: "brazilian", MX: "mexican", CL: "chilean", AR: "argentinian, argentine",
  ZA: "south african", NG: "nigerian", GH: "ghanaian", MA: "moroccan", TR: "turkish, turkiye", KR: "korean, korea, south korea", TW: "taiwanese", MY: "malaysian", ID: "indonesian", KY: "cayman, caymans",
};
const DEMONYMS: Record<string, string> = {
  PL: "polish", CN: "chinese", RU: "russian", KE: "kenyan", GR: "greek", HU: "hungarian", RO: "romanian", BG: "bulgarian", EG: "egyptian", IL: "israeli", SA: "saudi", QA: "qatari", VN: "vietnamese", TH: "thai", PH: "filipino, philippine", PK: "pakistani", BD: "bangladeshi",
  LK: "sri lankan", UA: "ukrainian", HR: "croatian", SI: "slovenian", SK: "slovak", EE: "estonian", LV: "latvian", LT: "lithuanian", IS: "icelandic", CO: "colombian", PE: "peruvian", VE: "venezuelan", KW: "kuwaiti", BH: "bahraini", JO: "jordanian", LB: "lebanese", UG: "ugandan", TZ: "tanzanian", ZW: "zimbabwean", ZM: "zambian", KZ: "kazakh",
};
const REGIONS: Record<string, string> = {
  Europe: "europe, european, eu, the eu, european union", APAC: "asia, asian, apac, asia pacific", "North America": "north america, north american", "Latin America": "latin american, latin america, south america, latam", Africa: "africa, african", MENA: "middle east and north africa, middle east, middle eastern, mena, gulf", Offshore: "offshore",
};

/** Phrases that mean one of the topics, controls or sectors we record. */
const TOPICS: Record<string, string> = {
  AML: "money laundering, anti money laundering, laundering, launder, drug money, dirty money, wash money, washing money, money washing, launder money, financial crime, aml controls, aml failings", AML_CFT: "terrorist financing, counter terrorist financing, terrorism financing, terror financing, cft, ctf, aml cft",
  FRAUD: "scam, scams, fraudulent, fraudsters, defrauding, defrauded, ponzi", SANCTIONS: "sanctions breaches, sanctions violations, breaching sanctions, breaking sanctions, sanctions breach, sanctions failings",
  DISCLOSURE: "disclosures, failing to disclose, misleading disclosure, late filings", MARKET_ABUSE: "mar, market abuse regulation, abusing the market, market misconduct",
  INSIDER_TRADING: "pit, tipping off, insider dealing, insider dealers, insider traders", MARKET_MANIPULATION: "market rigging, rigging markets, rigging the market, rigging, rigged, spoofing, layering, price manipulation, libor, libor rigging, benchmark manipulation, benchmark rigging, rate rigging, forex rigging, manipulating markets, manipulating the market, manipulation", REPORTING: "misreporting, regulatory reporting, late reporting",
  SYSTEMS_AND_CONTROLS: "weak controls, poor controls, control failings, systems and control, internal controls, risk controls, control failures", GOVERNANCE: "poor governance, corporate governance", CONSUMER_PROTECTION: "misleading customers, misleading consumers, poor treatment of customers, treatment of customers, unfair treatment, treating customers fairly, consumer, consumers, treating customers badly, treating customers, treat customers, treat policyholders, treating policyholders, treated customers, vulnerable customers, consumer duty, treating customers unfairly, consumer harm, customer harm, treating customers fairly",
  DATA_PROTECTION: "data leak, data leaks, leaked data, leak, leaks, personal data, data breach, data breaches, gdpr, privacy", CRYPTO: "cryptocurrency, cryptocurrencies, bitcoin, crypto asset, crypto assets, cryptoassets, digital assets, stablecoin, stablecoins, mica", BRIBERY: "abc, anti bribery, corruption, bribes, bribery and corruption",
  ACCOUNTING: "accounting fraud, accounting failures", PRUDENTIAL: "capital requirements, liquidity", MIS_SELLING: "mis selling, misselling, missold, mis sold, ppi", LICENSING: "without a licence, without a license, without permission, without authorisation, without authorization, not authorised, not licensed, no licence, licence, licensing, unlicensed", UNREGISTERED_ACTIVITY: "unauthorised, unauthorized, unregistered, without a licence",
  BOOKS_AND_RECORDS: "record keeping, recordkeeping, books and records, off channel communications, whatsapp", COMPETITION: "cartel, anti competitive, price fixing", SHORT_SELLING: "short selling, naked shorting", FINANCIAL_PROMOTIONS: "financial promotions, misleading adverts, misleading advertising, finfluencers, finproms",
};
const CONTROLS: Record<string, string> = {
  AML_RISK_ASSESSMENT: "risk assessment, risk assessments, business risk assessment, business wide risk assessment, firm wide risk assessment",
  CDD_KYC: "cdd, know your customer, customer checks, onboarding checks, due diligence", AML_EDD: "edd, enhanced due diligence, pep, peps, politically exposed, politically exposed person, politically exposed persons", BENEFICIAL_OWNERSHIP_VERIFICATION: "beneficial ownership, beneficial owners, ubo", SOURCE_OF_FUNDS_WEALTH: "sow, sof, source of funds, source of wealth",
  TRANSACTION_MONITORING: "tm, transaction monitoring, monitoring transactions, monitor transactions", SAR_STR_REPORTING: "suspicious activity reporting, suspicious activity reports, suspicious transactions, sar, sars, suspicious transaction reports", SANCTIONS_SCREENING: "screening",
  CLIENT_MONEY_ASSETS: "customers money, customer money, clients money, client assets, cass, client funds, safeguarding, safeguard, safeguards, safeguarded, protect client money, protect customer money", AML_CASH_CONTROLS: "cash deposits", COMPLAINTS_HANDLING: "complaints handling, complaint handling, handling complaints", SUITABILITY_ADVICE: "unsuitable advice, suitability, bad advice, poor advice",
  REGULATORY_TRANSACTION_REPORTING: "transaction reporting, mifid reporting, transaction reports", CYBER_OPERATIONAL_RESILIENCE: "cyber, cyber security, cybersecurity, cyber attack, cyber attacks, dora, operational resilience, it outage, it failures, outages, outage",
};
const SECTORS: Record<string, string> = {
  Banking: "banks, banking, lenders, retail banks, high street banks, investment banks, challenger banks, credit institutions, banking sector", Payments: "payment company, payment firm, payments company, payments firm, payment provider, payment providers, payment firms, payment companies, payments firms, payment institutions, money transfer firms, remittance firms, e money firms, emis",
  Fintech: "fintechs, fintech firms", Insurance: "insurer, insurance company, insurance firm, insurers, insurance companies, insurance firms, insurance brokers", Investments: "investment firm, asset manager, fund manager, wealth manager, hedge fund, investment dealers, stockbrokers, forex broker, forex brokers, fx broker, fx brokers, investment firms, asset managers, fund managers, wealth managers, investment managers, funds, hedge funds",
  "Credit and lending": "consumer credit firms, credit unions, credit union, payday lenders, mortgage lenders, mortgage firms", Pensions: "pension funds, pension fund, pension schemes, pension scheme, pensions, pension firms, pension firm, pension companies, pension company, pension providers, pension provider, pension trustees, pension administrators, pension managers, pension fund managers, pensions sector, pension sector, pension fines",
  "Accounting and audit": "auditors, accountants, audit firms, audit firm, accountancy firms, accountancy firm, accounting firms, accounting firm", "Currency exchange": "bureaux de change, currency exchanges, money changers",
  // Whole phrases only: "energy", "property" and "trust" on their own are usually part of a company's name.
  "Legal services": "law firms, law firm, lawyers, solicitors, attorneys, barristers, notaries, conveyancers, legal firms, legal firm, legal services, legal sector, legal profession",
  "Real estate": "real estate, real estate firms, real estate firm, real estate companies, real estate agents, real estate brokers, real estate developers, realtors, estate agents, estate agent, estate agencies, letting agents, property fines, property firms, property firm, property companies, property developers, property developer, property sector",
  "Trust services": "trust companies, trust and company service providers, trust and corporate service providers, company service providers, corporate service providers, tcsp, tcsps, trust firms",
  "Technology and telecoms": "technology firms, technology companies, tech firms, tech companies, telecoms firms, telecoms companies, telecom companies, telecom firms, telcos, social media companies",
  "Health and social care": "healthcare firms, healthcare companies, healthcare providers, health care providers, hospitals, care homes, pharmaceutical companies, pharma companies, drug companies, healthcare sector, health sector",
  "Energy and utilities": "energy firms, energy companies, energy suppliers, energy sector, utilities, utility companies, oil companies, oil and gas companies",
  "Retail and manufacturing": "retailers, retail companies, manufacturing firms, manufacturing companies, retail sector, car dealers",
  Education: "schools, universities, colleges, education providers, education sector",
  "Charities and non-profits": "charities, charity, non profits, nonprofits, not for profits, non profit organisations, charity sector",
  "Public services": "public bodies, public sector, government departments, local authorities, councils, police forces",
};

/** Words that may sit inside a company name but say nothing on their own. */
const GENERIC = `bank group company firm trust capital holdings holding finance financial insurance securities assets asset management partners international global services investment investments fund markets market payments payment
 trading credit union mutual building society national central first new royal advisers advisors wealth brokers broker exchange plc ltd limited inc incorporated llc llp lp ag sa nv bv corp corporation co gmbh se spa sarl uab dac pty subsidiary subsidiaries parent
 city state federal london york street house east west north south`;

/** Ordinary words in questions about fines. None of these is ever read as a company on its own. */
const FILLER = `requirement requirements require requires required obligation obligations duty duties must comply complying applies apply applicable needed a an the this that these those it its they them their theirs he she his her him i me my mine we us our you your who whom whose which what whats when whens where wheres why whys how hows is isnt are arent was wasnt were werent be been being am
 do does did didnt doesnt dont done have has had havent hasnt hadnt having can could cant couldnt will would wouldnt wont shall should shouldnt may might must to of in on at by for from with within into onto over under up down out off about against across among between through during per via as than then
 and or but nor so if because while both either neither not no yes yeah yep nope any all every each some few several many much more most less least lot lots loads other others another same such only just even still also too very really quite rather pretty almost nearly around approximately roughly
 ever never always often usually sometimes times time once twice already yet now today currently current recently recent lately latest last next previous prior past ago since before after until till so far date dates
 year years yearly annual annually month months monthly quarter quarters week weeks day days decade decades history historical historically period periods
 sent sentence sentences license licenses licences sanction suspended suspends suspend suspension suspensions revoked revoke revocation revocations withdrawn withdrawal cancelled canceled cancellation cancellations stripped jail sentenced conviction convictions guilty jailed imprisoned prison arrested sued prosecuted convicted charged lost struck shut fine fines fined finings fining penalty penalties penalised penalized penalise penalize penalising sanctioned sanctioning punish punished punishing punishment punishments charge charged charges settle settled settlement settlements censure censures censured reprimand reprimands reprimanded ban banned bans barred debarred prohibit prohibited prohibition prohibitions disqualified disqualification disqualifications suspended revoked order orders ordered notice notices final action actions act acted enforce enforcement enforced case cases decision decisions
 issue issued issues issuing impose imposed imposes imposing hand handed handing hands dish dished give given gave gives giving levy levied levies slap slapped hit hits hitting get gets got gotten getting receive received receives receiving face faced faces facing pay paid pays paying cough coughed cost costs costing owe owed take taken took land landed bring brought hammered hammer stung struck whacked nailed busted caught
 regulator regulators regulatory regulated regulation regulations watchdog watchdogs authority authorities agency agencies supervisor supervisors commission government
 mlro mlros cco nominated smcr smr mifid mifidii cmp cmps psd2 emir fsma money amount amounts sum sums total totals totalling totaling overall altogether combined value values worth size figure figures number numbers count counts counting pound pounds gbp quid grand million millions billion billions thousand thousands hundred hundreds m bn k
 big bigger biggest large larger largest high higher highest huge massive major top small smaller smallest low lower lowest main worst best bad badly worse good heavy heavier heaviest heavily severe severely serious seriously famous infamous notable significant record records recorded harsh harshest tough toughest strict strictest active
 firm firms company companies business businesses organisation organisations organization organizations institution institutions entity entities people person persons individual individuals someone anyone anybody somebody everyone everybody one ones name names player players offender offenders repeat
 show shows showing shown tell telling give list lists listing listed find finds finding found look looks looking search searching see seeing check checking know knows known want wants wanted need needs like please thanks thank hi hello hey ok okay let lets help explain explaining explained describe summary summarise summarize summarised details detail information info data evidence source sources facts say says said think happen happened happening happens occur occurred
 compare compared comparing comparison versus vs v against rank ranked ranking rankings sort sorted order ordering break breakdown split by per trend trends trending change changed changes increase increased increasing decrease decreased rise risen rising fall fallen falling grow growing grown pattern patterns
 reason reasons why cause caused due failure failures failing failings fail failed fails breach breaches breached breaching violation violations violating violated offence offences offense offenses wrongdoing misconduct wrong mistake mistakes problem problems trouble troubles issue concern concerns poor weak lack lacking inadequate improper properly related relating relation regarding re concerning involving involved involve connected linked associated including include includes included with
 there here worldwide globally global world international internationally everywhere anywhere country countries region regions sector sectors industry industries financial finance services service whole entire full complete exactly actually basically simply just maybe perhaps possibly probably
 going go goes gone went come comes came make makes made making keep keeps kept put puts set sets start started starting begin began end ended first second third two three four five six seven eight nine ten dozen half average averages mean typical typically percent percentage
 different difference differences similar public publicly published announced announcement announcements news story stories headline headlines disclosed confirmed known available question questions answer answers anything something nothing everything thing things stuff kind kinds type types sort way ways much
 customer customers client clients staff employee employees director directors executive executives trader traders ceo boss bosses adviser advisers uk's across january february march april june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec q1 q2 q3 q4 h1 h2 eg ie etc controls control compliance laws law rules rule legal illegally illegal unlawful regime standards back stand stands out
 gimme sorry forget nevermind topic topics theme themes system systems style supervision supervisory forex gaming game dealer dealers tax rogue scandal lawsuit trade trades mirror example examples instance instances anywhere else elsewhere together nowhere
 hard harder hardest avoid avoiding avoided thing hot water done dodgy shady scandal scandals naughty naughtiest crooked safe unsafe trust trusted trustworthy legit legitimate reputable reputation clean black white mark marks blemish blemishes past previously lately ages track recently actual real correct true false
 use used using work works worked working worker employer employed job jobs apply interview joining join joined bank's open opening opened account accounts save saved saving savings lend lending borrow mortgage mortgages loan loans card cards app apps online digital website
 read reading write writing written report reports essay article research study studying journalist student compliance officer officers manager managers senior board boards team teams person meeting client pull run draft presentation
 thinking wondering wonder wondered curious interested heard hear hearing seen saw believe reckon guess suppose hoping hope trying try tried ask asking asked quick quickly question asap urgently worried worry worrying concerned care
 am im ive id ill youre youve theyre theyve weve were hes shes thats theres heres whats whos hows whens wheres lets gonna wanna gotta kinda sorta alright cheers mate pls plz thx ta u ur r
 long short old new older newer early earlier later soon left right next near far away together apart against alone own instead otherwise however though although whether unless until while whereas therefore
 breaking broke broken break committing committed commit doing involve allegedly accused guilty convicted prosecuted prosecution investigated investigation investigations probe probed sued lawsuit court courts criminal crime crimes illegal illegally rap rapped told telling warned warning warnings flagged flag pulled
 big-name bigname household well poorly properly fully partly mostly mainly usually generally specifically especially particularly exactly precisely
 across span spanning covering cover covers covered within beyond past upwards downwards per each amongst among
 total totalled adds add added adding altogether combined aggregate cumulative grand average
 able unable allowed allow must supposed meant going bound likely unlikely chance chances odds risk risks risky riskiest
 number one no none zero nil single double triple multiple several various numerous countless plenty handful pair couple dozen dozens
 rule-breaking rulebreaking noncompliance non misbehaving misbehaved misbehave bother bothered fuss fallout consequences consequence result results resulted resulting lead led leading outcome outcomes`;

function build() {
  const map = new Map<string, Meaning>();
  const add = (phrase: string, meaning: Meaning) => {
    const key = nameTokens(phrase).join(" ");
    if (key) map.set(key, meaning);
  };
  words(FILLER).forEach((word) => add(word, { kind: "filler" }));
  list("fatf, fatf grey list, fatf gray list, fatf black list, grey list, gray list, black list, greylist, greylisted, blacklist, blacklisted, high risk, high risk list, risk rating, risk score, country rating, threshold, thresholds, consumer credit rules").forEach((phrase) => add(phrase, { kind: "filler" }));
  // Types of firm our records do not separate. Ask says so, rather than looking for a company called "Bookmakers".
  list("casinos, bookmakers, bookies, betting shops, betting firms, betting companies, gambling firms, gambling companies, auction houses, football clubs").forEach((phrase) => add(phrase, { kind: "filler" }));
  words(GENERIC).forEach((word) => add(word, { kind: "generic" }));
  const group = (dictionary: Record<string, string>, kind: "topic" | "control" | "sector" | "country" | "code") =>
    Object.entries(dictionary).forEach(([value, phrases]) => list(phrases).forEach((phrase) => add(phrase, { kind, value })));
  for (const [phrase, value] of Object.entries(themes)) add(phrase, { kind: "topic", value });
  for (const [phrase, value] of Object.entries(controls)) add(phrase, { kind: "control", value });
  for (const [phrase, value] of Object.entries(sectors)) add(phrase, { kind: "sector", value });
  group(TOPICS, "topic");
  group(CONTROLS, "control");
  group(SECTORS, "sector");
  const covered = new Set(regulators.map((regulator) => regulator.countryCode));
  for (const country of COUNTRIES)
    add(country.name, covered.has(country.iso2) ? { kind: "country", value: country.iso2 } : { kind: "outside", value: country.name, what: "country", iso2: country.iso2 });
  for (const regulator of regulators) add(regulator.country, { kind: "country", value: regulator.countryCode });
  group(COUNTRY_WORDS, "country");
  group(REGIONS, "country");
  // "The Polish regulator": people from places whose regulators we do not cover.
  for (const [iso2, phrases] of Object.entries(DEMONYMS)) {
    const country = COUNTRIES.find((item) => item.iso2 === iso2);
    if (country && !covered.has(iso2)) list(phrases).forEach((phrase) => add(phrase, { kind: "outside", value: country.name, what: "country", iso2: country.iso2 }));
  }
  list(OUTSIDE).forEach((phrase) => add(phrase, { kind: "outside", value: phrase.length <= 5 ? phrase.toUpperCase() : phrase, what: "regulator" }));
  for (const regulator of regulators) for (const phrase of [regulator.fullName, regulator.name, regulator.code]) add(phrase, { kind: "code", value: regulator.code });
  group(REGULATORS, "code");
  // "us" is far more often the country than the pronoun here; "it" and "is" are never codes.
  add("us", { kind: "country", value: "US" });
  add("company", { kind: "generic" });
  return map;
}
export const VOCABULARY = build();
export const LONGEST_PHRASE = Math.max(...[...VOCABULARY.keys()].map((phrase) => phrase.split(" ").length));

/** One letter away from words in real names, such as "University Hospital", so nobody is assumed to have meant these. */
const NEVER_ASSUMED = new Set(words("hospitals pharmaceutical manufacturing universities colleges charity charities utilities developers suppliers trustees"));
const SINGLE_WORDS = [...new Set([...VOCABULARY.keys()].flatMap((phrase) => phrase.split(" ")))].filter((word) => word.length > 4 && !NEVER_ASSUMED.has(word));
/** The ordinary word a typing slip was meant to be, such as "laundring" for "laundering". */
export function intendedWord(typed: string): string | undefined {
  if (typed.length < 5 || /\d/.test(typed)) return undefined;
  const reach = typed.length > 8 ? 2 : 1;
  let best: { word: string; d: number } | undefined;
  for (const word of SINGLE_WORDS) {
    if (word[0] !== typed[0]) continue;
    const d = distance(typed, word, reach);
    if (d <= reach && (!best || d < best.d)) best = { word, d };
  }
  return best?.word;
}
