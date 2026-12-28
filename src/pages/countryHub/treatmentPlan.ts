/**
 * The working checklist behind each activity on the Treatment tab.
 *
 * The checks are general good practice and are the same everywhere; what changes
 * with the country is the level, the reason for it and the sanctions position,
 * which all come from countryDecision.ts. Answers change which checks appear.
 */
export type ActivityId = "onboarding" | "payments" | "trade" | "corporate" | "monitoring";
export type Art = "onboarding" | "payments" | "trade" | "corporate" | "monitoring" | "certificate" | "owners" | "purpose" | "globe" | "signpost" | "magnifier" | "blocks" | "firm" | "lighthouse" | "review" | "checklist";

export interface Check {
  id: string;
  title: string;
  summary: string;
  consider: string[];
  evidence: string[];
  caution: string;
  art: Art;
}
export interface Question { id: string; label: string; options: Array<[id: string, label: string]>; optional?: boolean }
export interface Activity {
  id: ActivityId;
  /** The name countryDecision.ts uses for this activity. */
  source: string;
  title: string;
  art: Art;
  questions: Question[];
  prompts: Array<{ title: string; text: string }>;
}
export type Answers = Record<string, string>;

export const ACTIVITIES: Activity[] = [
  {
    id: "onboarding", source: "Customer onboarding", title: "Customer onboarding", art: "onboarding",
    questions: [
      { id: "customer", label: "Customer type", options: [["individual", "Individual"], ["company", "Company"], ["trust", "Trust"]] },
      { id: "link", label: "Connection", options: [["based", "Based there"], ["owner", "Owner or director is there"], ["business", "Trades or pays there"], ["assets", "Holds assets there"]] },
      { id: "firm", label: "Your firm", optional: true, options: [["bank", "Bank or lender"], ["payments", "Payments or e-money"], ["crypto", "Crypto"], ["investment", "Investments"], ["services", "Company or trust services"]] },
    ],
    prompts: [
      { title: "Ownership you cannot explain", text: "Layers, nominees or gaps the customer does not account for." },
      { title: "Activity that does not fit", text: "Plans or volumes that do not match the stated purpose." },
      { title: "An unclear connection", text: "No good reason for the link to this country." },
    ],
  },
  {
    id: "payments", source: "Payments and transactions", title: "Payments & transfers", art: "payments",
    questions: [
      { id: "direction", label: "Direction", options: [["outgoing", "Outgoing"], ["incoming", "Incoming"], ["intermediary", "Passing through"]] },
      { id: "party", label: "Other party", options: [["company", "Company"], ["individual", "Individual"], ["bank", "Bank or payment firm"], ["state", "Government body"]] },
    ],
    prompts: [
      { title: "Routing with no explanation", text: "Extra banks or countries in the chain without a reason." },
      { title: "Unclear purpose", text: "The reason for the payment is vague or unsupported." },
      { title: "Out of character", text: "Size, timing or destination does not match the customer." },
    ],
  },
  {
    id: "trade", source: "Trade and export activity", title: "Trade & export", art: "trade",
    questions: [
      { id: "role", label: "Goods are", options: [["export", "Going there"], ["import", "Coming from there"], ["transit", "Passing through"]] },
    ],
    prompts: [
      { title: "Goods that do not fit the buyer", text: "The product makes little sense for the stated business." },
      { title: "Odd prices or quantities", text: "Values that differ from the market or between documents." },
      { title: "Last-minute changes", text: "A new consignee, port or payer shortly before shipping." },
    ],
  },
  {
    id: "corporate", source: "Corporate clients", title: "Corporate clients", art: "corporate",
    questions: [
      { id: "ownership", label: "The company is", options: [["private", "Privately owned"], ["state", "State-linked"], ["listed", "Listed"]] },
    ],
    prompts: [
      { title: "Hidden state or political interest", text: "Officials, relatives or public money behind the company." },
      { title: "A structure without a purpose", text: "Entities that add complexity but no business reason." },
      { title: "Bad news about the people", text: "Credible reports about owners, directors or affiliates." },
    ],
  },
  {
    id: "monitoring", source: "Ongoing monitoring", title: "Ongoing monitoring", art: "monitoring",
    questions: [
      { id: "trigger", label: "What prompted this?", options: [["ownership", "Ownership change"], ["activity", "Unusual activity"], ["screening", "Screening alert"], ["periodic", "Periodic review"]] },
    ],
    prompts: [
      { title: "New owners or controllers", text: "Anyone added since the last review needs the same checks." },
      { title: "New country links", text: "Payments, suppliers or premises somewhere you did not expect." },
      { title: "The country itself changes", text: "A new listing, sanctions measure or risk score." },
    ],
  },
];

