/** Words and examples for /customer-check, shared by the page and its prerendered copy. No React imports. */
export const CUSTOMER_CHECK_PATH = "/customer-check";
export const CUSTOMER_CHECK_TITLE = "Customer Country Risk Check | RegActions";
export const CUSTOMER_CHECK_DESCRIPTION =
  "Add the countries linked to a customer and see the risk level, which country is behind it, what to check and the official sources. Free to try, no names needed.";
export const CUSTOMER_CHECK_HEADING = "Check a customer’s country risk";
export const CUSTOMER_CHECK_INTRO =
  "Add the countries linked to a customer. You’ll see the risk level, which country is behind it, and what to check next.";
export const CUSTOMER_CHECK_PRIVACY = "Countries only, no names. The check runs in your browser, and the countries you choose are not sent to us.";

export const CUSTOMER_CHECK_RULES: Array<{ heading: string; body: string }> = [
  { heading: "The riskiest country counts", body: "We never average. Three low-risk countries can’t hide one that matters." },
  { heading: "A passport doesn’t raise the level", body: "Nationality can prompt a sanctions check on the person. It never makes the customer higher risk by itself." },
  { heading: "Your own rules", body: "Tell us whether you follow UK, EU or US rules. You’ll see what that law requires because of the country, and what is left to your judgement." },
  { heading: "Sanctions are shown separately", body: "Some countries under broad sanctions still have a moderate score. You see both, so neither is missed." },
  { heading: "You make the decision", body: "The check doesn’t accept or refuse anyone, and it doesn’t screen names against sanctions lists. You still need to do that." },
];

export const CUSTOMER_CHECK_API_HEADING = "Use it in your own system";
export const CUSTOMER_CHECK_API_INTRO =
  "With a licence, your system can send the same countries to our API and get the same answer back. Add ?format=pdf to the address for a dated PDF record to keep on file.";

export const CUSTOMER_CHECK_CURL = `curl -X POST https://regactions.com/api/customer-check \\
  -H "X-RegActions-Key: $REGACTIONS_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"links":[{"type":"incorporation","country":"GB"},{"type":"source_of_funds","country":"AE"}]}'`;

export const CUSTOMER_CHECK_EXAMPLES: Array<{ label: string; code: string }> = [
  { label: "Command line", code: CUSTOMER_CHECK_CURL },
  {
    label: "JavaScript",
    code: `const response = await fetch("https://regactions.com/api/customer-check", {
  method: "POST",
  headers: {
    "X-RegActions-Key": process.env.REGACTIONS_API_KEY,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    links: [
      { type: "incorporation", country: "GB" },
      { type: "source_of_funds", country: "AE" },
    ],
  }),
});
const check = await response.json();
console.log(check.level, check.nextStep);`,
  },
  {
    label: "Python",
    code: `import os, requests

check = requests.post(
    "https://regactions.com/api/customer-check",
    headers={"X-RegActions-Key": os.environ["REGACTIONS_API_KEY"]},
    json={"links": [
        {"type": "incorporation", "country": "GB"},
        {"type": "source_of_funds", "country": "AE"},
    ]},
    timeout=20,
).json()
print(check["level"], check["nextStep"])`,
  },
];
