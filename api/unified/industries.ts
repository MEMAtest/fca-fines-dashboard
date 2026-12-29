import type { VercelRequest, VercelResponse } from "@vercel/node";
import postgres from "postgres";
import { buildServerlessPostgresOptions, resolveConnectionString } from "../../server/db.js";
import { industryDetail, listIndustries } from "../../server/services/industries.js";
import { industryFromSlug, recentYears } from "../../src/data/industries.js";

const databaseUrl = resolveConnectionString() || "";
const sql = postgres(databaseUrl, { ...buildServerlessPostgresOptions(databaseUrl), max: 2 });

/** Cases by industry, or one industry in detail. `years=all` covers everything we hold; otherwise the last five years. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const { industry: slug, country, years } = req.query;
  if (Array.isArray(country) || (country && !/^[A-Za-z]{2}$/.test(country))) return res.status(400).json({ error: "country must be a two-letter code" });
  if (years !== undefined && years !== "all") return res.status(400).json({ error: "years must be all, or left out" });
  const industry = slug === undefined ? null : industryFromSlug(String(slug));
  if (slug !== undefined && !industry) return res.status(404).json({ error: "We have no industry with that name" });
  const span = years === "all" ? null : recentYears();
  try {
    const data = industry ? await industryDetail(sql, industry, { country: country?.toUpperCase(), years: span }) : await listIndustries(sql, { country: country?.toUpperCase(), years: span });
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    return res.status(200).json(data);
  } catch (error) {
    console.error("Industries error:", error instanceof Error ? error.message : error);
    return res.status(500).json({ error: "Failed to retrieve cases by industry" });
  }
}
