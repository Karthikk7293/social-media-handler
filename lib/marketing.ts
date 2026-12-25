/** Navigation for the public site. Pure data: safe in client and server components. */

export interface MarketingLink {
  href: string;
  label: string;
  /** Render as a plain <a>, never prefetched: for route handlers with side effects, like /demo setting its cookie. */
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
      { href: "/demo", label: "Try the demo", plain: true },
    ],
  },
  {
    title: "Account",
    links: [
      { href: "/login", label: "Sign in" },
      { href: "/signup", label: "Get early access" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/terms", label: "Terms of service" },
      { href: "/privacy", label: "Privacy policy" },
      { href: "/data-deletion", label: "Data deletion" },
    ],
  },
];
