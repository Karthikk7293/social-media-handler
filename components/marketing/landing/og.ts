/**
 * The share image (app/opengraph-image.tsx), for pages that set their own
 * `openGraph`. A page-level `openGraph` replaces the layout's, and with it the
 * file-based image from the root segment, so such pages must list it again.
 * Twitter falls back to these images when `twitter.images` is not set.
 */
export const OG_IMAGE = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "Social Media Handler: plan, publish and measure Instagram, Facebook, YouTube and X in one place",
};
