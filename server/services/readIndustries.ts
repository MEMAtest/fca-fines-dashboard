/**
 * Industries found by reading the case, where the regulator gave none and neither the
 * name nor the wording settles it by rule. Read on 29 December 2026 from the notices and
 * summaries we hold; cases that did not settle it were left out. Names are as on our
 * records, in lower case, and count only for that regulator. Used only through sectorSql.ts.
 * No question marks: saved alerts replace the first one with a parameter.
 */
export const READ_INDUSTRIES: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  "ACPR": {
    "Banking": [
      "a, procédure n° 2018-01", "b, procédure n° 2017-08", "bnp paribas", "bnp paribas réunion", "caisse de credit municipal de toulon",
      "caisse de crédit municipal de x", "caisse d’epargne et de prevoyance du languedoc-roussillon", "caisse fédérale de credit mutuel",
      "caisse fédérale du crédit mutuel nord europe", "caisse régionale de credit agricole mutuel d'atlantique vendée",
      "caisse régionale de crédit agricole mutuel du languedoc", "isbank ag", "le crédit lyonnais", "societe generale", "société générale",
    ],
    "Currency exchange": [
      "ambition des freres et m. akash arif, son gérant", "auxiliaire parisienne de services financiers", "quick change", "société d'exploitation merson",
      "société d'exploitation or et change",
    ],
    "Insurance": [
      "abeille vie", "acmn vie", "allianz vie", "arca patrimoine", "assurever", "carco", "cnp assurances",
      "compagnie nantaise d'assurances maritimes et terrestres", "generali vie", "giag", "groupama gan vie", "m. x, président de la société a", "mgen vie",
      "mme maria alice vilar da lomba meneses", "mutex", "mutuelle de poitiers assurances", "résurgence assurances", "santiane.fr",
      "sarl cabinet de courtage innocent assurances", "sgp", "skandia life s.a", "société mma iard sa", "ufifrance patrimoine", "vaillance courtage",
    ],
    "Payments": [
      "a, procédure n° 2017-10", "aqoba ep", "cards off sa", "dirham express limited france", "lemon way", "moneygram international sa",
      "sigue global services ltd", "sigue global services sas", "société american express carte france", "société w-ha", "ticket surf international",
    ],
    "Securities and capital markets": [
      "arkeon finance", "natixis intérepargne",
    ],
  },
  "AFM": {
    "Accounting and audit": [
      "afm fines bdo for exam fraud", "baran audit",
    ],
    "Credit and lending": [
      "vodafone financial services",
    ],
    "Investments": [
      "arrowstreet capital", "van den brink",
    ],
    "Securities and capital markets": [
      "euronext amsterdam", "m. van wettum",
    ],
  },
  "AMF": {
    "Insurance": [
      "tec assurances",
    ],
    "Investments": [
      "bruno crastes", "capexis", "elliott advisors uk limited", "eres gestion", "h2o am llp", "inter gestion reim et de mm. gilbert rodriguez et jean",
      "sogenial immobilier et de m. jean",
    ],
    "Securities and capital markets": [
      "ab science", "air france-klm and mr a", "auplata", "bloomberg lp", "bourse direct et de mme catherine nini", "christian person", "christophe sapet",
      "ecor", "edf", "eric sebban", "forever winner international developmentits managing director and another person", "frédéric marty", "gad aiach",
      "iliad", "jean-louisthe", "karen pignet-aiach", "larry abensur", "michaël chetrit", "mikostart", "mnd (formerly montagne & neige développement)",
      "morgan stanley & co international plc", "mr clément miserez", "parrot", "rallye", "rob kamsteeg", "sr capital et de mm. denys sournac",
      "virtu financial europe and euronext paris", "yankel hassan",
    ],
  },
  "ASIC": {
    "Accounting and audit": [
      "melissa mcinnes trading as your super accountant", "nexia perth audit services pty ltd", "nicholas scott benbow",
    ],
    "Banking": [
      "australia new zealand banking group ltd", "suncorp-metway limited", "westpac banking corporation",
    ],
    "Credit and lending": [
      "abaz pty ltd", "bmw australia finance limited", "capital debt solutions australia pty ltd", "capital finance australia limited",
      "cash converters personal finance pty ltdcash converters international limited", "chapter two holdings pty ltd", "fair go finance pty ltd",
      "ferratum australia pty ltd", "graham claude rendell trading as key credit", "jacaranda finance pty ltd", "local appliance rentals pty ltd",
      "rent the roo pty ltd", "volkswagen financial services australia pty limited",
    ],
    "Crypto": [
      "bobbob pty ltd",
    ],
    "Energy and utilities": [
      "black mountain energy limited", "tlou energy ltd",
    ],
    "Insurance": [
      "aai limited", "aai limited trading as aami", "tal direct pty limited", "zurich australia limited",
    ],
    "Investments": [
      "australian advice network pty ltd", "australian financial planning solutions pty ltd", "dixon advisory group limited", "fundhost limited",
      "ia advice pty ltd", "sherrin partners services pty ltd", "skye money pty ltd", "smart financial capital pty ltd",
      "vanguard investments australia ltd",
    ],
    "Other industries": [
      "grill’d pty ltd", "mainfreight distribution pty limited", "mainfreight holdings pty ltd", "menzies aviation holdings (australia) pty ltd",
      "owens group australia pty. limited", "port phillip publishing pty ltd", "winslow constructors pty ltd",
    ],
    "Pensions": [
      "australian retirement trust pty ltd", "esuperfund pty ltd", "future super investment services pty ltd", "h.e.s.t. australia ltd",
      "host-plus pty ltd", "maritime super pty limited", "media super limited", "prime super pty ltd", "retail employees superannuation pty ltd",
      "tetra servicing pty ltd (formerly telstra super pty ltd)",
    ],
    "Retail and manufacturing": [
      "battery group limited", "betar prestige cars pty limited", "bing lee electrics pty ltd", "bob jane corporation pty ltd",
      "build run repair (australia) pty ltd", "global retail brands pty ltd", "h&m hennes & mauritz pty ltd", "harris scarfe pty ltd",
      "inditex australia pty ltd", "liberty holdings australia pty ltd", "liberty infrabuild ltd", "mccain foods (aust) pty ltd",
      "mecca brands nz pty ltd", "mecca brands pty ltd", "mj bale group pty ltd", "ovs investment corporation limited",
      "pernod ricard pacific holding pty ltd", "pratt consolidated holdings pty. ltd.", "pratt finance proprietary limited",
      "pratt holdings proprietary limited", "rtch pty ltd", "sephora australia pty ltd", "spendless shoes pty ltd", "the shoe group pty ltd",
      "visy board (wodonga) pty. ltd.", "visy board proprietary limited", "visy glass (australasia) pty ltd", "visy industries australia pty ltd",
      "visy industries holdings pty ltd", "visy kraft holdings pty. ltd.", "visy logistics pty ltd", "visy packaging holdings pty. ltd.",
      "visy packaging pty. ltd.", "visy pulp and paper pty. ltd.", "visy recycling australia pty ltd", "visy retail services pty ltd",
      "visypak operations pty. ltd.", "visypet pty. ltd.", "white fox boutique pty ltd",
    ],
    "Securities and capital markets": [
      "asx limited", "city index australia pty ltd", "fertoz limited", "midway limited", "sanhe building materials technology company limited",
    ],
    "Technology and telecoms": [
      "canva operations pty limited", "canva pty ltd", "canva trading pty ltd", "fusion books pty ltd", "ingram micro holdings (australia) pty limited",
    ],
  },
  "BDI": {
    "Banking": [
      "bcc credito etneo cc sc", "bcc crotonese cc sc", "bcc dei colli albani", "bcc don stella di resuttano soc. coop. (aml)",
      "cassa di risparmio di asti s.p.a.", "cassa di risparmio di volterra s.p.a.", "cassa raiffeisen della valle isarco",
      "cassa raiffeisen schlern-rosengarten", "cc di san calogero e maierato – bcc del vibonese", "unicredit spa",
    ],
    "Credit and lending": [
      "fidimed soc. coop. di garanzia collettiva dei fidi per azioni", "finanza e factor spa", "finanza e factor spa (aml)", "microcredito italiano spa",
      "scania finance italy s.p.a.",
    ],
    "Investments": [
      "advam partners sgr spa", "anthilia capital partners sgr spa", "art sgr spa", "hat sgr spa", "hedge invest sgr spa", "incanto sgr spa",
      "p & g sgr s.p.a.", "serenissima sgr spa", "synergo capital sgr spa", "value italy sgr s.p.a.",
    ],
    "Payments": [
      "diners club italia srl", "lemonway sas", "mooney spa", "ria payment ep s.a.u.",
    ],
    "Securities and capital markets": [
      "4timing sim spa", "directa sim s.p.a.", "intermonte sim s.p.a.", "progetto sim spa in a.s.",
    ],
  },
  "BMA": {
    "Insurance": [
      "777 re ltd.", "allianz life bermuda ltd.", "british steamship protection and indemnity (bermuda) limited", "general professional indemnity ltd",
      "pb life and annuity co. ltd", "swift intermediaries limited & david king", "u.s. re corp. international ltd.", "vesttoo alpha p&c ltd.",
    ],
    "Investments": [
      "sun life financial investments (bermuda) ltd",
    ],
    "Legal services": [
      "phoenix law chamber",
    ],
    "Trust services": [
      "estera services (bermuda) limited",
    ],
  },
  "BaFin": {
    "Accounting and audit": [
      "kmpro gmbh wirtschaftsprüfungsgesellschaft",
    ],
    "Banking": [
      "aktuelles & presse - bankhaus ludwig sperrer kg", "aktuelles & presse - barclays plc",
      "aktuelles & presse - landesbank hessen-thüringen girozentrale (helaba)", "aktuelles & presse - volksbank mittelhessen eg",
      "bankhaus ludwig sperrer kg", "barclays plc", "bforbank sa", "bunq b. v", "dekabank deutsche girozentrale", "kieler volksbank eg",
      "landesbank hessen-thüringen girozentrale (helaba)", "landesbank hessen-thüringen girozentrale fest", "landwirtschaftliche rentenbank",
      "norddeutsche landesbank girozentrale (nord/lb)", "norddeutschen landesbank girozentrale (nord/lb)", "oldenburgische landesbank ag",
      "raiffeisenbank auerbach-freihung eg", "raiffeisenbank lech-donau eg", "raiffeisenbank reute-gaisbeuren eg", "reisebank ag",
      "vereinigte volksbank eg, brakel", "volksbank brawo eg", "volksbank heidelberg-neckartal eg", "volksbank kleverland eg", "volksbank mittelhessen eg",
      "volksbank weschnitztal eg", "volksbank westerstede eg",
    ],
    "Credit and lending": [
      "aktuelles & presse - geschäftsleiter", "geschäftsleiter", "leasag", "social lease gmbh",
    ],
    "Investments": [
      "amundi s. a", "df deutsche finance investment gmbh",
    ],
    "Payments": [
      "alim trust", "western union retail services germany gmbh", "wise europe sa",
    ],
    "Securities and capital markets": [
      "aktuelles & presse - nbsh acquisition llc", "gesamtzahl der stimmrechte nicht rechtzeitig veröffentlicht", "mitteilungspflichten nicht erfüllt",
      "nbsh acquisition llc", "resolution capital limited", "stimmrechtsmitteilungen nicht rechtzeitig übermittelt", "unnamed firm (bafin)",
    ],
  },
  "CBI": {
    "Banking": [
      "ebs dac", "j.p. morgan administration services", "permanent tsb p.l.c.", "wells fargo international unlimited company",
    ],
    "Credit and lending": [
      "provident personal credit limited trading as provident",
    ],
    "Health and social care": [
      "icon plc",
    ],
    "Insurance": [
      "alico life international limited", "axa life europe dac", "axa mps financial limited", "hibernian direct limited", "jim mannion & co",
      "macdonagh boland crotty macredmond limited trading as aon macdonagh boland", "marsh ireland limited",
    ],
    "Investments": [
      "aviva investors ireland limited", "lgt capital partners",
    ],
    "Other industries": [
      "the irish times ltd",
    ],
    "Retail and manufacturing": [
      "c&c group plc", "e. tarrant & sons", "h.&p. car sales limited", "oxendale & co. limited", "ryan motor power limited",
    ],
    "Securities and capital markets": [
      "cantor fitzgerald ireland limited", "fexco stockbroking limited",
    ],
  },
  "CIMA": {
    "Crypto": [
      "ac holding limited",
    ],
    "Insurance": [
      "alesia re, spc", "alpha re limited", "artex risk solutions (cayman) limited", "atlas re, spc", "beechwood re",
      "cts captive management (cayman) ltd", "intrepid re, spc", "port royal reassurance company spc, limited", "providers re spc",
      "radmak international incorporated ltd",
    ],
    "Investments": [
      "kingsend capital partners, ltd", "kth capital limited", "platinum partners",
    ],
    "Securities and capital markets": [
      "12 peers capital markets, ltd", "blue ravine capital limited", "ccam co. ltd", "jolly capital limited", "rc advisory limited",
      "rsif management limited", "valor capital",
    ],
  },
  "CSSF": {
    "Accounting and audit": [
      "a réviseur d’entreprises agréé (approved statutory auditor)", "mr thierry grun",
    ],
    "Banking": [
      "bgl bnp paribas s.a.", "citibank europe plc, luxembourg branch", "j.p. morgan se, luxembourg branch",
    ],
    "Investments": [
      "abrdn investments luxembourg s.a.", "allianz global investors gmbh, zweigniederlassung luxembourg", "alter domus management company s.a.",
      "aviva investors luxembourg s.a.", "bedrock i gp s.à r.l.", "cardea international management s.a.", "cement gp",
      "eso management (luxembourg) limited sarl", "fonds aaa s.à r.l.", "fonds aaa sàrl", "franklin templeton international services s.à r.l.",
      "fundrock management company s.a.", "garbe logistic management company s.à r.l.", "generali investments luxembourg s.a.", "glacier capital s.à r.l.",
      "global investment opportunities partners", "gpmg", "historic car invest", "kasper management", "lia luxembourg investment advisors s.à r.l.",
      "lri invest s.a.", "luxcellence management company s.a.", "max gain capital s.à r.l.", "mbu general partners", "np capital gp s.à r.l.",
      "odysseus investments gp s.à r.l.", "petricca & co capital s.a.", "sophont management", "sparinvest s.a.", "voskhod capital s.à r.l.",
    ],
    "Other industries": [
      "transnet soc ltd",
    ],
    "Payments": [
      "alipay (europe) limited s.a.", "dock financial s.a.", "unzer luxembourg s.a.",
    ],
    "Real estate": [
      "adler group s.a.",
    ],
    "Retail and manufacturing": [
      "amber beverage group holding s.à r.l.",
    ],
    "Securities and capital markets": [
      "2 pm europe s.a.", "activtrades europe s.a.", "andreas capital s.a.", "fuchs & associés finance s.a.", "the investment firm vimco luxembourg s.a.",
    ],
    "Trust services": [
      "intertrust (luxembourg) s.à r.l.", "jtc (luxembourg) s.a.",
    ],
  },
  "DFSA": {
    "Accounting and audit": [
      "mr milind navalkar",
    ],
    "Credit and lending": [
      "enness limited",
    ],
    "Insurance": [
      "clements (dubai) limited", "ed broking (mena) limited", "mr wael abdelmohsen abdellatif mohamed emara",
    ],
    "Securities and capital markets": [
      "al ramz capital llc", "mr najim al attar",
    ],
  },
  "DNB": {
    "Banking": [
      "bunq b.v.", "de volksbank n.v.",
    ],
    "Currency exchange": [
      "travelex",
    ],
    "Payments": [
      "ccv group b.v.", "modulr finance b.v.", "suri-change", "yoursafe b.v.",
    ],
    "Pensions": [
      "trespa",
    ],
    "Securities and capital markets": [
      "afs e-venues b.v.", "black swan capital", "bondauction europe b.v.", "gmg europe b.v.",
    ],
    "Trust services": [
      "abilities trust b.v.", "amicorp", "amicorp netherlands b.v.", "athos business services (netherlands) b.v.", "bk (trust office)",
      "cis management", "cis management b.v.", "d-max corporate b.v.", "dts dutch trust services b.v.", "erez corporate service b.v.",
      "ijmond corporate solutions b.v.", "international trust services b.v.", "intertrust", "intertrust netherlands", "iq eq netherlands n.v.",
      "lewben netherlands b.v.", "pan-invest", "pan-invest b.v.", "tmf netherlands b.v.", "zenco",
    ],
  },
  "FCA": {
    "Accounting and audit": [
      "final notice issued to mha", "institute of certified bookkeepers",
    ],
    "Banking": [
      "achilles othon macris", "banque havilland s.a.", "james edward staley",
    ],
    "Credit and lending": [
      "topups loans ltd",
      "connect car finance ltd", "douglas jones", "howard roland duckett",
    ],
    "Currency exchange": [
      "rvb currency uk ltd",
    ],
    "Health and social care": [
      "gabokun dental care limited",
    ],
    "Insurance": [
      "harbinder panesar", "peter joseph halpin", "philip eley", "wayne anthony redgrave",
    ],
    "Investments": [
      "darren antony reynolds", "demetrios christos hadjigeorgiou", "geoffrey edward armin", "h2o am llp (h2o)", "jon frensham",
      "lighthouse advisory services limited", "matthew andrew creed", "ron treherne ifa ltd", "simon richard hughes", "stephen joseph burdett",
      "upper tribunal upholds crispin odey ban",
    ],
    "Legal services": [
      "landmark law limited",
    ],
    "Other industries": [
      "the claims team limited",
      "equifax limited", "leeds university union", "shc accident helpline limited",
    ],
    "Payments": [
      "kristo käärmann", "ms sherrie jean thackray", "param@ uk ltd",
    ],
    "Pensions": [
      "hartley pensions limited",
    ],
    "Retail and manufacturing": [
      "a & a windows direct limited", "a38 motor company ltd", "c&c sport&classics&cars ltd", "car kingdom ltd ltd", "car sales store ltd", "ckb cars",
      "downshire camping and caravans limited", "elite cars (wales) limited", "express vehicles limited", "first choice auto limited",
      "giovanni automobili ltd", "grahams cars", "kings car & commercials limited", "laurence bishop (trading as farnham van sales)", "leader autos ltd",
      "mac vehicles limited", "right car move limited", "sellthiscar limited", "sid car sales limited", "terence peters t/a dymchurch car centre",
      "tradecarsliverpool ltd", "westside cars limited",
    ],
    "Securities and capital markets": [
      "asia resource minerals plc (formerly bumi plc)", "daniel james plunkett", "david thomas davis", "esfera capital, agencia de valores, s.a.",
      "john wood group plc", "lamprell plc", "mark stevenson", "nestor healthcare group limited", "reckitt benckiser group plc", "rio tinto plc",
      "sir christopher gent", "vandana madhukar parikh",
    ],
    "Technology and telecoms": [
      "icr solutions (epos) limited",
    ],
  },
  "FIC": {
    "Accounting and audit": [
      "volschenk rekenmeesters",
    ],
    "Credit and lending": [
      "boikago savings and credit co-operative limited", "commercial credit solutions (pty) ltd", "debt free compiler cc", "leadfund debtor solutions",
      "loan 24 (pty) ltd", "loancircle (pty) ltd", "risima housing finance corporation", "staples bridging finance", "the platinum loan (pty) ltd",
    ],
    "Crypto": [
      "cape crypto (pty) ltd",
    ],
    "Education": [
      "boston city campus", "national education collaboration trust",
    ],
    "Investments": [
      "bird private client wealthcare (pty)ltd", "etfsa portfolio management company (ptyt) ltd", "graphite asset advisory",
    ],
    "Legal services": [
      "cox yeats cape town", "esme swart attorney", "fyfer legal inc", "kt legal cc", "ngoepe law inc", "shepstone and wylie pietermaritzburg",
      "steve merchak attorney", "trevor swartz attorney",
    ],
    "Other industries": [
      "auction operation (pty) ltd", "auctionman (pty) ltd", "barco auctioneers", "barwedi auctioneers", "goede hoop sitrus", "klein karoo agri (pty) ltd",
      "lively marketing (pty) ltd", "tusk construction support services (pty) ltd", "wh auctioneers (pty) ltd",
    ],
    "Real estate": [
      "5th avenue prop", "a2z holiday rentals (pty) ltd", "basic props 32", "execestates (pty) ltd", "globalprop pty ltd", "lazercor estates (pty) ltd",
      "maxprop digital (pty) ltd", "potch realti pty ltd", "vleissentraal eiendomme (pty) ltd",
    ],
    "Retail and manufacturing": [
      "3dna architecture and design t-a gold buyers", "african home supplies (pty) ltd", "afrisam sa (pty) ltd",
      "aldan trading (pty) ltd ta kia durban south", "apex truck and trailer (pty) ltd", "arnold chatz cars constantia kloof (pty) ltd-13-14",
      "arthlene ondernemings t-a auto unique", "atland chemicals", "auto conversion centre", "autocare car sales", "baj auto investments (pty) ltd",
      "barloworld ta barons belville", "bb vehicles phalaborwa ta bb mount fuji", "bestvest 227 cc ta kloof car sales",
      "bidvest mccarthy t-a chrysler jeep dodge centurion", "biz afrika 452 t-a global autohaus", "bodyshop equipment solutions (pty) ltd",
      "bus centre pty ltd", "capital auto world cc", "carbon black auto cc", "centurion truck and bus (pty) ltd", "citton cars",
      "claremont holdings (pty) ltd ta claremont volkswagen", "coca-cola beverages south africa (pty) ltd", "fairs outfitters",
      "farhad omar ismail trading trust t-a squad cars", "fink investments 5 cc ta sa motor corporation", "gold trader mossel bay",
      "hyde park auto ta sandton auto", "illovo sugar", "jwl landbou voorsieners (pty) ltd", "kynoch fertilizer", "langlaagte truck and car cc",
      "lisacars", "lsm distributors (pty) ltd ta porsche centre johannesburg", "lsm distributors (pty) ltd ta porsche centre pretoria",
      "luxury tech ta right cars", "metro car sales", "millstock cars (pty) ltd", "moto martin cc ta just carz", "mystic cars", "nationwide trucks cc",
      "randburg coin cc", "rifle range car sales (pty) ltd", "rodeosec cc ta truck traders", "sandown motor holdings ta mercedes benz northcliff",
      "scania south africa (pty) ltd", "smg auto cape town", "snap-on africa (pty) ltd", "south african gold coin exchange retailing as the scoin shop",
      "southern ambition 1302 cc ta noor auto", "southgate wheels", "strauss and reynders ta the motorland group",
      "summit auto trading (pty) ltd ta fury ford midrand", "tadocube t-a jaguar land rover hillcrest", "td motor mania ta inspecta car gezina",
      "tiger truck sales and spares (pty) ltd", "toyz auto", "truck direct (pty) ltd", "twin-a wholesalers",
    ],
    "Securities and capital markets": [
      "expansion fx markets (pty) ltd",
    ],
    "Trust services": [
      "integritus trust administrators", "zmm trusts management",
    ],
  },
  "FMAAT": {
    "Banking": [
      "alpenbank ag", "bank99 ag", "bawag p.s.k", "bnp paribas sa", "hypo noe landesbank für niederösterreich und wien ag",
      "liechtensteinische landesbank (österreich) ag", "notartreuhandbank ag", "person responsible of bawag p.s.k", "raiffeisen-landesbank steiermark ag",
      "raiffeisen-landesbank tirol ag", "raiffeisenbank altenmarkt-flachau-eben egen", "raiffeisenlandesbank niederösterreich-wien ag",
      "raiffeisenverband salzburg egen", "schoellerbank aktiengesellschaft", "volksbank niederösterreich ag", "volkskreditbank ag",
      "walser privatbank aktiengesellschaft", "wiener privatbank se",
    ],
    "Crypto": [
      "bitpanda gmbh", "dgrx sales gmbh", "quantum data analytics e.u",
    ],
    "Investments": [
      "3 banken-generali investment-gesellschaft m.b.h", "a person responsible of lansdowne partners austria gmbh",
      "allianz invest kapitalanlagegesellschaft mbh", "ampega investment gmbh", "iqam invest gmbh", "llb invest kapitalanlagegesellschaft m.b.h",
      "lva24 prozessfinanzierung gmbh", "masterinvest kapitalanlage gmbh", "partner of an issuer pursuant to article 94 and art",
      "partner of an issuer pursuant to article 94 and article 3 para", "raiffeisen kapitalanlage-gesellschaft mit beschränkter haftung",
      "schoellerbank invest ag", "security kapitalanlage aktiengesellschaft", "tih gmbh",
    ],
    "Pensions": [
      "a person responsible at vbv-pensionskasse ag",
    ],
    "Real estate": [
      "sido immobilien gmbh",
    ],
    "Securities and capital markets": [
      "a private investor by means of a penal order (by way of the accelerated conclusion of proceedings pursuant to article 22 para",
      "a private investor by way of a penal order (by way of the accelerated conclusion of proceedings pursuant to article 22 para",
      "a private investor due to breach of the ban on market manipulation the austrian financial market authority (fma) hereby announces that it has imposed a fine of eur 2,500.00 against a private investor due to breaches of the ban on market manipulation",
      "a retail investor (by way of the accelerated conclusion of proceedings pursuant to article 22 para", "alta pay group d.o.o",
      "amber immobilien- und beteiligungsverwaltungs gmbh", "an employee of an issuer", "an investment firm",
      "ban on insider trading pursuant to article 154 para", "biogena invest group ag", "ca immobilien anlagen aktiengesellschaft",
      "chief executive officer of an issuer", "cleen energy ag", "compass gruppe gmbh", "do&co aktiengesellschaft", "european lithium limited",
      "evax holding gmbh in liquidation, eurovea services, s.r.o", "heitkamp construction gmbh", "immofinanz ag",
      "lang & schwarz ag due to breach of the ban on market manipulation the austrian financial market authority (fma) hereby announces that it has imposed a fine of eur 325,500.00 against lang & schwarz ag with registered office in düsseldorf, germany",
      "linz textil holding ag", "market abuse regulations (regulation (eu) 596/2014)", "maschinenfabrik heid ag", "monte rosa privatstiftung",
      "pierer industrie ag", "rath aktiengesellschaft", "s immo ag", "strabag se", "vas holding gmbh", "web windenergie ag", "wienerberger ag",
      "wienerberger mitarbeiterbeteiligungs-privatstiftung", "wolford ag", "wolschner privatstiftung", "wolschner vermögensverwaltungs gmbh",
    ],
  },
  "FMANZ": {
    "Accounting and audit": [
      "allan facey", "pcc decision - richard owen dey and michael derek wood", "sam danieli",
    ],
    "Banking": [
      "alliant perpetual", "bnz", "kiwibank", "westpac",
    ],
    "Credit and lending": [
      "4j enterprise limited", "go car finance", "natalie ann carter", "prem gounder", "saanvi 2022 limited (trading as saaga mortgages)",
    ],
    "Crypto": [
      "jesse joseph vaughan",
    ],
    "Currency exchange": [
      "firma foreign exchange corporation (nz) limited", "western union business solutions (australia) pty ltd",
    ],
    "Health and social care": [
      "medical kiwi limited",
    ],
    "Insurance": [
      "aia", "anthony norman wilson", "fma warns registered financial adviser about misconduct", "garry james patterson", "hgl", "iag", "les vela",
      "tower limited", "vero",
    ],
    "Investments": [
      "aurora financial group limited", "barry kloogh (financial planning limited and impact enterprises limited)", "david mcewen", "devere",
      "investnow saving and investment service limited", "kalkine", "murray mcclune", "one management", "opes", "pathfinder", "simplicity", "vanguard",
    ],
    "Real estate": [
      "du val",
    ],
    "Securities and capital markets": [
      "alleged insider trading in rakon shares", "archer capital (pty) limited (archer) and healthcare industry limited (hil)", "arena capital/blackfort",
      "cbl", "circle markets limited", "clsa premium new zealand limited (clsap nz)", "ctrl investments", "ec markets previously known as ctrl",
      "eoin malcolm miller johnson", "eroad - hamish sansom and jeffrey peter honey", "franco belgiorno-nettis",
      "insider trading case involving heartland group holding limited shares",
      "investigation of potential disclosure breaches during the failure of wynyard group limited", "kevin young", "kok ding cheng", "mark stephen talbot",
      "mark warminger", "matthew hill", "oceania natural limited (onl) and associated individuals", "pushpay shares",
      "pushpay shares: peter and sarah huljich", "rockfort markets", "rodney mccall and morgan cooper limited",
      "sharesies limited and sharesies nominee limited", "tiger brokers (nz) limited",
    ],
    "Trust services": [
      "prince and partners",
    ],
  },
  "FSCA": {
    "Credit and lending": [
      "bayport financial services 2010 (pty) ltd",
    ],
    "Insurance": [
      "aag life (pty) ltd", "bryte life company ltd", "khulani mampondo burial society co-operative limited", "mostert begrafnisdienste cc",
      "sanlam developing markets limited", "taletso burial society cc",
    ],
    "Investments": [
      "forint investment solutions cc ta oyster portfolios and janos torok", "met collective investments (pty) ltd", "satrix managers (pty) limited",
      "stanlib collective investment (rf)(pty) limited", "stringfellow financial services (pty) ltd t/a stringfellow investments specialists",
    ],
    "Other industries": [
      "intelligent compliance and education (pty) limited", "kings international removers (pty) ltd mr rolf michael lamers",
      "mr zandisile christopher stali (director) ubomi unlimited projects (pty) ltd t/a ubomi fire protection",
      "mzwakazi general dealers cc trading as mzwakazi grocery scheme morongoe emily sititi", "nkc african economics (pty) ltd",
      "the relocations group (pty) ltd (the relocations group) and mr kyle bary tiltman (mr tiltman)",
    ],
    "Securities and capital markets": [
      "a2x (pty) ltd", "forex tutorials (pty) ltd", "global credit rating co. (pty) limited (global)",
      "itradefxlive (pty) ltd and mr sandile innocent shezi", "markus johannes jooste", "pioneer fx (pty) ltd mr quintin moorcroft",
      "thebe stockbroking pty li mited",
    ],
    "Technology and telecoms": [
      "ayo technology solutions limited", "comit technologies (pty) ltd", "dell computer (pty) limited",
    ],
    "Pensions": [
      "grant thornton capital (pty) limited", "retirement fund solutions holdings (pty) limited",
      "tdf fund administrators (pty) limited", "ultimate fund administrators (pty) limited",
    ],
  },
  "FSMA": {
    "Accounting and audit": [
      "monsieur cyrille jozef vanhees", "monsieur daniël praet et la srl danny praet - bedrijfsrevisor", "monsieur frank bloemen", "monsieur jan degryse",
      "monsieur pieter van den keybus", "éventuels manquements commis par x et y dans le cadre de leur mandat de commissaire (…)",
      "éventuels manquements commis par z dans le cadre de son mandat de commissaire [de] (…) lors de l’exercice comptable 2017",
    ],
    "Banking": [
      "argenta spaarbank sa", "belfius regio gent comm v", "beobank nv", "beobank sa", "bnp paribas fortis sa", "fortuneo", "rabobank",
    ],
    "Credit and lending": [
      "buy way personal finance sa",
    ],
    "Health and social care": [
      "algemeen ziekenhuis sint-maria vzw", "cardio3 biosciences", "cliniques de l'europe asbl", "onze-lieve-vrouwziekenhuis",
    ],
    "Insurance": [
      "assurances serge noblue", "athora belgium nv", "axa belgium nv", "axa belgium sa", "baloise belgium sa", "bureau d'assurances fuger sa",
      "confideo verzekeringen bv", "dkv belgium", "dvv zakenkantoor", "europ assistance", "fidea nv", "gestion inter assurances groupe sas",
      "p&v assurances sc", "p&v verzekeringen cv", "partners assurances", "vanbreda risk & benefits",
    ],
    "Investments": [
      "axa im benelux s.a.", "carmignac gestion sa",
    ],
    "Other industries": [
      "antwerp advanced business travel services nv et ba bts nv", "fedex express be bv", "quatra transport bv", "roularta media group",
      "roularta media group nv",
    ],
    "Pensions": [
      "ibp telenet", "ibp veldkant",
    ],
    "Retail and manufacturing": [
      "fnac belgium nv", "geberit nv", "ikea belgium nv", "laiterie des ardennes sc", "mebo steel bv", "thiry paints oost-vlaanderen bv",
      "vleeswaren de keyser nv", "westinghouse electric belgium sa",
    ],
    "Securities and capital markets": [
      "ava trade eu ltd", "icfd ltd", "keyware technologies, leleux associated brokers, x et y et de mm. a, b, c et d", "plus500",
    ],
    "Technology and telecoms": [
      "epam sysyems.be", "proximus sa", "winamp group sa et m. alexandre saboundjian",
    ],
  },
  "FSRA": {
    "Accounting and audit": [
      "mbk auditing llc",
    ],
    "Crypto": [
      "ac holding limited (adgm)", "ac limited (hayvn)", "payward mena holdings limited",
    ],
    "Investments": [
      "wealthface limited",
    ],
    "Trust services": [
      "praxisifm trust limited",
    ],
  },
  "FSS": {
    "Banking": [
      "미즈호", "아이엠뱅크", "토스뱅크 주식회사",
    ],
    "Credit and lending": [
      "㈜우리카드", "㈜케이비국민카드", "광주어룡", "김포농업협동조합", "동래농협", "롯데카드㈜", "순천농협", "신한카드㈜", "안산농협", "양주축산농협", "제천단양축산업협동조합", "하나카드㈜", "한국양계농협",
    ],
    "Insurance": [
      "(주)리더스에셋어드바이저", "(주)은성라이프", "(주)제우스라이프", "(주)프리원", "(주)한국지에이금융서비스", "㈜글로벌금융판매", "㈜비엡시금융서비스", "㈜에즈금융서비스", "㈜영진에셋", "㈜인포유금융서비스", "㈜케이엠아이에셋",
      "굿리치주식회사", "나무에셋(주)", "디비금융서비스㈜", "라이나원", "리더스금융판매㈜", "메가㈜", "메트라이프금융서비스 주식회사", "서평택", "에이비에이금융서비스 주식회사", "에이티에셋(주)", "엑셀금융서비스 주식회사", "인카금융서비스㈜",
      "주식회사 뉴니케", "지에이코리아주식회사", "케이비라이프파트너스", "케이에프지㈜", "케이지에이에셋㈜", "프라임에셋㈜", "한국중앙에셋(주)", "한솔금융서비스 주식회사", "한화라이프랩㈜",
    ],
    "Investments": [
      "(주)팍스넷", "그래비티프라이빗에쿼티", "뉴츠컴퍼니", "대구태풍주식공부방", "대박투자그룹", "데일리투자그룹", "레고컴퍼니", "명성플러스", "비전컨설팅그룹 주식회사", "선진인베스트", "성수클럽", "어스얼라이언스 주식회사", "오즈커뮤니티",
      "월드에프엔에이치", "이섭투자컨설팅", "이오홀딩스", "이지스리얼에셋투자운용 주식회사", "인트러스투자운용 주식회사", "제이에스투자클럽", "주식회사 뉴지스탁", "주식회사 데이비드파트너스", "주식회사 데일리스탁", "주식회사 데일리인베스트먼트",
      "주식회사 미래국민파트너", "주식회사 바로경제연구소", "주식회사 세종기업데이터", "주식회사 알리솔루션", "주식회사 에이아이비", "주식회사 에이치비투자그룹", "주식회사 에이피앤아이", "주식회사 인베스트리에셋", "주식회사 잠실글로벌",
      "주식회사 카마트솔루션", "주식회사 티밸류홀딩스", "주식회사 푸른숲에셋", "주식회사 푸시", "주차프", "타이거대체투자운용주식회사", "확률과 통계",
    ],
    "Payments": [
      "㈜카카오페이", "네이버파이낸셜㈜", "주식회사 위루트파이낸셜", "쿠팡페이㈜",
    ],
    "Trust services": [
      "우리자산신탁", "코람코자산신탁", "하나자산신탁", "한국자산신탁",
    ],
  },
  "GFSC": {
    "Banking": [
      "mrs dean", "skipton international limited",
    ],
    "Insurance": [
      "mr richard julian wickins", "mr richard julian wickins (\"mr wickins\")", "mr robert", "mr schofield", "mr steyn", "mr watchorn", "mr x",
      "utmost worldwide limited", "utmost worldwide limited, mr leon steyn and mr james alexander watchorn",
    ],
    "Investments": [
      "mr penney", "mr roxby",
    ],
    "Trust services": [
      "each of mr hannah", "equiom (guernsey) limited", "louvre trust (guernsey) limited", "mr bachelet", "mr baudains", "mr borman", "mr conway",
      "mr dekker", "mr enevoldsen", "mr hannah", "mr hunter", "mr lane", "mr le tissier", "mr turner", "mr tustin", "mr whitworth", "mrs dowding",
      "mrs queripel", "mtcl", "willow trust limited",
    ],
  },
  "HKMA": {
    "Banking": [
      "ca indosuez (switzerland) sa, hong kong branch", "commerzbank ag, hong kong branch", "li shek tang", "ubs ag, hong kong branch",
      "westpac banking corporation, hong kong branch",
    ],
    "Payments": [
      "33 financial services limited", "epaylinks technology co., limited", "tng (asia) limited", "wechat pay hong kong limited",
    ],
  },
  "ICO": {
    "Charities and non-profits": [
      "penny appeal",
    ],
    "Credit and lending": [
      "breathe services ltd", "national debt advice limited",
    ],
    "Energy and utilities": [
      "bluon energy ltd",
    ],
    "Health and social care": [
      "23andme", "allied health professionals", "warrington and halton hospitals nhs foundation trust",
    ],
    "Insurance": [
      "qonain hussain", "rizwan manjra – proceeds of crime act",
    ],
    "Legal services": [
      "dpp law ltd", "jackson quinn",
    ],
    "Other industries": [
      "allay claims ltd", "bharat singh chand", "complete marketing services ltd", "debbie okparavero and maliha islam – proceeds of crime act",
      "digivo media limited", "dr telemarketing", "gap personnel holdings limited", "grs (roadstone) limited", "jacksons marketing ltd",
      "post office limited", "power leisure bookmakers limited", "poxell ltd", "quick tax claims limited", "recruitment company reprimand",
      "sa assistance ltd", "the labour party", "thermotech wall and loft surveys ltd",
    ],
    "Public services": [
      "birmingham children's trust community interest company", "geoffrey smith", "home office", "local government data unit - wales",
      "ministry of justice", "national crime agency", "police service of scotland",
    ],
    "Retail and manufacturing": [
      "direct clothing co. (uk) limited", "elderly aids limited",
    ],
    "Technology and telecoms": [
      "advanced computer software group limited", "grindr llc", "ogi networks limited", "virgin media limited",
    ],
  },
  "IOMFSA": {
    "Other industries": [
      "cornerstone crew management (m.i.) limited", "döhle yachts management services limited",
    ],
    "Trust services": [
      "fedelta trust limited", "iq eq (isle of man) limited",
    ],
  },
  "JFSC": {
    "Trust services": [
      "equity trust (jersey) limited", "iq eq (jersey) limited (formerly, first names (jersey) limited)",
    ],
  },
  "MAS": {
    "Banking": [
      "credit suisse ag",
    ],
    "Crypto": [
      "three arrows capital’s zhu su and kyle livingston davies",
    ],
    "Payments": [
      "bsquared technology pte ltd",
    ],
    "Securities and capital markets": [
      "chua han boon kenneth", "gui boon sui", "mr chong yew mun alan", "tay joo heng",
    ],
  },
  "MFSA": {
    "Accounting and audit": [
      "nexia bt",
    ],
    "Banking": [
      "credit institution", "fimbank p.l.c", "international banking corporation (malta) plc", "satabank p.l.c",
    ],
    "Crypto": [
      "ivaja limited", "moonpay limited", "nmva limited", "nmva ltd", "vfasp",
    ],
    "Currency exchange": [
      "corporate & commercial fx services limited (\"the institution\")",
    ],
    "Insurance": [
      "apc travel bureau ltd", "axeria re limited", "bisazza alberto", "christopher zahra", "john radford",
    ],
    "Investments": [
      "403 error", "aif", "ariadne capital eco2 vc limited partnership", "company", "investment services company", "investment services provider",
      "novium ag investment solutions", "pif", "recognised private collective investment scheme",
    ],
    "Payments": [
      "daily payment international limited (''daily payment'' and/or the ''institution'')", "em@ney plc", "insignia cards limited (\"the institution\")",
      "mistral pay ltd (\"mistral\" and/or \"the institution\")",
    ],
    "Pensions": [
      "stm malta trust and company management limited",
    ],
    "Securities and capital markets": [
      "a25 gold producers corp", "an issuer", "ariadne capital malta limited", "cosmic financial services (malta) limited", "d.b.r. investments limited",
      "dorian & rita desira (\"the pdmr\")", "fx-cam consulting and advertisement limited", "hom re limited", "intrepid capital ltd", "investment firm",
      "investment service provider", "montaigne investment (malta) ltd", "mpm capital investments limited", "pdmr", "yacht lift malta plc",
    ],
    "Trust services": [
      "confiance malta limited", "csp", "e&amp;s consultancy limited", "family office limited", "family office malta limited", "iosif galea",
      "mare nostrum melita limited", "s&d yachts limited", "venture services limited",
    ],
  },
  "PRA": {
    "Banking": [
      "mr james staley",
    ],
  },
};
