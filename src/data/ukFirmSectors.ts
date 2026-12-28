/**
 * The business of firms fined by the FCA and PRA, whose lists do not give one.
 * It also replaces a wrong label: a case about PPI "redress payments" once made Lloyds a payments firm.
 * Names are as on our records, in lower case. People and ordinary listed companies are left out,
 * because no financial sector would be true of them.
 */
export const UK_FIRM_SECTORS: Readonly<Record<string, readonly string[]>> = {
  Payments: ["cb payments limited", "dollar east (international travel & money transfer) ltd", "hafiz bros travel & money transfer limited", "lcc trans-sending limited", "vocalink limited"],
  Banking: [
    "barclays plc", "bank of beirut (uk) ltd", "citibank n.a.", "citigroup global markets limited, citibank n.a. london branch and citibank europe plc", "clydesdale bank plc", "credit suisse",
    "efg private bank", "guaranty trust bank (uk) limited", "hsbc", "hsbc bank plc", "jpmorgan chase bank", "j.p. morgan international bank limited", "jp morgan chase bank na",
    "lloyds bank plc, bank of scotland plc and the mortgage business plc", "lloyds bank plc, bank of scotland plc and black horse limited (together lloyds banking group \"lbg\")",
    "lloyds tsb bank plc and bank of scotland plc", "lloyds tsb bank plc, lloyds tsb scotland plc, and bank of scotland plc", "metro bank", "national westminster bank plc", "nationwide building society", "qib(uk) plc",
    "r. raphael & sons plc", "royal bank of scotland plc, national westminster bank plc and ulster bank ltd", "santander plc", "standard bank plc", "standard chartered bank",
    "state street bank europe ltd; and state street global markets international ltd", "the bank of london group limited and oplyse holdings limited",
    "the bank of new york mellon london branch & the bank of new york mellon international limited", "the bank of tokyo-mitsubishi ufj limited and mufg securities emea plc", "the co-operative bank plc", "co-operative bank plc",
    "the royal bank of scotland plc", "the royal bank of scotland plc and national westminster bank plc", "the royal bank of scotland plc and the royal bank of scotland n.v", "tsb bank", "ubs ag", "vanquis bank limited", "wyelands bank plc", "yorkshire building society",
  ],
  Investments: [
    "aberdeen asset managers limited and aberdeen fund management limited", "asia research and capital management ltd", "aviva investors global services limited", "care asset management limited", "charles schwab uk limited",
    "chase de vere independent financial adviser limited (formerly awd chase de vere limited)", "da vinci invest ltd", "gam international", "hargreave hale limited", "henderson investment funds limited",
    "inspirational financial management ltd (in administration)", "john joseph financial services limited", "lj financial planning ltd", "pembrokeshire mortgage centre limited", "porta verde financial services limited",
    "river & mercantile asset management llp", "sei investments (europe) limited", "sesame limited", "threadneedle asset management limited", "w h ireland limited", "westwood independent financial planners",
  ],
  "Securities and capital markets": [
    "adm investor services international limited", "arian financial llp", "bastion capital london limited", "bgc brokers lp, gfi securities limited and gfi brokers limited", "cenkos securities plc", "citigroup global markets limited", "citigroup global markets ltd",
    "credit suisse international", "dinosaur merchant bank limited", "ed&f man capital markets ltd", "execution noble & company limited (encl)",
    "forex capital markets limited (“fxcm ltd”) & fxcm securities limited (“fxcm securities”) (together “fxcm uk”)", "forex tb limited", "goldman sachs international", "icap europe limited", "infinox capital limited", "interactive brokers (uk) limited",
    "linear investments limited", "mako financial markets partnership llp", "martin brokers (uk) ltd (martins)", "merrill lynch international", "sapien capital limited", "sigma broking limited", "sunrise brokers llp", "tfs-icap limited",
    "the london metal exchange (rie)", "the tjm partnership limited (formerly known as neovision global capital limited) (in liquidation)", "tullet prebon (europe) limited", "xcap securities plc",
    "7722656 canada inc formerly trading as swift trade inc",
  ],
  Insurance: [
    "barents reinsurance s.a., london branch", "besso limited", "coverall worldwide ltd", "hdi global se", "jlt specialty limited", "millburn insurance company limited", "millburn insurance company limited (in administration)", "moorhouse group limited",
    "ms amlin underwriting limited", "prudential plc", "the prudential assurance company limited", "u k insurance limited",
  ],
  "Credit and lending": ["moneybarn limited", "quick purchase", "tfs loans limited (in administration)", "volkswagen financial services (uk) limited"],
  "Accounting and audit": ["pricewaterhousecoopers llp"],
};
