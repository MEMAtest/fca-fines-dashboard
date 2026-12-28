import type { VercelRequest, VercelResponse } from "@vercel/node";
import ukSearchHandler from "../../uk-enforcement/search.js";
import { allowWebsiteDataRequest } from "../../../server/services/developerApiAccess.js";

export default function handler(req: VercelRequest, res: VercelResponse) {
  allowWebsiteDataRequest(req);
  return ukSearchHandler(req, res);
}