export const activityById = (id: string | null | undefined): Activity => ACTIVITIES.find((item) => item.id === id) ?? ACTIVITIES[0];

/** Every question starts on its first option, so the checklist is useful before anything is chosen. */
export function withDefaults(activity: Activity, answers: Answers = {}): Answers {
  return Object.fromEntries(activity.questions.map((question) => {
    const chosen = question.options.some(([id]) => id === answers[question.id]) ? answers[question.id] : undefined;
    return [question.id, chosen ?? (question.optional ? "" : question.id === "customer" ? "company" : question.options[0][0])];
  }));
}

const check = (id: string, title: string, art: Art, summary: string, consider: string[], evidence: string[], caution: string): Check =>
  ({ id, title, art, summary, consider, evidence, caution });

const FIRM_CHECKS: Record<string, Check> = {
  bank: check("firm-bank", "Check use by other parties", "firm", "Accounts that move money for someone else.",
    ["Ask whether the account will be used for other people’s money", "Understand any onward clients or nested accounts", "Set limits that match the stated use"],
    ["Account opening form", "Client money policy"], "Look further if third parties would use the account."),
  payments: check("firm-payments", "Check agents and payout partners", "firm", "Who else handles the money on the way.",
    ["Identify agents, distributors and payout partners", "Confirm each one is registered where it needs to be", "Agree who carries out which checks"],
    ["Agent list", "Partner agreements"], "Look further if a partner cannot be identified or checked."),
  crypto: check("firm-crypto", "Check wallets and their history", "magnifier", "Where the assets came from.",
    ["Confirm the customer controls the wallet", "Review the wallet’s transaction history", "Collect the sender and recipient details required for the transfer"],
    ["Wallet ownership proof", "Blockchain analysis report"], "Look further if funds trace to mixers or sanctioned addresses."),
  investment: check("firm-investment", "Check who the investors are", "owners", "The people behind the money invested.",
    ["Identify the underlying investors where someone invests for others", "Confirm the source of the money being invested", "Check that the investment suits the customer’s profile"],
    ["Investor register", "Source of funds evidence"], "Look further if underlying investors are not disclosed."),
  services: check("firm-services", "Check why the structure is needed", "blocks", "The business reason for the company or trust.",
    ["Ask what the structure is for", "Understand who asked for it and who will control it", "Keep a record of nominee arrangements"],
    ["Structure chart", "Tax or legal advice"], "Look further if the only reason given is privacy."),
};

const CONNECTION: Record<string, string> = {
  based: "Confirm where the customer really lives or operates", owner: "Confirm the role and location of the owner or director",
  business: "List the trading partners and expected payments there", assets: "Confirm what is held there and how it was paid for",
};

