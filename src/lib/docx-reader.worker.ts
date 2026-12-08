import { extractRawText } from "mammoth";
import { checkDocxExpansion } from "./docx-budget";

self.onmessage = async (event: MessageEvent<ArrayBuffer>) => {
  try {
    checkDocxExpansion(new Uint8Array(event.data));
    const { value } = await extractRawText({ arrayBuffer: event.data });
    self.postMessage({ text: value });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "That Word document couldn't be read." });
  }
};
