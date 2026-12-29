import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import {
  getStats,
  getTrends,
  getNotifications,
} from "./server/services/fcaFines.js";
import { getHomepageStats } from "./server/services/homepage.js";
import { getYearlySummary } from "./server/services/yearlySummary.js";
import { submitContactForm } from "./server/services/contact.js";
import {
  listBreachCategories,
  listYears,
  listSectors,
  listTopFirms,
  getFirmDetailsBySlug,
  getBreachDetailsBySlug,
  getSectorDetailsBySlug,
  getFcaFirmFines,
} from "./server/services/hubs.js";
import {
  getUKEnforcementStats,
} from "./server/services/ukEnforcement.js";
import { getUKEnforcementHealth } from "./server/services/ukEnforcementHealth.js";
import {
  getFcaFineCaseById,
  isValidFcaFineCaseId,
} from "./server/services/fcaFineCases.js";
import searchHandler from "./api/search.js";
import globeStatsHandler from "./api/globe/stats.js";
import unifiedSearchHandler from "./api/unified/search.js";
import finesListHandler from "./api/fca-fines/list.js";
import siteFinesListHandler from "./api/site/fca-fines/list.js";
import ukEnforcementSearchHandler from "./api/uk-enforcement/search.js";
import siteUkEnforcementSearchHandler from "./api/site/uk-enforcement/search.js";
import siteUnifiedSearchHandler from "./api/site/unified/search.js";
import unifiedStatsHandler from "./api/unified/stats.js";
import unifiedCompareHandler from "./api/unified/compare.js";
import unifiedOverviewHandler from "./api/unified/overview.js";
import unifiedActivityHandler from "./api/unified/activity.js";
import unifiedIndustriesHandler from "./api/unified/industries.js";
import boardPackLeadHandler from "./api/board-pack/leads.js";
import boardPackEvidenceHandler from "./api/board-pack/evidence.js";
import regulatorSourceStatusHandler from "./api/regulator-source-status.js";
import accountStartHandler from "./api/account/start.js";
import accountVerifyHandler from "./api/account/verify.js";
import accountSessionHandler from "./api/account/session.js";
import accountSignOutHandler from "./api/account/sign-out.js";
import accountExportHandler from "./api/account/export.js";
import accountChecklistHandler from "./api/account/checklist.js";
import accountCountryRatingsHandler from "./api/account/country-ratings.js";

const app = express();
app.use(cors());
app.use(express.json());

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, "dist");
app.use(express.static(distDir));

app.get("/api/fca-fines/list", async (req, res) => {
  await finesListHandler(req as any, res as any);
});

app.get("/api/site/fca-fines/list", async (req, res) => {
  await siteFinesListHandler(req as any, res as any);
});

app.get("/api/fca-fines/stats", async (req, res) => {
  try {
    const year = Number(req.query.year || new Date().getFullYear());
    const stats = await getStats(year === 0 ? 0 : year);
    res.json({ success: true, data: stats });
  } catch (error) {
    console.error("Stats endpoint error:", error);
    res.status(500).json({ success: false, error: "Failed to fetch stats" });
  }
});

app.get("/api/fca-fines/trends", async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit || "12"), 120);
    const period = (req.query.period as string) || "month";
    const year = Number(req.query.year || "0");

    const data = await getTrends(period, year, limit);
    res.json({ success: true, data });
  } catch (error) {
    console.error("Trends endpoint error:", error);
    res.status(500).json({ success: false, error: "Failed to fetch trends" });
  }
});

app.get("/api/fca-fines/notifications", async (_req, res) => {
  try {
    const notifications = await getNotifications(6);
    res.json({ success: true, data: notifications });
  } catch (error) {
    console.error("Notifications endpoint error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to fetch notifications" });
  }
});

app.get("/api/fca-fines/categories", async (_req, res) => {
  try {
    const data = await listBreachCategories();
    res.json({ success: true, data });
  } catch (error) {
    console.error("Categories endpoint error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to fetch categories" });
  }
});

app.get("/api/fca-fines/years", async (_req, res) => {
  try {
    const data = await listYears();
    res.json({ success: true, data });
  } catch (error) {
    console.error("Years endpoint error:", error);
    res.status(500).json({ success: false, error: "Failed to fetch years" });
  }
});

app.get("/api/fca-fines/sectors", async (_req, res) => {
  try {
    const data = await listSectors();
    res.json({ success: true, data });
  } catch (error) {
    console.error("Sectors endpoint error:", error);
    res.status(500).json({ success: false, error: "Failed to fetch sectors" });
  }
});

