/**
 * Our own checks visit the live site all day: release acceptance, search monitoring
 * and server probes. They identify themselves with this name in the user agent, and
 * nothing they do is recorded as a visitor, a search or a download.
 */
export const OWN_AUTOMATION_USER_AGENT = "RegActionsMonitor/1.0";

function browserName(headers: Record<string, string | string[] | undefined> | undefined) {
  const value = headers?.["user-agent"];
  return Array.isArray(value) ? value.join(" ") : value ?? "";
}

export function isOwnAutomation(headers: Record<string, string | string[] | undefined> | undefined): boolean {
  return browserName(headers).includes("RegActionsMonitor/");
}

/** Search crawlers and scripted browsers are not visitors. */
export function isRobot(headers: Record<string, string | string[] | undefined>) {
  return /bot\b|crawl|spider|headless|lighthouse/i.test(browserName(headers));
}
