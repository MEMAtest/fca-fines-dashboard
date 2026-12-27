import "../styles/country-flag.css";

/** A country's flag, drawn from our own files so it looks the same on every device. */
export function CountryFlag({ iso2, name, size = "md" }: { iso2: string; name?: string; size?: "sm" | "md" | "lg" | "xl" }) {
  return (
    <img
      className={`country-flag country-flag--${size}`}
      src={`/flags/${iso2.toLowerCase()}.svg`}
      alt={name ? `Flag of ${name}` : ""}
      loading="lazy"
      decoding="async"
      width={30}
      height={20}
      onError={(event) => { event.currentTarget.style.visibility = "hidden"; }}
    />
  );
}
