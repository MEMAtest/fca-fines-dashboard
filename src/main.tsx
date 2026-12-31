import React from "react";
import ReactDOM from "react-dom/client";
import { AppRouter } from "./router.js";
import { Analytics } from "@vercel/analytics/react";
import "./styles/index.css";
import { analyticsUrl, asksNotToBeFollowed, isSensitiveAnalyticsPath } from "./utils/analyticsPath.js";

const analyticsAllowed = !isSensitiveAnalyticsPath(window.location.pathname) && !asksNotToBeFollowed(navigator);

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <AppRouter />
    {analyticsAllowed
      // Browsers driven by a test script, ours included, are not visitors.
      // What was typed or listed stays out: questions and searches are in the address, and a watchlist follows the #.
      ? <Analytics beforeSend={(event) => (navigator.webdriver ? null : { ...event, url: analyticsUrl(event.url) })} />
      : null}
  </React.StrictMode>,
);