app.get("/api/fca-fines/firms", async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit || "100"), 1000);
    const data = await listTopFirms(limit);
    res.json({ success: true, data });
  } catch (error) {
    console.error("Firms endpoint error:", error);
    res.status(500).json({ success: false, error: "Failed to fetch firms" });
  }
});

app.get("/api/fca-fines/firm", async (req, res) => {
  try {
    const slug = String(req.query.slug || "").trim();
    if (!slug) {
      return res.status(400).json({ success: false, error: "Missing slug" });
    }
    const limit = Math.min(Number(req.query.limit || "200"), 5000);
    const data = await getFirmDetailsBySlug(slug, limit);
    if (!data) {
      return res.status(404).json({ success: false, error: "Firm not found" });
    }
    res.json({ success: true, data });
  } catch (error) {
    console.error("Firm endpoint error:", error);
    res.status(500).json({ success: false, error: "Failed to fetch firm" });
  }
});

app.get("/api/fca-fines/firm-hub", async (req, res) => {
  try {
    const slug = String(req.query.slug || "").trim();
    if (!slug) {
      return res.status(400).json({ success: false, error: "Missing slug" });
    }
    const data = await getFcaFirmFines(slug);
    if (!data) {
      return res
        .status(404)
        .json({ success: false, error: "FCA firm not found" });
    }
    res.json({ success: true, data });
  } catch (error) {
    console.error("FCA firm hub endpoint error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to fetch FCA firm hub" });
  }
});

app.get("/api/fca-fines/breach", async (req, res) => {
  try {
    const slug = String(req.query.slug || "").trim();
    if (!slug) {
      return res.status(400).json({ success: false, error: "Missing slug" });
    }
    const limitPenalties = Math.min(
      Number(req.query.limitPenalties || "10"),
      50,
    );
    const limitFirms = Math.min(Number(req.query.limitFirms || "10"), 50);
    const data = await getBreachDetailsBySlug(slug, limitPenalties, limitFirms);
    if (!data) {
      return res
        .status(404)
        .json({ success: false, error: "Breach not found" });
    }
    res.json({ success: true, data });
  } catch (error) {
    console.error("Breach endpoint error:", error);
    res.status(500).json({ success: false, error: "Failed to fetch breach" });
  }
});

app.get("/api/fca-fines/sector", async (req, res) => {
  try {
    const slug = String(req.query.slug || "").trim();
    if (!slug) {
      return res.status(400).json({ success: false, error: "Missing slug" });
    }
    const limitPenalties = Math.min(
      Number(req.query.limitPenalties || "10"),
      50,
    );
    const limitBreaches = Math.min(Number(req.query.limitBreaches || "10"), 50);
    const data = await getSectorDetailsBySlug(
      slug,
      limitPenalties,
      limitBreaches,
    );
    if (!data) {
      return res
        .status(404)
        .json({ success: false, error: "Sector not found" });
    }
    res.json({ success: true, data });
  } catch (error) {
    console.error("Sector endpoint error:", error);
    res.status(500).json({ success: false, error: "Failed to fetch sector" });
  }
});

// Keep this parameterised route after the named FCA fine routes so values such
// as "categories" and "sector" retain their existing handlers in local dev.
app.get("/api/fca-fines/:caseId", async (req, res) => {
  const caseId = String(req.params.caseId || "").trim().toLowerCase();
  if (!isValidFcaFineCaseId(caseId)) {
    return res.status(400).json({ success: false, error: "Invalid FCA fine case ID" });
  }

  try {
    const record = await getFcaFineCaseById(caseId);
    if (!record) {
      return res.status(404).json({ success: false, error: "FCA fine case not found" });
    }
    res.setHeader("Cache-Control", "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400");
    return res.json({ success: true, data: record });
  } catch (error) {
    console.error("FCA fine case endpoint error:", error);
    return res.status(500).json({ success: false, error: "Failed to fetch FCA fine case" });
  }
});

app.get("/api/uk-enforcement/search", async (req, res) => {
  await ukEnforcementSearchHandler(req as any, res as any);
});

app.get("/api/site/uk-enforcement/search", async (req, res) => {
  await siteUkEnforcementSearchHandler(req as any, res as any);
});

app.get("/api/uk-enforcement/stats", async (req, res) => {
  try {
    const data = await getUKEnforcementStats(
      req.query as Record<string, string>,
    );
    res.json(data);
  } catch (error) {
    console.error("UK enforcement stats endpoint error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to fetch UK enforcement stats" });
  }
});

