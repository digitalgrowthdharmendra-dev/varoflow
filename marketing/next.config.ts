import path from "node:path";
import type { NextConfig } from "next";

// Fully static site: `next build` writes plain HTML/CSS/JS to ./out,
// which Cloudflare Pages serves from its CDN. Security headers live in
// public/_headers (Cloudflare Pages format), since `headers()` does not
// apply to static exports.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  poweredByHeader: false,
  // This app lives inside the main repo; keep Turbopack from treating the
  // repo root (and its middleware) as part of this build.
  turbopack: { root: path.resolve(__dirname) },
};

export default nextConfig;
