/**
 * Makes an Excel file with a frozen, coloured header row, filters, real dates
 * and coloured risk levels. The xlsx library can read and write cells but not
 * style them, so the sheets are written here and the library only zips them.
 */
export type Cell = string | number | null | undefined;
export interface Column {
  title: string;
  width: number;
  /** "score" shows one decimal place. "date" takes YYYY-MM-DD. "link" takes a web address. */
  kind?: "text" | "wrap" | "number" | "score" | "date" | "link";
  /** Colour the cells that hold a risk level. */
  levels?: boolean;
}
export interface Sheet { name: string; columns: Column[]; rows: Cell[][]; /** Columns kept in view while scrolling sideways. */ freeze?: number; filter?: boolean }

const STYLE = { text: 0, header: 1, wrap: 2, score: 3, date: 4, link: 5, number: 6 } as const;
const LEVEL_FILLS: Array<[label: string, fill: string, ink: string]> = [
  ["Low", "FFDDF0E7", "FF0B5C45"], ["Lower", "FFDDF0E7", "FF0B5C45"], ["Moderate", "FFFBEFCB", "FF5C3F04"], ["High", "FFFBE0CF", "FF8C360F"],
  ["Very high", "FFF6D0D0", "FF8A1C1C"], ["Do not do business", "FF3B1212", "FFFFFFFF"],
];

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";

const xml = (text: string) => text
  // Excel reads _x0041_ as a letter code, so typed text that looks like one is marked as plain text.
  .replace(/_(?=x[0-9A-Fa-f]{4}_)/g, "_x005F_")
  // Characters an XML file may not hold would stop Excel opening it at all.
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function columnLetter(index: number): string {
  let letters = "";
  for (let at = index + 1; at > 0; at = Math.floor((at - 1) / 26)) letters = String.fromCharCode(65 + ((at - 1) % 26)) + letters;
  return letters;
}

/** Days since 30 December 1899, which is how Excel keeps a date. */
export const excelDate = (iso: string) => Math.round((Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000);

function cell(value: Cell, kind: Column["kind"], ref: string): string {
  if (value === null || value === undefined || value === "") return "";
  if (kind === "date" && /^\d{4}-\d{2}-\d{2}/.test(String(value))) return `<c r="${ref}" s="${STYLE.date}"><v>${excelDate(String(value))}</v></c>`;
  if (typeof value === "number") return Number.isFinite(value) ? `<c r="${ref}" s="${kind === "score" ? STYLE.score : STYLE.number}"><v>${value}</v></c>` : "";
  // Inline text is never read as a formula, whatever it starts with.
  const style = kind === "wrap" ? STYLE.wrap : kind === "link" ? STYLE.link : STYLE.text;
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value.slice(0, 32_000))}</t></is></c>`;
}

function sheetXml(sheet: Sheet, active: boolean): { body: string; links: string[] } {
  const { columns, rows, freeze = 0, filter = true } = sheet;
  const last = columnLetter(columns.length - 1);
  const links: string[] = [];
  const linkRefs: string[] = [];
  const header = columns.map((column, at) => `<c r="${columnLetter(at)}1" s="${STYLE.header}" t="inlineStr"><is><t>${xml(column.title)}</t></is></c>`).join("");
  const body = rows.map((row, index) => {
    const number = index + 2;
    return `<row r="${number}">${columns.map((column, at) => {
      const ref = `${columnLetter(at)}${number}`;
      const value = row[at];
      if (column.kind === "link" && typeof value === "string" && /^https:\/\//.test(value)) {
        links.push(value);
        linkRefs.push(`<hyperlink ref="${ref}" r:id="rId${links.length}"/>`);
      }
      return cell(value, column.kind, ref);
    }).join("")}</row>`;
  }).join("");
  const corner = `${columnLetter(freeze)}2`;
  const pane = `<pane ${freeze ? `xSplit="${freeze}" ` : ""}ySplit="1" topLeftCell="${corner}" activePane="${freeze ? "bottomRight" : "bottomLeft"}" state="frozen"/>`;
  const coloured = rows.length ? columns.flatMap((column, at) => (column.levels ? [`${columnLetter(at)}2:${columnLetter(at)}${rows.length + 1}`] : [])) : [];
  let priority = 0;
  const rules = coloured.map((range) => `<conditionalFormatting sqref="${range}">${LEVEL_FILLS.map(([label], at) =>
    `<cfRule type="cellIs" dxfId="${at}" priority="${priority += 1}" operator="equal"><formula>"${label}"</formula></cfRule>`).join("")}</conditionalFormatting>`).join("");
  return {
    links,
    body: `${HEAD}<worksheet xmlns="${MAIN}" xmlns:r="${REL}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${last}${rows.length + 1}"/>`
      + `<sheetViews><sheetView showGridLines="0" ${active ? 'tabSelected="1" ' : ""}workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="16"/>`
      + `<cols>${columns.map((column, at) => `<col min="${at + 1}" max="${at + 1}" width="${column.width}" customWidth="1"/>`).join("")}</cols>`
      + `<sheetData><row r="1" ht="32" customHeight="1">${header}</row>${body}</sheetData>`
      + `${filter && rows.length ? `<autoFilter ref="A1:${last}${rows.length + 1}"/>` : ""}${rules}`
      + `${linkRefs.length ? `<hyperlinks>${linkRefs.join("")}</hyperlinks>` : ""}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`,
  };
}

const FONT = (extra: string, colour: string) => `<font>${extra}<sz val="11"/><color rgb="${colour}"/><name val="Calibri"/><family val="2"/></font>`;
const top = (extra = "") => `<alignment vertical="top"${extra}/>`;
const styles = () => `${HEAD}<styleSheet xmlns="${MAIN}"><numFmts count="2"><numFmt numFmtId="164" formatCode="d\\ mmm\\ yyyy"/><numFmt numFmtId="165" formatCode="0.0"/></numFmts>`
  + `<fonts count="3">${FONT("", "FF1E293B")}${FONT("<b/>", "FFFFFFFF")}${FONT("<u/>", "FF0B5C45")}</fonts>`
  + `<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0C4A35"/><bgColor indexed="64"/></patternFill></fill></fills>`
  + `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFE2E5DA"/></bottom><diagonal/></border></borders>`
  + `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7">`
  + `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1">${top()}</xf>`
  + `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>`
  + `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1">${top(' wrapText="1"')}</xf>`
  + `<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1">${top()}</xf>`
  + `<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1">${top(' horizontal="left"')}</xf>`
  + `<xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">${top()}</xf>`
  + `<xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1">${top()}</xf>`
  + `</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="${LEVEL_FILLS.length}">`
  + `${LEVEL_FILLS.map(([, fill, ink]) => `<dxf><font><color rgb="${ink}"/></font><fill><patternFill patternType="solid"><fgColor rgb="${fill}"/><bgColor rgb="${fill}"/></patternFill></fill></dxf>`).join("")}</dxfs></styleSheet>`;

