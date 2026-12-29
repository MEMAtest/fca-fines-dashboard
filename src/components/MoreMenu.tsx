import { Link } from "react-router-dom";

interface MoreLink { to: string; label: string; about: string }

/** Pages without a slot in the main bar, grouped by why someone would open them. */
const MORE_GROUPS: Array<{ title: string; links: MoreLink[] }> = [
  {
    title: "Tools",
    links: [
      { to: "/search?ask=1", label: "Ask RegActions", about: "Answers on enforcement, rules, countries and sectors" },
      { to: "/customer-check", label: "Customer check", about: "See the country risk behind a customer" },
      { to: "/watchlist", label: "Country watchlist", about: "Get an email when your countries change" },
      { to: "/board-pack", label: "Board pack", about: "Turn cases into a paper for your board" },
    ],
  },
  {
    title: "Browse",
    links: [
      { to: "/topics", label: "Topics", about: "Cases and guides on one subject" },
      { to: "/breaches", label: "Breach types", about: "What firms got wrong, with totals" },
    ],
  },
  {
    title: "RegActions",
    links: [
      { to: "/about", label: "About", about: "Who we are and where the data comes from" },
      { to: "/roadmap", label: "Roadmap", about: "What we are building next" },
      { to: "/contact", label: "Contact", about: "Ask for coverage, data or help" },
    ],
  },
];

const isCurrent = (to: string, pathname: string) => pathname === to || pathname.startsWith(`${to}/`);

export function isMoreActive(pathname: string) {
  return MORE_GROUPS.some((group) => group.links.some((link) => isCurrent(link.to, pathname)));
}

interface MoreMenuLinksProps {
  pathname: string;
  onNavigate: () => void;
  mobile?: boolean;
}

export function MoreMenuLinks({ pathname, onNavigate, mobile = false }: MoreMenuLinksProps) {
  return (
    <>
      {MORE_GROUPS.map((group) => (
        <div key={group.title} className="site-header__more-group" role="group" aria-label={group.title}>
          <span className="site-header__more-title" aria-hidden="true">{group.title}</span>
          {group.links.map((link) => {
            const current = isCurrent(link.to, pathname);
            return (
              <Link
                key={link.to}
                to={link.to}
                className={mobile
                  ? `site-header__mobile-link${current ? " site-header__mobile-link--active" : ""}`
                  : `site-header__more-item${current ? " site-header__more-item--active" : ""}`}
                aria-current={current ? "page" : undefined}
                onClick={onNavigate}
              >
                {link.label}
                {!mobile && <small>{link.about}</small>}
              </Link>
            );
          })}
        </div>
      ))}
    </>
  );
}
