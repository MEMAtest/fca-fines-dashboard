import { useEffect, useMemo, useState } from "react";
import {
  fetchUnifiedOverview,
  type UnifiedOverviewParams,
  type UnifiedOverviewResponse,
} from "../api.js";

export function useWorkspaceOverview(params: UnifiedOverviewParams, enabled = true) {
  const stableParams = useMemo(() => params, [
    params.regulator,
    params.country,
    params.year,
    params.month,
    params.breachCategory,
    params.sector,
    params.q,
    params.outcome,
    params.currency,
    params.includeSourceCheck,
  ]);
  const [data, setData] = useState<UnifiedOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    setLoading(true);
    setError(null);
    fetchUnifiedOverview(stableParams)
      .then((response) => {
        if (active) setData(response);
      })
      .catch(() => {
        if (active) setError("Exact aggregate figures are temporarily unavailable.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [stableParams, enabled]);

  return { data, loading, error };
}
