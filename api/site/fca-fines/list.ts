import type { VercelRequest, VercelResponse } from "@vercel/node";
import finesListHandler from "../../fca-fines/list.js";
import { allowWebsiteDataRequest } from "../../../server/services/developerApiAccess.js";

export default function handler(req: VercelRequest, res: VercelResponse) {
  allowWebsiteDataRequest(req);
  return finesListHandler(req, res);
}
