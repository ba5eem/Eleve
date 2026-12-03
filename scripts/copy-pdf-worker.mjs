// Copies the pdf.js worker into public/ so the static site can load it
// (used by the ATS scanner to read PDFs in the browser).
import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("public", { recursive: true });
copyFileSync("node_modules/pdfjs-dist/build/pdf.worker.min.mjs", "public/pdf.worker.min.mjs");
