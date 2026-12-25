import {
  CalendarDays,
  ChartLine,
  FileChartColumn,
  Inbox,
  LayoutDashboard,
  ListChecks,
  Plug,
  ShieldCheck,
  UserPlus,
  Settings,
  SquarePen,
  type LucideIcon,
} from "lucide-react";

/**
 * Who the sidebar is for, as plain data from the app layout. Deliberately
 * small: no workspace id, no user id, nothing the browser doesn't need.
 */
export type ShellViewer =
  | { kind: "user"; role: "admin" | "member"; email: string; name: string | null; picture: string | null }
  | { kind: "demo"; reason: "setup" | "visitor" };

/** Which optional pages this viewer may open (decided on the server with can()). */
export interface ShellAccess {
  /** Setup: admins, or everyone while the app isn't configured. */
  setup: boolean;
  /** The early-access list: admins. */
  signups: boolean;
  /** Workspace & privacy: signed-in users. */
  settings: boolean;
}

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Extra path prefixes that should highlight this item. */
  match?: string[];
  /** Shown only when the viewer has this access. */
  requires?: keyof ShellAccess;
}

export interface NavSection {
  title: string | null;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    title: null,
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/analytics/instagram", label: "Analytics", icon: ChartLine, match: ["/analytics"] },
      { href: "/reports", label: "Reports", icon: FileChartColumn },
    ],
  },
  {
    title: "Publish",
    items: [
      { href: "/compose", label: "Compose", icon: SquarePen },
      { href: "/calendar", label: "Calendar", icon: CalendarDays },
      { href: "/posts", label: "Posts", icon: ListChecks },
    ],
  },
  {
    title: "Engage",
    items: [{ href: "/inbox", label: "Inbox", icon: Inbox }],
  },
  {
    title: "Workspace",
    items: [
      { href: "/accounts", label: "Accounts", icon: Plug },
      { href: "/settings", label: "Settings", icon: ShieldCheck, requires: "settings" },
    ],
  },
  {
    title: "Admin",
    items: [
      { href: "/signups", label: "Sign-ups", icon: UserPlus, requires: "signups" },
      { href: "/setup", label: "Setup", icon: Settings, requires: "setup" },
    ],
  },
];

/** The sections this viewer sees: items they can't open are left out, and so are sections left empty. */
export function navFor(access: ShellAccess, sections: NavSection[] = NAV_SECTIONS): NavSection[] {
  return sections
    .map((s) => ({ ...s, items: s.items.filter((item) => !item.requires || access[item.requires]) }))
    .filter((s) => s.items.length > 0);
}

export function isActive(pathname: string, item: NavItem): boolean {
  const prefixes = [item.href, ...(item.match ?? [])];
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
