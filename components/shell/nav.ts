import {
  CalendarDays,
  ChartLine,
  CreditCard,
  FileChartColumn,
  Inbox,
  LayoutDashboard,
  ListChecks,
  Plug,
  ShieldCheck,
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
  /** The app isn't configured yet: only Setup is open. */
  | { kind: "setup" };

/** Which optional pages this viewer may open (decided on the server with can()). */
export interface ShellAccess {
  /** The workspace pages (dashboard, publishing, inbox, accounts, billing, settings): signed-in users. */
  workspace: boolean;
  /** Setup: admins, or everyone while the app isn't configured. */
  setup: boolean;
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
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, requires: "workspace" },
      { href: "/analytics/instagram", label: "Analytics", icon: ChartLine, match: ["/analytics"], requires: "workspace" },
      { href: "/reports", label: "Reports", icon: FileChartColumn, requires: "workspace" },
    ],
  },
  {
    title: "Publish",
    items: [
      { href: "/compose", label: "Compose", icon: SquarePen, requires: "workspace" },
      { href: "/calendar", label: "Calendar", icon: CalendarDays, requires: "workspace" },
      { href: "/posts", label: "Posts", icon: ListChecks, requires: "workspace" },
    ],
  },
  {
    title: "Engage",
    items: [{ href: "/inbox", label: "Inbox", icon: Inbox, requires: "workspace" }],
  },
  {
    title: "Workspace",
    items: [
      { href: "/accounts", label: "Accounts", icon: Plug, requires: "workspace" },
      { href: "/billing", label: "Billing", icon: CreditCard, requires: "workspace" },
      { href: "/settings", label: "Settings", icon: ShieldCheck, requires: "workspace" },
    ],
  },
  {
    title: "Admin",
    items: [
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
