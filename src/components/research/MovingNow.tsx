/** What is rising and falling: the last six full months against the six before. */
import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { Link } from "react-router-dom";
import { analysisSeries } from "../../data/analysisSeries.js";
import { formatBreachCategory } from "../../utils/labelConversion.js";
import { monthLabel } from "./articleSeries.js";

/** A small subject can double on a handful of cases, so it has to be of some size to be called a mover. */
const MIN_ACTIONS = 40;
const PER_DIRECTION = 4;
const NAMES: Record<string, string> = { CAPITAL_LIQUIDITY: "Capital and liquidity", MARKETS_SUPERVISION: "Markets supervision", AML: "Money laundering" };

export function movers(subjects: typeof analysisSeries.movement.subjects) {
  const sized = subjects.filter((item) => item.recent + item.prior >= MIN_ACTIONS && item.recent !== item.prior);
  const change = (item: (typeof sized)[number]) => item.recent - item.prior;
  return [
    ...sized.filter((item) => change(item) > 0).sort((a, b) => change(b) - change(a)).slice(0, PER_DIRECTION),
    ...sized.filter((item) => change(item) < 0).sort((a, b) => change(a) - change(b)).slice(0, PER_DIRECTION),
  ];
}

const range = ([from, to]: string[]) => `${monthLabel(from)} to ${monthLabel(to)}`;

function Line({ values }: { values: number[] }) {
  const peak = Math.max(...values, 1);
  const points = values.map((value, index) => `${((index / (values.length - 1)) * 100).toFixed(1)},${(22 - (value / peak) * 20).toFixed(1)}`);
  return (
    <svg className="rj-spark" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points.join(" ")} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function MovingNow() {
  const { movement } = analysisSeries;
  return (
    <section className="rj-section rj-moving" aria-labelledby="rj-moving-title">
      <div className="rj-section__head">
        <h2 id="rj-moving-title">Moving now</h2>
        <p>Actions recorded {range(movement.recent)}, compared with {range(movement.prior)}. All regulators we cover.</p>
      </div>
      <ul>
        {movers(movement.subjects).map((item) => {
          const up = item.recent > item.prior;
          const Icon = up ? TrendingUp : item.recent < item.prior ? TrendingDown : Minus;
          const percent = item.prior ? Math.round((Math.abs(item.recent - item.prior) / item.prior) * 100) : null;
          return (
            <li key={item.code}>
              <Link to={`/search?theme=${item.code}`}>
                <strong>{NAMES[item.code] ?? formatBreachCategory(item.code)}</strong>
                <span className={`rj-change rj-change--${up ? "up" : "down"}`}>
                  <Icon size={17} aria-hidden="true" />
                  {up ? "Up" : "Down"}{percent === null ? "" : ` ${percent}%`}
                </span>
                <span className="rj-numbers"><b>{item.recent}</b> now, {item.prior} before</span>
                <Line values={item.months} />
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="rj-note">Numbers can still rise as regulators publish late.</p>
    </section>
  );
}
