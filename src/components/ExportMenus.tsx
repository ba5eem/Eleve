"use client";

import { useState } from "react";
import type { Resume } from "@/lib/types";
import { FORMATS, PdfNeedsPrintError, downloadResume, exportBlob, fileName, printResume, printedMessage, type ExportFormat } from "@/lib/export";
import { toPlainText } from "@/lib/export/text";
import { shareUrl } from "@/lib/share";
import { Menu, MenuItem, toast } from "./ui";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

export function DownloadMenu({ resume, compact = false }: { resume: Resume; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const run = async (f: ExportFormat) => {
    setBusy(true);
    try {
      const { printed } = await downloadResume(resume, f);
      if (printed) toast(printed);
    } catch (err) {
      console.error(err);
      toast("Export failed. See the console for details.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex items-center">
      <button className={`btn btn-primary ${compact ? "" : "rounded-r-none"}`} disabled={busy} onClick={() => run("pdf")}>
        {busy ? "Exporting…" : compact ? "PDF" : "Download PDF"}
      </button>
      {!compact && (
        <Menu
          button={() => (
            <button className="btn btn-primary rounded-l-none border-l border-l-white/30 px-2" aria-label="More formats">
              ▾
            </button>
          )}
        >
          {(close) =>
            FORMATS.map((f) => (
              <MenuItem
                key={f.id}
                hint={f.hint}
                onClick={() => {
                  close();
                  run(f.id);
                }}
              >
                {f.label}
              </MenuItem>
            ))
          }
        </Menu>
      )}
    </div>
  );
}

export function ShareMenu({ resume }: { resume: Resume }) {
  const link = () => shareUrl(resume, BASE_PATH);
  const title = `${resume.basics.name} – Resume`;

  const copy = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(msg);
    } catch {
      toast("Copy failed. Your browser blocked clipboard access.");
    }
  };

  const nativeShare = async () => {
    try {
      const blob = await exportBlob(resume, "pdf");
      const file = new File([blob], fileName(resume, "pdf"), { type: "application/pdf" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title, files: [file] });
      } else if (navigator.share) {
        await navigator.share({ title, url: link() });
      } else {
        await copy(link(), "Link copied");
      }
    } catch (err) {
      if (err instanceof PdfNeedsPrintError) {
        toast(`${printedMessage(err)} Then share the saved file.`);
        void printResume(resume);
      } else if ((err as Error).name !== "AbortError") toast("Sharing is not available here.");
    }
  };

  const open = (url: string) => window.open(url, "_blank", "noopener,noreferrer");

  return (
    <Menu button={() => <button className="btn">Share</button>}>
      {(close) => (
        <>
          <MenuItem hint="Read-only page; the resume is stored in the link itself" onClick={() => { close(); copy(link(), "Share link copied"); }}>
            Copy share link
          </MenuItem>
          <MenuItem hint="Send the PDF via your phone or OS share sheet" onClick={() => { close(); nativeShare(); }}>
            Share PDF…
          </MenuItem>
          <MenuItem hint="For pasting into application forms" onClick={() => { close(); copy(toPlainText(resume), "Resume text copied"); }}>
            Copy as plain text
          </MenuItem>
          <div className="my-1 border-t border-line" />
          <MenuItem onClick={() => { close(); open(`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`Here is my resume:\n\n${link()}`)}`); }}>
            Email
          </MenuItem>
          <MenuItem onClick={() => { close(); open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link())}`); }}>
            LinkedIn
          </MenuItem>
          <MenuItem onClick={() => { close(); open(`https://wa.me/?text=${encodeURIComponent(`${title}: ${link()}`)}`); }}>
            WhatsApp
          </MenuItem>
          <MenuItem onClick={() => { close(); open(`https://t.me/share/url?url=${encodeURIComponent(link())}&text=${encodeURIComponent(title)}`); }}>
            Telegram
          </MenuItem>
          <MenuItem onClick={() => { close(); open(`https://x.com/intent/post?text=${encodeURIComponent(title)}&url=${encodeURIComponent(link())}`); }}>
            X
          </MenuItem>
        </>
      )}
    </Menu>
  );
}
