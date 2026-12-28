import { useEffect, useState, useSyncExternalStore } from "react";
import { checkSession, signedInEmail, signOut, subscribeAccount } from "./accountApi.js";
import "../styles/export-access.css";

/** "Signed in as … · Sign out". Renders nothing unless we know someone is signed in. */
export function ExportAccountLine({ check = false }: { check?: boolean }) {
  const email = useSyncExternalStore(subscribeAccount, signedInEmail, () => null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (check) void checkSession();
  }, [check]);

  if (!email) return null;
  return (
    <p className="export-account">
      <span>Signed in as <b>{email}</b></span>
      <button type="button" data-track="export sign out" onClick={async () => setFailed(!(await signOut()))}>Sign out</button>
      {failed && <span role="alert">Could not sign out. Please try again.</span>}
    </p>
  );
}
