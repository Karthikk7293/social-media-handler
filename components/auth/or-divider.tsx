/** "or" between the Google button and the email form. */
export function OrDivider() {
  return (
    <div className="my-6 flex items-center gap-3 text-xs text-ink-3" role="separator" aria-label="or">
      <span className="h-px flex-1 bg-line" aria-hidden />
      <span aria-hidden>or</span>
      <span className="h-px flex-1 bg-line" aria-hidden />
    </div>
  );
}
