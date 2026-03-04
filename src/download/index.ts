import { z } from "zod"
import type { VideoFile, VideoSource } from "../types/index.js"
import { detectSource } from "./url-detector.js"
import { downloadWithYtdlp } from "./ytdlp-downloader.js"
import { loadLocalFile } from "./local-file.js"

const DownloadInputSchema = z.string().min(1)

export async function download(input: string): Promise<VideoFile> {
  DownloadInputSchema.parse(input)

  const source: VideoSource = detectSource(input)

  if (source.type === "url") {
    return downloadWithYtdlp(source.value)
  }

  return loadLocalFile(source.value)
}

export { detectSource, detectPlatform } from "./url-detector.js"
export { downloadWithYtdlp } from "./ytdlp-downloader.js"
export { loadLocalFile } from "./local-file.js"
