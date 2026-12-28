import type { Metadata } from "next";

export const SITE_URL = "https://cartonlab-web.vercel.app";
export const SITE_NAME = "PackStudio";
export const SITE_DESCRIPTION =
  "Design carton keylines and box dielines online. Customize dimensions and export production-ready PDF, SVG, or DXF files. Premium supports batches of up to 500.";
export const NO_INDEX_ROBOTS: Metadata["robots"] = {
  index: false,
  follow: false,
  googleBot: {
    index: false,
    follow: false,
  },
};
