import { join } from "node:path"
import { z } from "zod"
import { DownloadError } from "../types/index.js"
import type { VideoFile, VideoMetadata } from "../types/index.js"
import { logger } from "../utils/logger.js"
import { createTempDir } from "../utils/temp.js"
import { detectPlatform } from "./url-detector.js"

const DownloadInputSchema = z.object({
  url: z.string().url(),
})

export async function downloadWithYtdlp(url: string): Promise<VideoFile> {
  DownloadInputSchema.parse({ url })

  logger.info(`Downloading video: ${url}`)

  let YtDlp: unknown
  try {
    const mod = await import("ytdlp-nodejs")
    YtDlp = mod.default ?? mod
  } catch {
    throw new DownloadError(
      "ytdlp-nodejs のインポートに失敗しました",
      "npm install ytdlp-nodejs を実行してください",
    )
  }

  const ytdlp = new (YtDlp as { new (): Record<string, unknown> })()
  const getVideoInfo = ytdlp["getVideoInfo"] as (url: string) => Promise<unknown>
  const downloadFn = ytdlp["download"] as (url: string, opts: Record<string, unknown>) => Promise<unknown>
  const tempDir = await createTempDir("ytdlp-")
  const outputPath = join(tempDir, "video.mp4")

  try {
    // Get video info first
    const info = (await getVideoInfo(url)) as Record<string, unknown>

    const metadata: VideoMetadata = {
      title: typeof info["title"] === "string" ? info["title"] : "Unknown",
      duration: typeof info["duration"] === "number" ? info["duration"] : 0,
      platform: detectPlatform(url),
      resolution: typeof info["resolution"] === "string" ? info["resolution"] : undefined,
      url,
    }

    // Download video
    await downloadFn(url, {
      output: outputPath,
      format: "best[ext=mp4]/best",
    })

    logger.info(`Download complete: ${metadata.title}`)

    return { path: outputPath, metadata }
  } catch (error: unknown) {
    if (error instanceof DownloadError) throw error
    const message = error instanceof Error ? error.message : String(error)
    throw new DownloadError(
      `動画のダウンロードに失敗しました: ${message}`,
      "yt-dlp が正しくインストールされているか確認してください → brew install yt-dlp",
    )
  }
}
