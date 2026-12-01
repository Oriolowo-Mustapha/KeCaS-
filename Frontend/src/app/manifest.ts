import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "KeCaS — FUNAAB Campus Transit",
    short_name: "KeCaS",
    description:
      "Find FUNAAB keke, cab & shuttle routes, check official fares, verify plates, and book seats.",
    start_url: "/",
    display: "standalone",
    background_color: "#efe6d2",
    theme_color: "#173b2d",
    icons: [
      {
        src: "/icons/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
