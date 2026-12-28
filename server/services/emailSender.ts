/** Who our emails come from. The name matters: a bare address on a security code looks like someone else's. */
export function emailSender(env: NodeJS.ProcessEnv = process.env): string {
  const address = env.SES_FROM_EMAIL?.trim() || "alerts@memaconsultants.com";
  return address.includes("<") ? address : `RegActions <${address}>`;
}
