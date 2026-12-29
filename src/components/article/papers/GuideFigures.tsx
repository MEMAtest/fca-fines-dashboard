/** Real pictures of the site for the how-to guide, each one opening the page it shows. */
import { Link } from "react-router-dom";
import { FigureTable } from "../charts.js";
import type { PaperFigures } from "./index.js";

const HEIGHTS: Record<string, number> = { country: 780, rules: 807, list: 467, watch: 623, sectors: 709, board: 695 };

const SHOTS: Array<[heading: string, file: string, to: string, alt: string, caption: string]> = [
  ["1. Read the rating and the reasons", "country", "/countries/vietnam", "The Vietnam country page, with a score of 6.5 out of 10, high risk", "Vietnam, December 2026: the score, the lists it is on and what to do."],
  ["2. See which rules apply to you", "rules", "/countries/vietnam#rules", "The rules window for Vietnam with the European Union tab open, listing two things a firm must do", "Choose where your firm is based. Each duty names the law behind it."],
  ["3. Keep a record where you disagree", "list", "/countries?tab=yours", "The Your list page with two countries, showing the RegActions rating beside the firm's own rating and reason", "An example with made-up entries. Panama is flagged because an official list changed after the decision."],
  ["4. Get told when something changes", "watch", "/watchlist", "The watchlist page, with the choices of what to be emailed about", "Pick the countries, then pick what you want to hear about."],
  ["5. Learn from real cases", "sectors", "/sectors", "The fines by industry table, with cases, amounts and main reasons for each industry", "Start with your own industry, then open the cases."],
  ["6. Take it to your board", "board", "/board-pack", "The board pack builder, where you choose the type of firm and the focus", "The preview changes as you choose. Downloading the PDF needs a free sign-up."],
];

const WhereToGo = () => (
  <FigureTable caption="Which page answers your question" head={["Your question", "Go to", "Sign-up"]} rows={[
    ["How risky is this country, and why?", <Link to="/countries/vietnam">Country rating</Link>, "Not needed"],
    ["What does the law ask of us?", <Link to="/countries/rules">Which rules apply to you</Link>, "Not needed"],
    ["What do we think, and why?", <Link to="/countries?tab=yours">Your list</Link>, "Free account"],
    ["Has anything changed?", <Link to="/watchlist">Watchlist</Link>, "Email address only"],
    ["What have firms like ours been fined for?", <Link to="/sectors">Fines by industry</Link>, "Not needed"],
    ["What do we tell the board?", <Link to="/board-pack">Board pack</Link>, "Free, to download"],
  ]} />
);

export const GUIDE_FIGURES: PaperFigures = { "": WhereToGo, ...Object.fromEntries(SHOTS.map(([heading, file, to, alt, caption]) => [heading, function Shot() {
  return (
    <figure className="pf-shot">
      <Link to={to}><picture>
        {file !== "list" && <source media="(max-width: 640px)" srcSet={`/papers/guide/${file}-phone.webp`} width={780} height={file === "rules" ? 1164 : 1026} />}
        <img src={`/papers/guide/${file}.webp`} alt={alt} width={1200} height={HEIGHTS[file]} loading="lazy" decoding="async" />
      </picture></Link>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}])) };
