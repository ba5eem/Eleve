import { Alert, Platform, Share } from "react-native";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import * as Clipboard from "expo-clipboard";
import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import type { Resume } from "@shared/types.ts";
import { fileBaseName } from "@shared/resume.ts";
import { toHtml } from "@shared/export/html.ts";
import { toMarkdown, toPlainText } from "@shared/export/text.ts";
import { toDocxBase64 } from "@shared/export/docx";
import { encodeResume } from "@shared/share";
import { normalizeLibrary } from "@shared/engine/career.ts";
import { migrateLegacy } from "@shared/engine/migrate.ts";
import { mergeLibraries } from "@shared/engine/career.ts";
import type { Application } from "@shared/engine/application.ts";
import { useApplications, useCareer } from "../state/stores";

/** Public URL of the web app, used for read-only share links. Optional. */
const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL ?? "").replace(/\/$/, "");
export const hasShareLinks = !!WEB_URL;

function freshCacheFile(name: string): File {
  const f = new File(Paths.cache, name);
  if (f.exists) f.delete();
  f.create();
  return f;
}

async function shareFile(uri: string, mimeType: string, UTI: string, title: string) {
  if (!(await Sharing.isAvailableAsync())) {
    Alert.alert("Sharing isn't available on this device");
    return;
  }
  await Sharing.shareAsync(uri, { mimeType, UTI, dialogTitle: title });
}

export async function sharePdf(r: Resume) {
  if (Platform.OS === "web") {
    await Print.printAsync({ html: toHtml(r) });
    return;
  }
  const { uri } = await Print.printToFileAsync({ html: toHtml(r) });
  // Give the file a readable name before handing it to the share sheet.
  const named = freshCacheFile(`${fileBaseName(r)}.pdf`);
  named.delete();
  new File(uri).move(named);
  await shareFile(named.uri, "application/pdf", "com.adobe.pdf", "Share resume PDF");
}

export async function shareDocx(r: Resume) {
  const b64 = await toDocxBase64(r);
  const f = freshCacheFile(`${fileBaseName(r)}.docx`);
  f.write(b64, { encoding: "base64" });
  await shareFile(f.uri, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "org.openxmlformats.wordprocessingml.document", "Share Word resume");
}

export async function shareMarkdown(r: Resume) {
  const f = freshCacheFile(`${fileBaseName(r)}.md`);
  f.write(toMarkdown(r));
  await shareFile(f.uri, "text/markdown", "net.daringfireball.markdown", "Share Markdown resume");
}

export async function copyPlainText(r: Resume) {
  await Clipboard.setStringAsync(toPlainText(r));
}

export function shareLink(r: Resume): string | null {
  return WEB_URL ? `${WEB_URL}/view/#r=${encodeResume(r)}` : null;
}

export async function shareResumeLink(r: Resume) {
  const url = shareLink(r);
  if (!url) return;
  await Share.share({ message: `${r.basics.name} – Resume\n${url}`, url });
}

// ---------------------------------------------------------------------------
// Backups (same JSON format as the web app, so files move between them)
// ---------------------------------------------------------------------------

export async function shareBackup() {
  const payload = {
    app: "eleve",
    version: 2,
    exportedAt: new Date().toISOString(),
    library: useCareer.getState().library,
    applications: useApplications.getState().apps,
  };
  const f = freshCacheFile(`eleve-backup-${new Date().toISOString().slice(0, 10)}.json`);
  f.write(JSON.stringify(payload, null, 2));
  await shareFile(f.uri, "application/json", "public.json", "Save backup");
}

/**
 * Restore a backup made on the web or the phone. Version 2 backups carry the
 * career library and applications; older backups (resumes + snippets) are
 * migrated the same way as on first launch.
 */
export async function importBackup(): Promise<string> {
  const res = await DocumentPicker.getDocumentAsync({ type: ["application/json", "public.json", "*/*"], copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.length) return "";
  const data = JSON.parse(await new File(res.assets[0].uri).text());
  if (data?.library && !Array.isArray(data.library)) {
    useCareer.getState().setLibrary((lib) => mergeLibraries(lib, normalizeLibrary(data.library)).library);
    const n = useApplications.getState().importMany((data.applications ?? []) as Application[]);
    return `Restored your career library${n ? ` and ${n} application${n === 1 ? "" : "s"}` : ""}.`;
  }
  const resumes = Array.isArray(data) ? data : Array.isArray(data.resumes) ? data.resumes : data.basics ? [data] : [];
  const result = migrateLegacy({ resumes, snippets: Array.isArray(data.library) ? data.library : [] });
  useCareer.getState().setLibrary((lib) => mergeLibraries(lib, result.library).library);
  const n = useApplications.getState().importMany(result.applications);
  return `Imported ${result.summary.resumes} resume${result.summary.resumes === 1 ? "" : "s"} into your career library${n ? ` and ${n} application${n === 1 ? "" : "s"}` : ""}.`;
}
