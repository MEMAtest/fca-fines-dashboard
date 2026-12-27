import { useEffect, useState } from "react";
import { fetchUnifiedActivity, type UnifiedActivityResponse, type UnifiedOverviewParams } from "../api.js";

/** The last 12 months (or chosen years) by subject and sector. Never hands back figures for filters that are no longer chosen. */
export function useUnifiedActivity(params: UnifiedOverviewParams, enabled = true) {
  const key = JSON.stringify(params);
  const [state, setState] = useState<{ key: string; data: UnifiedActivityResponse | null; error: boolean }>({ key: "", data: null, error: false });

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    fetchUnifiedActivity(JSON.parse(key) as UnifiedOverviewParams)
      .then((data) => { if (active) setState({ key, data, error: false }); })
      .catch(() => { if (active) setState({ key, data: null, error: true }); });
    return () => { active = false; };
  }, [key, enabled]);

  const current = state.key === key;
  return { data: current ? state.data : null, error: current && state.error, loading: enabled && !current };
}
