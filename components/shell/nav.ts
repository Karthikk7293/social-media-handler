import {
  CalendarDays,
  ChartLine,
  FileChartColumn,
  Inbox,
  LayoutDashboard,
  ListChecks,
  Plug,
  UserPlus,
  Settings,
  SquarePen,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Extra path prefixes that should highlight this item. */
  match?: string[];
}

export const NAV_SECTIONS: { title: string | null; items: NavItem[] }[] = [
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
      { href: "/signups", label: "Sign-ups", icon: UserPlus },
      { href: "/settings", label: "Setup", icon: Settings },
    ],
  },
];

export function isActive(pathname: string, item: NavItem): boolean {
  const prefixes = [item.href, ...(item.match ?? [])];
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
