"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./reveal.module.css";

/**
 * Elements marked data-reveal inside this wrapper rise in as they scroll into view (styles in
 * reveal.module.css). Anything already on screen, or above it, when the page loads stays as it
 * is, so nothing flickers; without JavaScript, or with reduced motion, everything simply shows.
 * Only this wrapper's own descendants are touched, never the rest of the page.
 */
export function RevealOnScroll({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scope = ref.current;
    if (
      !scope ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }
    const items = Array.from(scope.querySelectorAll<HTMLElement>("[data-reveal]"));
    const below = items.filter((item) => item.getBoundingClientRect().top > window.innerHeight * 0.92);
    items.filter((item) => !below.includes(item)).forEach((item) => item.setAttribute("data-revealed", ""));

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.setAttribute("data-revealed", "");
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );
    below.forEach((item) => observer.observe(item));
    scope.setAttribute("data-reveal-ready", "");
    return () => {
      observer.disconnect();
      scope.removeAttribute("data-reveal-ready");
    };
  }, []);

  return (
    <div ref={ref} className={styles.scope}>
      {children}
    </div>
  );
}
