import type { NextConfig } from "next";

// Fully static export: `npm run build` writes plain HTML/JS/CSS to ./out,
// which any static host (Azure Static Web Apps, GitHub Pages, Netlify,
// Cloudflare Pages, S3...) can serve. There is no server code at all.
//
// NEXT_PUBLIC_BASE_PATH lets you host under a sub-path, e.g. GitHub Pages
// project sites at https://<user>.github.io/<repo>/ (set it to "/<repo>").
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  basePath,
  assetPrefix: basePath || undefined,
};

export default nextConfig;
