import { ImageResponse } from "next/og";

/** Home-screen icon for iOS. Full-bleed square: iOS rounds the corners itself. */

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#2370cd" }}>
        <svg width="150" height="150" viewBox="0 0 32 32">
          <path d="M9 20.5c0-2.5 2-4.5 4.5-4.5h5c2.5 0 4.5-2 4.5-4.5" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="9" cy="11" r="2.6" fill="#fff" />
          <circle cx="23" cy="21" r="2.6" fill="#fff" />
        </svg>
      </div>
    ),
    { ...size },
  );
}
