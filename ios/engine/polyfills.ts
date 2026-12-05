/**
 * What JavaScriptCore lacks that the engine and the Word exporter use.
 * Engine data is plain JSON, so a JSON round trip is an exact structuredClone.
 */
const g = globalThis as Record<string, unknown>;

if (typeof g.structuredClone !== "function") g.structuredClone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

if (typeof g.TextEncoder !== "function") {
  class Utf8Encoder {
    readonly encoding = "utf-8";
    encode(input = ""): Uint8Array {
      const out: number[] = [];
      for (const ch of input) {
        let c = ch.codePointAt(0)!;
        if (c < 0x80) out.push(c);
        else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
        else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
        else {
          out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
          c = 0;
        }
      }
      return new Uint8Array(out);
    }
  }
  g.TextEncoder = Utf8Encoder;
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
if (typeof g.btoa !== "function") {
  g.btoa = (bin: string): string => {
    let out = "";
    for (let i = 0; i < bin.length; i += 3) {
      const a = bin.charCodeAt(i), b = bin.charCodeAt(i + 1), c = bin.charCodeAt(i + 2);
      const n = (a << 16) | ((b || 0) << 8) | (c || 0);
      out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bin.length ? B64[(n >> 6) & 63] : "=") + (i + 2 < bin.length ? B64[n & 63] : "=");
    }
    return out;
  };
}
if (typeof g.atob !== "function") {
  g.atob = (s: string): string => {
    const clean = s.replace(/[^A-Za-z0-9+/]/g, "");
    let out = "";
    for (let i = 0; i < clean.length; i += 4) {
      const n = (B64.indexOf(clean[i]) << 18) | (B64.indexOf(clean[i + 1]) << 12) | ((B64.indexOf(clean[i + 2]) & 63) << 6) | (B64.indexOf(clean[i + 3]) & 63);
      out += String.fromCharCode((n >> 16) & 255);
      if (clean[i + 2]) out += String.fromCharCode((n >> 8) & 255);
      if (clean[i + 3]) out += String.fromCharCode(n & 255);
    }
    return out;
  };
}
