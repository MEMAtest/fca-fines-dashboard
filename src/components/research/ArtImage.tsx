import type { ResearchArt } from "../../data/researchArt.js";

/** An illustration that sits beside real text, so it is decoration to a screen reader when `quiet`. */
export function ArtImage({ art, lead = false, quiet = false }: { art: ResearchArt; lead?: boolean; quiet?: boolean }) {
  return (
    <img
      className="rj-art"
      src={art.file}
      width={art.width}
      height={art.height}
      alt={quiet ? "" : art.alt}
      loading={lead ? "eager" : "lazy"}
      decoding="async"
    />
  );
}