/** The checks for one activity, given the answers. */
export function checksFor(id: ActivityId, given: Answers, country: string): Check[] {
  const answers = withDefaults(activityById(id), given);
  if (id === "onboarding") {
    const purpose = check("purpose", "Document purpose and expected activity", "purpose", "What the relationship is for and what normal looks like.",
      ["Record why the customer wants the relationship", "Set out expected products, amounts and countries", "Decide what would prompt a review"],
      ["Business plan", "Contracts or invoices", "Customer explanation"], "Look further if the plan does not match the customer’s size or history.");
    const connection = check("connection", `Assess the connection to ${country}`, "globe", "How real and how important the link is.",
      [CONNECTION[answers.link], "Ask why this country is involved", "Look for links to other higher-risk places"],
      ["Proof of address", "Tax residency details", "Customer explanation"], "Look further if the link is unclear or has no business reason.");
    const first = answers.customer === "individual" ? [
      check("identity", "Verify the person", "certificate", "Name, date of birth and address from reliable sources.",
        ["Confirm identity from a reliable document or service", "Confirm where they live", "Screen for sanctions and political exposure"],
        ["Passport or national ID", "Proof of address", "Screening result"], "Look further if documents cannot be independently confirmed."),
      check("funds", "Understand the source of funds", "payments", "Where the money comes from.",
        ["Ask how the money was earned", "Compare it with their job and history", "Ask for evidence where the risk is higher"],
        ["Payslips or accounts", "Sale agreement", "Bank statements"], "Look further if wealth does not fit what you know about them."),
    ] : answers.customer === "trust" ? [
      check("trust", "Verify the trust", "certificate", "That it exists, and who runs it.",
        ["Confirm the trust’s name, date and governing law", "Identify every trustee", "Check whether it is on a trust register"],
        ["Trust deed", "Trust register extract", "Trustee identity documents"], "Look further if the deed is withheld or only partly shared."),
      check("control", "Identify who is behind the trust", "owners", "The people who fund it, benefit from it or control it.",
        ["Identify the person who set it up and any protector", "Identify beneficiaries, or the class they belong to", "Understand who can direct or remove the trustees"],
        ["Letter of wishes", "Beneficiary list", "Trustee confirmation"], "Look further if control sits with someone who is not named."),
    ] : [
      check("entity", "Verify the company", "certificate", "Name, number and status from the official register.",
        ["Confirm the name, number and status", "Confirm the registered and trading addresses", "Identify the directors and check their authority"],
        ["Company register extract", "Certificate of incorporation", "Director list"], "Look further if the company is new, dormant or hard to trace."),
      check("ownership", "Understand ownership and control", "owners", "The real people at the top of the structure.",
        ["Identify the direct owners and controllers", "Trace indirect ownership to real people", "Record how control is used in practice"],
        ["Ownership chart", "Company records", "Customer explanation"], "Look further if ownership or control is unclear."),
    ];
    return [...first, purpose, connection, ...(FIRM_CHECKS[answers.firm] ? [FIRM_CHECKS[answers.firm]] : [])];
  }
  if (id === "payments") {
    const party: Record<string, string> = {
      company: "Identify the company and who owns it", individual: "Confirm who the person is and why they are involved",
      bank: "Check the firm’s licence and who its customer is", state: "Confirm the body, the official and the approval behind the payment",
    };
    return [
      check("purpose", "Understand the purpose", "purpose", "A genuine business or personal reason.",
        ["Match the payment to an invoice, contract or stated need", "Check the amount makes sense", "Ask when the description is vague"],
        ["Invoice", "Contract", "Customer explanation"], "Look further if the reason is unclear or changes."),
      check("route", "Check the parties and the route", "signpost", "Everyone who touches the money, start to finish.",
        [party[answers.party], "Screen the parties, owners and banks", answers.direction === "intermediary" ? "Understand why the payment passes through you" : "Ask about any bank or country you did not expect"],
        ["Payment message", "Screening result", "Bank details"], "Look further if intermediaries appear without a reason."),
      check("consistency", "Compare with normal activity", "blocks", "Whether it fits what you know about the customer.",
        ["Compare the amount and frequency with past activity", "Check it fits the expected countries", "Look for payments split into smaller amounts"],
        ["Account history", "Customer profile"], "Look further if the payment is out of character."),
    ];
  }
  if (id === "trade") {
    return [
      check("goods", "Identify the goods and their use", "blocks", "What is moving, and what it is for.",
        ["Get a clear product description and tariff code", "Check whether an export licence is needed", "Ask how the goods will be used"],
        ["Commercial invoice", "Product specification", "Licence check"], "Look further if the goods could have a military use."),
      check("parties", answers.role === "import" ? "Check the supplier and origin" : "Check the buyer and final user", "owners", "Every party named in the deal.",
        [answers.role === "import" ? "Confirm where the goods were made and by whom" : "Identify who will finally use the goods", "Screen buyers, sellers, agents and vessels", "Check the business deals in these goods"],
        [answers.role === "import" ? "Certificate of origin" : "End-user statement", "Company records", "Screening result"], "Look further if the final user is not named."),
      check("documents", "Match the documents", "review", "Invoice, packing list and transport papers should agree.",
        ["Compare quantity, weight and value across documents", "Compare the price with the market", "Check payment comes from the buyer"],
        ["Bill of lading", "Packing list", "Payment record"], "Look further if documents differ or are amended late."),
      check("shipping", answers.role === "transit" ? "Understand the stopover" : "Check the shipping route", "trade", "Whether the journey makes sense.",
        [answers.role === "transit" ? "Ask why the goods pass through this country" : "Check the route is a normal one for these goods", "Look for stops near restricted places", "Confirm the goods arrived"],
        ["Shipping schedule", "Vessel tracking", "Proof of delivery"], "Look further if the route is longer than it needs to be."),
    ];
  }
  if (id === "corporate") {
    const second: Record<string, Check> = {
      private: check("political", "Look for political and state links", "magnifier", "Officials, relatives and public contracts.",
        ["Screen owners and directors for political exposure", "Ask about government contracts or licences", "Check for relatives or close associates of officials"],
        ["Screening result", "Contract list"], "Look further if links come to light that were not declared."),
      state: check("political", "Understand the state’s role", "lighthouse", "How much control the state has, and who uses it.",
        ["Record the state’s share and voting rights", "Identify the officials who make decisions", "Check whether the owner is under sanctions"],
        ["Shareholder register", "Board list", "Screening result"], "Look further if state control is wider than declared."),
      listed: check("political", "Confirm the listing", "magnifier", "Which exchange, and what it discloses.",
        ["Confirm the exchange and the listing status", "Identify holders with large stakes", "Read the latest annual report"],
        ["Exchange listing", "Annual report"], "Look further if shares are suspended or rarely traded."),
    };
    return [
      check("group", "Map the group", "blocks", "Parents, subsidiaries and who sits where.",
        ["Draw the structure to the people at the top", "Note every country in the chain", "Ask what each entity does"],
        ["Structure chart", "Group accounts"], "Look further if an entity has no clear role."),
      second[answers.ownership],
      check("standing", "Check licences and standing", "certificate", "Permission to do the business it does.",
        ["Confirm licences with the regulator", "Look for past enforcement action", "Search for credible bad news"],
        ["Regulator register", "Enforcement search", "News search"], "Look further if a licence is missing, limited or recent."),
      check("money", "Understand how it makes money", "payments", "Customers, suppliers and cash flow.",
        ["Read the latest accounts", "Identify the main customers and suppliers", "Compare expected payments with turnover"],
        ["Accounts", "Key contracts"], "Look further if income does not match the business."),
    ];
  }
  const changed: Record<string, [string, string[], string[]]> = {
    ownership: ["Confirm who joined or left", ["Get the new ownership chart", "Identify and screen every new owner or controller", "Ask why the change was made"], ["Updated ownership chart", "Register extract"]],
    activity: ["Establish what happened", ["List the transactions that stand out", "Ask the customer to explain them", "Compare with the expected activity on file"], ["Transaction list", "Customer explanation"]],
    screening: ["Decide if the match is real", ["Compare name, date of birth and location with the list entry", "Check owners and related parties too", "Stop activity while a possible sanctions match is open"], ["Screening alert", "List entry"]],
    periodic: ["Confirm what has changed", ["Ask the customer to confirm their details", "Compare activity with the last review", "Check for changes in the countries involved"], ["Last review", "Customer confirmation"]],
  };
  const [title, consider, evidence] = changed[answers.trigger];
  return [
    check("change", title, "monitoring", "Start with the facts.", consider, evidence, "Look further if the customer cannot explain the change."),
    check("refresh", "Refresh customer information", "certificate", "Replace anything that is out of date.",
      ["Update identity, address and ownership details", "Re-screen everyone linked to the customer", "Update expected activity"],
      ["Identity documents", "Screening result"], "Look further if updates are delayed or refused."),
    check("reassess", "Reassess the risk", "review", "Score the relationship again with what you now know.",
      [`Use the current rating for ${country}`, "Consider whether the level of checks is still right", "Get senior approval where the risk has gone up"],
      ["Risk assessment", "Approval record"], "Look further if the risk no longer fits what your firm accepts."),
    check("record", "Record the decision", "checklist", "What you decided, why and what happens next.",
      ["Write down the decision and the reason", "Set the next review date", "Consider whether a suspicious activity report is needed"],
      ["File note", "Review calendar"], "Speak to your reporting officer if you suspect money laundering."),
  ];
}

/** What the reader's own jurisdiction imposes on this country, from the sanctions record we hold. */
export const FIRM_PLACES: Array<[id: "UK" | "EU" | "US", label: string, words: string]> = [
  ["UK", "United Kingdom", "The UK"], ["EU", "European Union", "The EU"], ["US", "United States", "The US"],
];
export function firmPlaceNote(place: string, input: {
  country: string; complete: boolean; imposers: Array<{ imposer: string; active: boolean; tierLabel?: string }>; euHighRisk: boolean;
}): string | null {
  const entry = FIRM_PLACES.find(([id]) => id === place);
  if (!entry) return null;
  const [id, , words] = entry;
  const found = input.imposers.find((item) => item.imposer === id);
  const sanctions = !input.complete || !found
    ? `We have not finished checking ${words.replace("The", "the")} country sanctions on ${input.country}. Check the official list.`
    : found.active
      ? `${words} has sanctions on ${input.country} (${(found.tierLabel ?? "in force").toLowerCase()}).`
      : `${words} has no country sanctions on ${input.country}.`;
  return `${sanctions}${id === "EU" && input.euHighRisk ? ` ${input.country} is on the EU high-risk list.` : ""} Named people and companies still need screening.`;
}
