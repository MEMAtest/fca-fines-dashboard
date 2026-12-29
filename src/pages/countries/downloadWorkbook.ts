import { requireExportAccess } from "../../account/exportAccess.js";
import { signedInEmail } from "../../account/accountApi.js";
import { loadOwnRatings, ownRatingsNow } from "../../account/ownRatingsStore.js";
import { buildCountryIndex } from "../../data/countryView.js";
import { localToday } from "../../data/ownRatings.js";
import { readSanctionedNames } from "../../hooks/useSanctionedNames.js";
import { saveFile } from "../../utils/fileDownload.js";

/** Signs the reader up if needed, then makes the Excel file. Null when all went well or the reader closed the sign-up. */
export async function downloadWorkbook(): Promise<string | null> {
  const grant = await requireExportAccess({ what: "country ratings", format: "xlsx", rows: buildCountryIndex().length });
  if (!grant) return null;
  try {
    const [{ countryWorkbook }, { makeWorkbook, XLSX_TYPE }, names] = await Promise.all([
      import("../../data/countryWorkbook.js"), import("../../utils/workbook.js"), readSanctionedNames().catch(() => null), loadOwnRatings(),
    ]);
    const own = ownRatingsNow();
    // Leaving a firm's own ratings out without a word would look as if they had none.
    if (signedInEmail() && own.state !== "ready") return "We could not read your own ratings, so the file was not made. Try again in a minute.";
    const today = localToday();
    const file = await makeWorkbook(countryWorkbook({ today, names, own: own.decisions }));
    saveFile(grant, new Blob([file], { type: XLSX_TYPE }), `regactions-country-risk-${today}.xlsx`);
    return null;
  } catch (error) {
    console.error("Country workbook failed", error);
    return "The Excel file could not be made. Try again in a minute.";
  }
}
