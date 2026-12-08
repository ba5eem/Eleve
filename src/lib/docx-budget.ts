import { Unzip, UnzipInflate } from "fflate";

/** Bound the expansion before passing the ZIP to a full document parser. */
export function checkDocxExpansion(bytes: Uint8Array, maxBytes = 32 * 1024 * 1024): void {
  let expanded = 0;
  let entries = 0;
  const unzip = new Unzip((file) => {
    if (++entries > 512) throw new Error("That Word document contains too many parts.");
    if (file.originalSize != null && file.originalSize > maxBytes - expanded)
      throw new Error("That Word document expands to too much data. Save a smaller copy and try again.");
    file.ondata = (error, chunk) => {
      if (error) throw error;
      expanded += chunk.length;
      if (expanded > maxBytes) throw new Error("That Word document expands to too much data. Save a smaller copy and try again.");
    };
    file.start();
  });
  unzip.register(UnzipInflate);
  // Small compressed chunks also bound temporary inflate output before ondata can stop the scan.
  const stride = 4096;
  for (let i = 0; i < bytes.length; i += stride) unzip.push(bytes.subarray(i, i + stride), i + stride >= bytes.length);
}