app.get("/api/uk-enforcement/health", async (_req, res) => {
  try {
    const data = await getUKEnforcementHealth();
    res.json(data);
  } catch (error) {
    console.error("UK enforcement health endpoint error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to fetch UK enforcement health" });
  }
});

app.get("/api/search", async (req, res) => {
  await searchHandler(req as any, res as any);
});

app.get("/api/globe/stats", async (req, res) => {
  await globeStatsHandler(req as any, res as any);
});

app.get("/api/unified/search", async (req, res) => {
  await unifiedSearchHandler(req as any, res as any);
});

app.get("/api/site/unified/search", async (req, res) => {
  await siteUnifiedSearchHandler(req as any, res as any);
});

app.get("/api/unified/stats", async (req, res) => {
  await unifiedStatsHandler(req as any, res as any);
});

app.get("/api/unified/compare", async (req, res) => {
  await unifiedCompareHandler(req as any, res as any);
});

app.get("/api/unified/overview", async (req, res) => {
  await unifiedOverviewHandler(req as any, res as any);
});

app.get("/api/unified/activity", async (req, res) => {
  await unifiedActivityHandler(req as any, res as any);
});

app.get("/api/unified/industries", async (req, res) => {
  await unifiedIndustriesHandler(req as any, res as any);
});

app.post("/api/board-pack/leads", async (req, res) => {
  await boardPackLeadHandler(req as any, res as any);
});

app.post("/api/board-pack/evidence", async (req, res) => {
  await boardPackEvidenceHandler(req as any, res as any);
});

app.post("/api/account/start", async (req, res) => {
  await accountStartHandler(req as any, res as any);
});

app.post("/api/account/verify", async (req, res) => {
  await accountVerifyHandler(req as any, res as any);
});

app.get("/api/account/session", async (req, res) => {
  await accountSessionHandler(req as any, res as any);
});

app.post("/api/account/sign-out", async (req, res) => {
  await accountSignOutHandler(req as any, res as any);
});

app.all("/api/account/checklist", async (req, res) => {
  await accountChecklistHandler(req as any, res as any);
});
app.all("/api/account/country-ratings", async (req, res) => {
  await accountCountryRatingsHandler(req as any, res as any);
});

app.post("/api/account/export", async (req, res) => {
  await accountExportHandler(req as any, res as any);
});

app.get("/api/regulator-source-status", async (req, res) => {
  await regulatorSourceStatusHandler(req as any, res as any);
});

// Homepage stats endpoint
app.get("/api/homepage/stats", async (_req, res) => {
  try {
    const data = await getHomepageStats();
    res.json({ success: true, data });
  } catch (error) {
    console.error("Homepage stats endpoint error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to fetch homepage stats" });
  }
});

// Yearly summary endpoint
app.get("/api/yearly-summary/:year", async (req, res) => {
  try {
    const year = parseInt(req.params.year, 10);
    if (isNaN(year) || year < 2013 || year > 2100) {
      return res.status(400).json({ success: false, error: "Invalid year" });
    }
    const data = await getYearlySummary(year);
    res.json({ success: true, data });
  } catch (error) {
    console.error("Yearly summary endpoint error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to fetch yearly summary" });
  }
});

// Contact form endpoint
app.post("/api/contact", async (req, res) => {
  try {
    const { name, email, company, reason, message } = req.body;

    // Validate required fields
    if (!name || !email || !reason || !message) {
      return res
        .status(400)
        .json({ success: false, error: "Missing required fields" });
    }

    const result = await submitContactForm({
      name,
      email,
      company,
      reason,
      message,
      ip_address: req.ip,
      user_agent: req.get("user-agent"),
    });

    if (!result.success) {
      return res.status(500).json(result);
    }

    res.json(result);
  } catch (error) {
    console.error("Contact form endpoint error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to submit contact form" });
  }
});

app.get("/_vercel/insights/script.js", (_req, res) => {
  res
    .type("application/javascript")
    .send("window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)};");
});

app.get(/.*/, (req, res) => {
  res.sendFile(path.join(distDir, "index.html"));
});

// Global error handler (must be last)
app.use(
  (
    err: any,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    console.error("Unhandled error:", err);
    if (!res.headersSent) {
      res.status(500).json({ success: false, error: "Internal server error" });
    }
  },
);

const port = Number(process.env.PORT || 4000);
const server = app.listen(port, () => {
  console.log(`FCA fines dashboard running on http://localhost:${port}`);
});

void server;
