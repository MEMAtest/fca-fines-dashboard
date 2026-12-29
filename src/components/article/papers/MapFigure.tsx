/** A ready-drawn world map from public/papers, with its title and what it measures. */
export function MapFigure({ src, title, note, alt }: { src: string; title: string; note: string; alt: string }) {
  return (
    <div className="pf-map">
      <h3>{title}</h3>
      <p>{note}</p>
      <img src={src} alt={alt} width={1000} height={490} loading="lazy" decoding="async" />
    </div>
  );
}
