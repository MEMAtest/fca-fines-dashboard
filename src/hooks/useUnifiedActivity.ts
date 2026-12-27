import { useEffect, useState } from "react";
import { fetchUnifiedActivity, type UnifiedActivityResponse, type UnifiedOverviewParams } from "../api.js";

/** The last 12 months (or chosen years) by subject and sector. Keeps the last answer on screen while a new one loads. */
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

  return { data: state.data, error: state.error && state.key === key, loading: enabled && state.key !== key };
}
