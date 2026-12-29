/** Terms of use, shared by the page and its prerendered copy so the two cannot drift. */
export const TERMS_URL = "https://regactions.com/terms";
export const COMMERCIAL_LICENCE_URL = `${TERMS_URL}#commercial`;
export const TERMS_UPDATED = "29 December 2026";
export const TERMS_DESCRIPTION =
  "What you can do with RegActions data for free, and when you need a paid licence.";
export const TERMS_INTRO =
  "RegActions is free to read. You need a paid licence to put our data in something you offer to customers.";

export const COUNTRY_LICENCE_LINE =
  "Free to read. Using these scores in a product or service for customers needs a licence.";

export interface TermsSection { id: string; heading: string; body: string[] }

export const TERMS_SECTIONS: TermsSection[] = [
  {
    id: "about-these-terms",
    heading: "About these terms",
    body: ["RegActions is run by MEMA Consultants. By using the site you agree to these terms. If you have a written agreement with us, that agreement comes first."],
  },
  {
    id: "free-use",
    heading: "What you can do for free",
    body: [
      "You can read every public page, and use what you find inside your own organisation, for example in your own risk assessments, research and board papers.",
      "You can sign up free and download our country ratings as an Excel file, for use inside your own organisation.",
      "You can quote a score or a figure if you credit “Data: RegActions”, link to regactions.com and give the date you took it.",
      "Some studies are marked CC BY-NC 4.0. You can share those under that licence.",
    ],
  },
  {
    id: "not-allowed",
    heading: "What you cannot do without a licence",
    body: [
      "You cannot copy the data in bulk beyond the files we offer for download, or use software to collect it from our pages.",
      "You cannot resell it, publish it as your own dataset, or use it to build a competing score.",
      "You cannot use it in a product or service for customers, whether or not you charge for it.",
    ],
  },
  {
    id: "commercial",
    heading: "Commercial licence",
    body: [
      "A commercial licence is paid and agreed in writing. It sets out what your customers can see, how much you can use, how long it lasts and how you credit us.",
    ],
  },
  {
    id: "api",
    heading: "API access",
    body: [
      "Approved organisations get one month free to test the API inside their own organisation. Access after that is paid. The free month does not cover showing our data to customers.",
      "An API key is for the approved organisation only. Keys issued before 27 December 2026 keep the terms they were given.",
    ],
  },
  {
    id: "accuracy",
    heading: "Accuracy and responsibility",
    body: [
      "Our data supports professional judgement. It is not legal advice and it does not decide whether you have met your obligations. Check the official source before you rely on a record.",
      "We work to keep the data right, but we cannot promise that it is complete, current or free of errors, or that the site will always be available. Nothing in these terms limits liability that the law does not allow us to limit.",
    ],
  },
  {
    id: "sources",
    heading: "Official sources",
    body: ["Regulator notices and other source material belong to their publishers, and their own terms apply."],
  },
  {
    id: "changes",
    heading: "Changes",
    body: ["We may update these terms. The date at the top shows the latest version."],
  },
];
