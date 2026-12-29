import { useEffect, useState } from "react";
import { fetchUnifiedStats, type UnifiedStatsResponse } from "../api.js";

export interface RegulatorFigures {
  count: number;
  total: number;
  maxFine: number;
}

export type FiguresByCode = ReadonlyMap<string, RegulatorFigures>;

/** undefined while loading, null if the figures could not be read. */
export type FiguresState = FiguresByCode | null | undefined;

let saved: Promise<FiguresByCode> | null = null;

/** A regulator appears twice if it was ever saved under two full names, so its rows are added together. */
export function figuresByCode(rows: UnifiedStatsResponse["byRegulator"]): FiguresByCode {
  const figures = new Map<string, RegulatorFigures>();
  for (const row of rows) {
    const code = row.regulator.toUpperCase();
    const seen = figures.get(code) ?? { count: 0, total: 0, maxFine: 0 };
    figures.set(code, {
      count: seen.count + Number(row.count),
      total: seen.total + Number(row.total),
      maxFine: Math.max(seen.maxFine, Number(row.maxFine)),
    });
  }
  return figures;
}

/** Live records and fines (in pounds) for each regulator, read once and shared by the maps. */
export function useRegulatorFigures(): FiguresState {
  const [figures, setFigures] = useState<FiguresState>(undefined);
  useEffect(() => {
    let active = true;
    saved ??= fetchUnifiedStats().then((response) => figuresByCode(response.byRegulator));
    saved
      .then((next) => { if (active) setFigures(next); })
      .catch(() => {
        saved = null; // try again the next time a map opens
        if (active) setFigures(null);
      });
    return () => { active = false; };
  }, []);
  return figures;
}
