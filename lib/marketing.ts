/** Navigation for the public site. Pure data: safe in client and server components. */

export interface MarketingLink {
  href: string;
  label: string;
  /** Render as a plain <a>, never prefetched: for route handlers with side effects, which must only run when clicked. */
  plain?: boolean;
}

export const MARKETING_NAV: MarketingLink[] = [
  { href: "/#features", label: "Features" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/pricing", label: "Pricing" },
  { href: "/faq", label: "FAQ" },
];

export const FOOTER_GROUPS: { title: string; links: MarketingLink[] }[] = [
  {
    title: "Product",
    links: [
      { href: "/#features", label: "Features" },
      { href: "/#how-it-works", label: "How it works" },
      { href: "/pricing", label: "Pricing" },
      { href: "/faq", label: "FAQ" },
      // The interactive demo: a page with sample data, nothing saved, so a normal (prefetched) link is fine.
      { href: "/demo", label: "Try the demo" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About" },
      { href: "/contact", label: "Contact" },
      { href: "/login", label: "Sign in" },
      { href: "/signup", label: "Sign up free" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/terms", label: "Terms of service" },
      { href: "/privacy", label: "Privacy policy" },
      { href: "/refunds", label: "Cancellation & refunds" },
      { href: "/data-deletion", label: "Data deletion" },
    ],
  },
];
