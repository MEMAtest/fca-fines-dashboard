import { expect, it } from "vitest";
import { emailSender } from "./emailSender.js";

it("puts the RegActions name on the address, once", () => {
  expect(emailSender({})).toBe("RegActions <alerts@memaconsultants.com>");
  expect(emailSender({ SES_FROM_EMAIL: " alerts@example.com " })).toBe("RegActions <alerts@example.com>");
  expect(emailSender({ SES_FROM_EMAIL: "RegActions <a@example.com>" })).toBe("RegActions <a@example.com>");
});
