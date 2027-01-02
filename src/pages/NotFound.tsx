import { Link } from "react-router-dom";
import { useSEO } from "../hooks/useSEO.js";

const containerStyle = {
  minHeight: "60vh",
  display: "flex",
  flexDirection: "column" as const,
  alignItems: "center",
  justifyContent: "center",
  padding: "2rem",
  textAlign: "center" as const,
};

const bodyStyle = {
  color: "#64748b",
  marginBottom: "1.5rem",
  maxWidth: "560px",
};

const linkStyle = {
  color: "var(--primary-500, #3b82f6)",
  textDecoration: "underline",
};

/**
 * What search engines are told when a page does not exist. A page that finds out only after loading its data (a
 * made-up firm, topic or year) uses this too: otherwise Google may list a blank page.
 */
export const NOT_FOUND_SEO = {
  title: "Page Not Found | Regulatory Fines",
  description:
    "The page you were looking for could not be found on Regulatory Fines.",
  canonicalPath: "/404",
  ogType: "website",
  robots: "noindex, follow",
};

export function NotFound() {
  useSEO(NOT_FOUND_SEO);

  return (
    <div style={containerStyle}>
      <h1 style={{ fontSize: "1.75rem", marginBottom: "0.75rem" }}>
        Page not found
      </h1>
      <p style={bodyStyle}>
        There is nothing at this address. It may have changed, or been typed
        wrongly.
      </p>
      <Link to="/" style={linkStyle}>
        Return to homepage
      </Link>
    </div>
  );
}
