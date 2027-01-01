import { TURKISH_LAUNDERING } from "./accusingLabels.js";

/**
 * Words that show what an enforcement case was about, in the language each
 * regulator publishes in. The first rule that matches wins, so narrow subjects
 * come before broad ones. Text is lower case when it gets here.
 *
 * Measured on 120 random matches: 1 wrong. Do not add catch-all words such as
 * "crédito", "diretor" or "operación"; they were tried and were often wrong.
 */
export type SubjectRule = readonly [code: string, pattern: RegExp];

export const ENGLISH: readonly SubjectRule[] = [
  ["LICENSING", /part 4a permission|threshold condition|conditions? of (registration|authorisation)/],
  ["SANCTIONS", /financial sanctions|\bofac\b|sanctions screening/],
  ["COMPETITION", /price[- ]fix|\bcartel|dominant position|anti[- ]?competitive|competition law|bid[- ]rigging|fixing the prices|overcharg/],
  ["AML", /anti[- ]money[- ]laundering|money laundering|\baml\b|bank secrecy|suspicious (activity|transaction) report|terrorist financing|countering the financing|customer due diligence/],
  ["INSIDER_TRADING", /insider (trading|dealing)|inside information|front[- ]running/],
  ["MARKET_MANIPULATION", /market manipulation|manipulat(ed|ive|ion|ing) .{0,40}(price|market|securit|scrip|shares|trading)|wash (trade|sale)|spoofing|false trading|ramp[- ]and[- ]dump|marking the close|matched orders|layering/],
  ["BRIBERY", /briber?y|\bfcpa\b|corrupt/],
  ["FRAUD", /misappropriat|embezzl|\btheft\b|fraud|forg(ed|ery|ing)\b|falsif|ponzi|convert(ed|ing) .{0,40}funds|converted .{0,30}(customer|client)/],
  ["DATA_PROTECTION", /data protection|personal (data|information)|unsolicited .{0,30}(marketing|calls|texts|messages|emails)|\bspam\b|cyber|data breach/],
  ["UNREGISTERED_ACTIVITY", /unregistered (investment|portfolio|research|securities|person|activit|broker|advis)|without (being |proper |the required )?(registration|registered|authoris|authoriz|a licen|licen)|unauthori[sz]ed (business|investment business|activit|collective)|unlicen[sc]ed|illegal (deposit|money[- ]lending)/],
  ["CLIENT_MONEY", /client money|client assets?|safeguarding|customer (securities|reserve)|15c3-3|segregat/],
  ["CAPITAL_LIQUIDITY", /net capital|capital (requirement|adequacy|ratio)|liquidity (requirement|ratio|risk)|15c3-1|large exposure|own funds/],
  ["CONFLICTS", /conflicts? of interest|outside business activit|private securities transaction|borrow(ed|ing) .{0,30}(from|money) .{0,20}customer|selling away/],
  ["BOOKS_AND_RECORDS", /books and records|record[- ]?keeping|inaccurate records|17a-[34]/],
  ["REPORTING", /(trade|transaction|regulatory) report|\btrace\b|\boats\b|form u4|form u5|reporting (obligation|requirement|violation)|failed to (timely )?report|late(ly)? (filing|submi|report)|failure to (file|submit)/],
  ["DISCLOSURE", /disclos|misleading (statement|announcement|information|representation|claim)|misrepresent|prospectus|takeover|mandatory (general )?offer|material (fact|omission)/],
  ["ACCOUNTING", /auditor|\baudit\b|financial statements|accounting/],
  ["CONSUMER_PROTECTION", /consumers?\b|complaints handling|unsuitab|suitability of|excessive(ly)? trad|churn|unfair or deceptive|elder (abuse|financial)|affordab/],
  ["SYSTEMS_AND_CONTROLS", /supervisory (system|procedure)|(failed|failure) to (reasonably )?(establish|maintain|enforce|supervise)|written supervisory|internal controls?|systems and controls|risk management/],
  ["GOVERNANCE", /corporate governance|fiduciary dut|fit and proper|director.{0,20}dut/],
  ["CONDUCT", /without (the )?(customer|client)s?.? (knowledge|authori|consent)|unauthori[sz]ed (trad|transaction)|exercised discretion|cheat|qualification exam|conflict|refus(ed|al) to (provide|appear)|8210|failed to (appear|provide)|signature/],
];

/** Malaysia's own phrases, tried after the English rules find nothing. Each of the 55 cases they cover was read in January 2027. */
export const MALAYSIAN: readonly SubjectRule[] = [
  ["REPORTING", /\bdelay\b.{0,80}\bsubmi(t|ssion)|\bsubmission of .{0,60}(reports?|returns?)\b/],
  ["UNREGISTERED_ACTIVITY", /without (registering with|being registered)|without holding .{0,60}licen[cs]e|section 212\(5\)/],
  ["DISCLOSURE", /take-over offer/],
  ["CONDUCT", /central depositor(y|ies)|written authori[sz]ation|due skill, care and diligence|rules of bursa malaysia/],
];

