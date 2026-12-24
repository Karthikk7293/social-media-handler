/**
 * Wraps each app section's page (and its loading skeleton). It remounts when
 * the section changes (/dashboard → /posts), not on filter or search-param
 * changes, so the quick fade-up in app/(app)/app.css plays once per page and
 * never on a filter click. Real content replacing the skeleton fades in too.
 */
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
