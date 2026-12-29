import React from "react";
import ReactDOM from "react-dom/client";
import { AppRouter } from "./router.js";
import { Analytics } from "@vercel/analytics/react";
import "./styles/index.css";
import { isSensitiveAnalyticsPath } from "./utils/analyticsPath.js";

const analyticsAllowed = !isSensitiveAnalyticsPath(window.location.pathname);

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <AppRouter />
    {analyticsAllowed
      // Browsers driven by a test script, ours included, are not visitors.
      // What follows a # stays in the browser: on the watchlist it is the reader's own list.
      ? <Analytics beforeSend={(event) => (navigator.webdriver ? null : { ...event, url: event.url.split("#")[0] })} />
      : null}
  </React.StrictMode>,
);