export const PORTUGUESE: readonly SubjectRule[] = [
  ["AML", /lavagem de dinheiro|pld\/?ft|9\.613/],
  ["INSIDER_TRADING", /informa[çc](ão|ões) privilegiada|informa[çc](ão|ões) relevantes? (ainda )?n[ãa]o divulgad|155,? ?(§|par)/],
  ["MARKET_MANIPULATION", /manipula[çc]|condi[çc][õo]es artificiais/],
  ["MARKET_ABUSE", /pr[áa]ticas? n[ãa]o equ?itativas?/],
  ["FRAUD", /fraud|desvio de (recursos|valores)|embara[çc]o n?ada/],
  ["UNREGISTERED_ACTIVITY", /sem (a )?(pr[ée]via |devid[oa] )?(autoriza[çc][ãa]o|registro)|irregular de (valores|distribui)|exerc[íi]cio irregular/],
  ["ACCOUNTING", /auditor|demonstra[çc][õo]es (financeiras|cont[áa]beis)|cont[áa]bei?s|contabilidade|auditoria/],
  ["UNREGISTERED_ACTIVITY", /sem (a )?(obten[çc][ãa]o d[oe] )?(pr[ée]vio )?registro/],
  ["SYSTEMS_AND_CONTROLS", /controles internos/],
  ["UNREGISTERED_ACTIVITY", /sem (o )?devido registro(?!.{0,20}oferta)/],
  ["DISCLOSURE", /fato relevante|divulga|presta[çc][ãa]o de informa|informa[çc][õo]es (peri[óo]dicas|falsas|enganosas)|358\/|oferta p[úu]blica/],
  ["CONFLICTS", /conflito de interesse/],
  ["GOVERNANCE", /dever(es)? de (dilig|lealdade|fiscaliza)|\b153\b|abuso de (poder|direito de voto)|desvio de poder|voto abusivo|poder de controle/],
  ["CONDUCT", /intermedi[áa]ri|carteira|fundo|agente aut[ôo]nomo/],
];

export const SPANISH: readonly SubjectRule[] = [
  ["GOVERNANCE", /comit[ée] de auditor[íi]a/],
  ["AML", /conocimiento del cliente/],
  ["SYSTEMS_AND_CONTROLS", /[áa]rea de cumplimiento|medios electr[óo]nicos/],
  ["PRUDENTIAL", /calificaci[óo]n de cartera|reservas preventivas|medidas correctivas m[íi]nimas/],
  ["LICENSING", /renovaci[óo]n de(l| su) registro/],
  ["CONFLICTS", /personas relacionadas|partes relacionadas|conflictos? de inter/],
  ["PRUDENTIAL", /car[áa]cter prudencial/],
  ["BOOKS_AND_RECORDS", /conservar .{0,60}documenta/],
  ["DISCLOSURE", /informar al p[úu]blico/],
  ["AML", /lavado|\bpld\b|recursos de (probable )?procedencia|financiamiento al terrorismo|operaciones (inusuales|relevantes|preocupantes)|115 de la (lic|ley)/],
  ["CAPITAL_LIQUIDITY", /capital (m[íi]nimo|neto)|[íi]ndice de capital|capitalizaci[óo]n|liquidez/],
  ["ACCOUNTING", /contable|contabilidad|auditor|estados financieros/],
  ["REPORTING", /reporte|informaci[óo]n|(envi|entreg|present|proporcion)[a-zá]* .{0,40}(document|report|informaci)|fuera del plazo|extempor/],
  ["DISCLOSURE", /publicaci[óo]n|publicar|revela|divulga/],
  ["SYSTEMS_AND_CONTROLS", /control(es)? interno|administraci[óo]n (integral )?de riesgos?|medidas y procedimientos|sistema(s)? automatizado|manual/],
  ["CONDUCT", /proceso crediticio|usuarios?|intermediaci/],
  ["PRUDENTIAL", /disposiciones prudenciales|r[ée]gimen regulatorio/],
];

