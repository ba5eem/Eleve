import { generate, type GenerateOptions } from "./engine/generate";
import type { CareerLibrary } from "./engine/career";

/**
 * Runs the one-shot generator off the main thread, so typing and scrolling
 * stay smooth while a posting is read. Messages carry plain JSON both ways.
 */
export interface GenerateRequest {
  id: number;
  posting: string;
  library: CareerLibrary;
  options?: GenerateOptions;
}

self.onmessage = (e: MessageEvent<GenerateRequest>) => {
  const { id, posting, library, options } = e.data;
  const started = performance.now();
  try {
    const result = generate(posting, library, options);
    (self as unknown as Worker).postMessage({ id, result, ms: performance.now() - started });
  } catch (error) {
    (self as unknown as Worker).postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
