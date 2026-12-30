import type { VercelRequest, VercelResponse } from "@vercel/node";
/** Temporary, preview only: which location headers arrive. Names and lengths, never an address. */
export default function handler(req: VercelRequest, res: VercelResponse) {
  if (process.env.VERCEL_ENV === "production") return res.status(404).end();
  const show = ["x-vercel-ip-country", "x-vercel-ip-country-region", "x-vercel-ip-as-number"];
  return res.status(200).json({ names: Object.keys(req.headers).filter((name) => name.startsWith("x-vercel")).sort(), values: Object.fromEntries(show.map((name) => [name, req.headers[name] ?? null])) });
}
