import { SAMPLE_KEY, type SampleManifest } from "@cohivra/shared";

export function readSampleManifest(): SampleManifest | null {
  try {
    return JSON.parse(localStorage.getItem(SAMPLE_KEY) ?? "null");
  } catch {
    return null;
  }
}
