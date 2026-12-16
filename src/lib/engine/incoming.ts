/**
 * A job posting that arrives from outside the app: shared from another app
 * (Web Share Target) or opened as a file. Pure functions; nothing is fetched.
 */

export interface Incoming {
  posting: string;
  url: string;
  /** What to tell the user about it. */
  note: string;
}

const URL_RE = /\bhttps?:\/\/[^\s<>"']+/i;

/**
 * Turn shared title, text and link into a posting and a reference link.
 * Apps share differently: some put the link in `text`, some send only a
 * title and a link. A link is kept for reference and never fetched.
 */
export function fromShare(params: { title?: string | null; text?: string | null; url?: string | null }): Incoming | null {
  const title = (params.title ?? "").trim();
  let text = (params.text ?? "").trim();
  let url = (params.url ?? "").trim();
  if (!title && !text && !url) return null;
  if (!url) {
    const m = text.match(URL_RE);
    if (m) url = m[0].replace(/[).,;]+$/, "");
  }
  // Drop the link from the text when it's only riding along.
  if (url) text = text.split(url).join(" ").replace(/[ \t]+/g, " ").trim();
  const lines = [title && !text.toLowerCase().includes(title.toLowerCase()) ? title : "", text].filter(Boolean);
  const posting = lines.join("\n\n");
  const words = posting.split(/\s+/).filter(Boolean).length;
  const note =
    words >= 15
      ? "Shared from another app. Check it's the whole posting, then generate."
      : url
        ? "Only a link came through. Elevé doesn't open web pages: open the posting, copy its text and paste it here. The link is kept for reference."
        : "Shared from another app, but it's short. Paste the full posting if you have it.";
  return { posting, url, note };
}

/** A posting read from a file the user opened with Elevé. */
export function fromFile(name: string, text: string): Incoming {
  const posting = text.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return { posting, url: "", note: posting ? `Read from ${name}. Check it's the job posting, then generate.` : `${name} had no text Elevé could read.` };
}

export interface LinkedPosting {
  title: string;
  company: string;
  posting: string;
  url: string;
}

/**
 * A posting handed over in the address fragment, e.g. by Borderless's "Open in Elevé":
 * `/scan#title=…&company=…&url=…&jd=…`. The fragment never reaches a server.
 * Only an http(s) link is kept; nothing is fetched.
 */
export function fromLink(hash: string): LinkedPosting | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const get = (k: string, max: number) => (params.get(k) ?? "").trim().slice(0, max);
  const title = get("title", 200);
  const company = get("company", 200);
  const posting = get("jd", 50000).replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n");
  const raw = get("url", 2000);
  const url = /^https?:\/\//i.test(raw) ? raw : "";
  if (!title && !posting) return null;
  return { title, company, posting, url };
}
