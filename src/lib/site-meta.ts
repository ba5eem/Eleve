import type { Metadata } from "next";

/** Where the site lives, for canonical addresses and link previews. */
export const SITE = "https://eleve.cyclebyte.dev";

/** A public page's title and description, its one address, and what a chat or a social site shows for a link to it. */
export function pageMeta(path: string, title: string, description: string): Metadata {
  const image = { url: "/og.png", width: 1200, height: 630, alt: "Elevé: tailor your resume to the job" };
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: "Elevé", locale: "en_US", url: path, title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