export const GERMAN: readonly SubjectRule[] = [
  ["AML", /geldw[äa]sche|\bgwg\b|terrorismusfinanz/],
  ["INSIDER_TRADING", /insider/],
  ["MARKET_MANIPULATION", /marktmanipulation/],
  ["REPORTING", /meldung|meldepflicht|kontenvergleich|kontenabruf|mitteilungspflicht|stimmrecht|wphg-meld/],
  ["DISCLOSURE", /ver[öo]ffentlich|finanzbericht|jahresfinanz|halbjahres|prospekt|offenlegung|ad[- ]hoc|informationspflicht|konzernabschluss|jahresabschluss|rechnungslegung|steuerbescheinigung/],
  ["CAPITAL_LIQUIDITY", /eigenmittel(?!.{0,60}organisation)|eigenkapital|liquidit[äa]t|kapitalanforderung/],
  ["SYSTEMS_AND_CONTROLS", /gesch[äa]ftsorganisation|organisation|risikomanagement|interne(n)? (kontroll|sicherungs)|m[äa]ngel/],
  ["GOVERNANCE", /gesch[äa]ftsleit|sonderbeauftragt|vorstand|aufsichtsrat/],
  ["UNREGISTERED_ACTIVITY", /ohne (die )?(erforderliche )?erlaubnis|unerlaubt/],
  ["CONSUMER_PROTECTION", /verbraucher|kund(en|innen)/],
];

export const KOREAN: readonly SubjectRule[] = [
  ["AML", /자금세탁|고객확인|의심거래|고액현금/],
  ["INSIDER_TRADING", /미공개|선행매매/],
  ["MARKET_MANIPULATION", /시세조종|부정거래/],
  ["FRAUD", /횡령|배임|편취|사기|금품/],
  ["DATA_PROTECTION", /개인신용정보|신용정보|개인정보|전산|전자금융|비밀보장/],
  ["REPORTING", /보고의무|보고 의무|제출의무|제출 의무|보고서|변경보고/],
  ["DISCLOSURE", /공시|광고|표시|설명의무|설명 의무|증권신고서/],
  ["CONSUMER_PROTECTION", /불완전판매|부당권유|적합성|적정성|녹취|투자권유|보험모집|모집|특별이익|보험료|보험금|보험계약/],
  ["CONFLICTS", /이해상충|대주주|신용공여|재산상 이익|자기거래/],
  ["UNREGISTERED_ACTIVITY", /미등록|무인가|유사수신/],
  ["CAPITAL_LIQUIDITY", /건전성|자본|유동성/],
  ["GOVERNANCE", /임원|지배구조|겸직|겸영|이사회|준법감시/],
  ["SYSTEMS_AND_CONTROLS", /내부통제|위험관리/],
  ["CONDUCT", /대출|여신|불건전 영업|불건전영업|수수료|매매|집합투자|신탁/],
];

export const TURKISH: readonly SubjectRule[] = [
  ["INSIDER_TRADING", /bilgi suistimali|içsel bilgi/],
  ["MARKET_MANIPULATION", /piyasa dolandırıcılığı|manip[üu]lasyon/],
  // Article 104 "market-disrupting actions" are market abuse that is not a crime. Manipulation is the crime, Article 107.
  ["MARKET_ABUSE", /piyasa bozucu|104\.1/],
  ["AML", TURKISH_LAUNDERING],
  ["UNREGISTERED_ACTIVITY", /izinsiz|yetkisiz/],
  ["CLIENT_MONEY", /müşteri (varlık|nakit)/],
  ["DISCLOSURE", /özel durum|kamuya|yayımla|yayınla|açıklan?ma|duyuru|15\.1|izahname|yatırımcı ilişkileri/],
  ["ACCOUNTING", /finansal (rapor|tablo)|bağımsız denetim|muhasebe|değerleme/],
  ["REPORTING", /bildirim|bilgi ve belge/],
  ["GOVERNANCE", /kurumsal yönetim|yönetim kurulu|örtülü kazanç|ilişkili taraf/],
  ["SYSTEMS_AND_CONTROLS", /iç kontrol|risk yönetim|teftiş/],
  ["SHORT_SELLING", /açığa satış/],
  ["CONDUCT", /mesleki (dikkat|özen)|müşteri|emir|kredili|açığa satış|portföy|takas/],
];

/** The OCC lists its own subject matters; match on part of the label. */
export const OCC_SUBJECTS: readonly (readonly [string, string])[] = [
  ["theft", "FRAUD"],
  ["fraud", "FRAUD"],
  ["bank secrecy act", "AML"],
  ["anti-money laundering", "AML"],
  ["bsa/aml", "AML"],
  ["fiduciary", "GOVERNANCE"],
  ["insider", "CONDUCT"],
  ["elder", "CONSUMER_PROTECTION"],
  ["consumer", "CONSUMER_PROTECTION"],
  ["unsafe", "PRUDENTIAL"],
  ["capital", "CAPITAL_LIQUIDITY"],
  ["information technology", "SYSTEMS_AND_CONTROLS"],
  ["internal control", "SYSTEMS_AND_CONTROLS"],
  ["flood", "CONSUMER_PROTECTION"],
];
