import { ImageResponse } from "next/og";

/** The link preview image (Open Graph; X falls back to it too). Generated once at build time. */

export const alt = "Social Media Handler: plan, publish and measure Instagram, Facebook, YouTube and X in one place";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#191919";
const INK_2 = "#5f5f5f";
const LINE = "#e7e7e7";
const ACCENT = "#2370cd";
const CHART = "#257de0";

const FEATURES = ["Analytics", "Scheduling", "Unified inbox", "Reports"];
const PLATFORMS = ["Instagram", "Facebook", "YouTube", "X"];

/** A rising line, drawn the same way as the landing page preview. No numbers: it only suggests the product. */
const LINE_PATH = "M0 150 L55 141 L110 145 L165 124 L220 130 L275 106 L330 112 L385 88 L440 94 L495 68 L550 74 L605 48 L660 40";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#f6f6f5",
          padding: "64px 72px",
          color: INK,
          position: "relative",
        }}
      >
        <svg
          width="660"
          height="190"
          viewBox="0 0 660 190"
          style={{ position: "absolute", right: 0, bottom: 0 }}
        >
          <path d={`${LINE_PATH} L660 190 L0 190 Z`} fill="rgba(37, 125, 224, 0.1)" />
          <path d={LINE_PATH} fill="none" stroke={CHART} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>

        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <svg width="72" height="72" viewBox="0 0 32 32">
            <rect width="32" height="32" rx="8" fill={ACCENT} />
            <path d="M9 20.5c0-2.5 2-4.5 4.5-4.5h5c2.5 0 4.5-2 4.5-4.5" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
            <circle cx="9" cy="11" r="2.6" fill="#fff" />
            <circle cx="23" cy="21" r="2.6" fill="#fff" />
          </svg>
          <div style={{ fontSize: 36, letterSpacing: -0.5 }}>Social Media Handler</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 24, maxWidth: 900 }}>
          <div style={{ fontSize: 68, lineHeight: 1.08, letterSpacing: -2 }}>
            Plan, publish and measure your social media in one place.
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 30, color: INK_2 }}>
            {PLATFORMS.flatMap((p, i) => (i === 0 ? [<div key={p}>{p}</div>] : [<div key={`${p}-dot`}>·</div>, <div key={p}>{p}</div>]))}
          </div>
        </div>

        <div style={{ display: "flex", gap: 14 }}>
          {FEATURES.map((f) => (
            <div
              key={f}
              style={{
                display: "flex",
                fontSize: 24,
                padding: "10px 22px",
                borderRadius: 999,
                border: `2px solid ${LINE}`,
                background: "#ffffff",
              }}
            >
              {f}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size },
  );
}
