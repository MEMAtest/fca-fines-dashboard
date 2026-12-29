export const WATCHLIST_HEADING = "Watch the countries you work with";
export const WATCHLIST_INTRO = "Add your countries once. We check them every day and send one email when something changes, saying what it was, what it is now and why.";
export const WATCHLIST_TITLE = "Country Risk Watchlist and Email Alerts | RegActions";
export const WATCHLIST_DESCRIPTION = "Paste or upload the countries your firm works with. Get one email when FATF status, sanctions, EU lists or risk scores change, with the reason. Free.";
export const WATCHLIST_PRIVACY = "Your file is read on your own device and never sent to us. We only save the countries, and only if you ask for emails.";
export const WATCHLIST_RULES: ReadonlyArray<{ heading: string; body: string }> = [
  { heading: "What we watch", body: "FATF status, sanctions from the US, UK, EU and UN, the EU high-risk list, the EU tax list, the due diligence we recommend and the risk score. You can turn any of them off." },
  { heading: "What you receive", body: "One email for your whole list, only on days when something changed. Each change shows the answer before, the answer now and the reason where we have it on record." },
  { heading: "What we leave out", body: "Score moves smaller than half a point, because they are usually small updates to the source data. They add up, so a slow drift still reaches you, and the monthly score update lists every move." },
  { heading: "Changing your list", body: "Every email has a link to add or remove countries, pause or unsubscribe. A country you add is compared from that day on." },
];
