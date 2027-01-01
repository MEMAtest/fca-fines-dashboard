/**
 * The FCA's own list of fines for a year. It opens that page with the first fine of the year, so until we
 * hold one the link goes to the year before: on 1 January 2027 the new address did not exist.
 */
export function fcaFinesPage(year: number, hasFines: boolean, now = new Date()) {
  const listed = !hasFines && year >= now.getUTCFullYear() ? year - 1 : year;
  return { year: listed, url: `https://www.fca.org.uk/news/news-stories/${listed}-fines` };
}