/** The parts of the file, by their path inside it. */
export function workbookParts(sheets: Sheet[]): Map<string, string> {
  const type = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const parts = new Map<string, string>();
  parts.set("[Content_Types].xml", `${HEAD}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/>${sheets.map((_, at) => `<Override PartName="/xl/worksheets/sheet${at + 1}.xml" ContentType="${type}.worksheet+xml"/>`).join("")}</Types>`);
  parts.set("_rels/.rels", `${HEAD}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  const names = sheets.flatMap((sheet, at) => (sheet.filter !== false && sheet.rows.length
    ? [`<definedName name="_xlnm.Print_Titles" localSheetId="${at}">'${xml(sheet.name)}'!$1:$1</definedName>`, `<definedName name="_xlnm._FilterDatabase" localSheetId="${at}" hidden="1">'${xml(sheet.name)}'!$A$1:$${columnLetter(sheet.columns.length - 1)}$${sheet.rows.length + 1}</definedName>`] : []));
  parts.set("xl/workbook.xml", `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><bookViews><workbookView/></bookViews><sheets>${sheets.map((sheet, at) => `<sheet name="${xml(sheet.name)}" sheetId="${at + 1}" r:id="rId${at + 1}"/>`).join("")}</sheets>${names.length ? `<definedNames>${names.join("")}</definedNames>` : ""}</workbook>`);
  parts.set("xl/_rels/workbook.xml.rels", `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">${sheets.map((_, at) => `<Relationship Id="rId${at + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${at + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`);
  parts.set("xl/styles.xml", styles());
  sheets.forEach((sheet, at) => {
    const { body, links } = sheetXml(sheet, at === 0);
    parts.set(`xl/worksheets/sheet${at + 1}.xml`, body);
    if (links.length) parts.set(`xl/worksheets/_rels/sheet${at + 1}.xml.rels`, `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">${links.map((link, index) => `<Relationship Id="rId${index + 1}" Type="${REL}/hyperlink" Target="${xml(link)}" TargetMode="External"/>`).join("")}</Relationships>`);
  });
  return parts;
}

export async function makeWorkbook(sheets: Sheet[]): Promise<Uint8Array<ArrayBuffer>> {
  const { CFB } = await import("xlsx");
  const file = CFB.utils.cfb_new({ root: "R" } as never);
  const encoder = new TextEncoder();
  for (const [path, text] of workbookParts(sheets)) CFB.utils.cfb_add(file, `/${path}`, encoder.encode(text) as never, { unsafe: true } as never);
  // The library adds a marker entry of its own that Excel does not expect.
  CFB.utils.cfb_del(file, "/\u0001Sh33tJ5");
  return new Uint8Array(CFB.write(file, { fileType: "zip", type: "array", compression: true } as never) as ArrayBuffer);
}

export const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
