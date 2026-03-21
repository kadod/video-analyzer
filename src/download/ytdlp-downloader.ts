import { join } from "node:path"
import { execSync } from "node:child_process"
import { existsSync } from "node:fs"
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

  // Check yt-dlp is available
  try {
    execSync("yt-dlp --version", { stdio: "pipe" })
  } catch {
    throw new DownloadError(
      "yt-dlp が見つかりません",
      "brew install yt-dlp を実行してください",
    )
  }

  const tempDir = await createTempDir("ytdlp-")
  const outputPath = join(tempDir, "video.mp4")

  try {
    // Get video info
    const infoJson = execSync(
      `yt-dlp --dump-json --no-download "${url}"`,
      { maxBuffer: 10 * 1024 * 1024, stdio: ["pipe", "pipe", "pipe"] },
    ).toString()
    const info = JSON.parse(infoJson) as Record<string, unknown>

    const metadata: VideoMetadata = {
      title: typeof info["title"] === "string" ? info["title"] : "Unknown",
      duration: typeof info["duration"] === "number" ? info["duration"] : 0,
      platform: detectPlatform(url),
      resolution: typeof info["resolution"] === "string" ? info["resolution"] : undefined,
      url,
    }

    // Download video
    execSync(
      `yt-dlp -f "best[height<=720][ext=mp4]/best[height<=720]/best" -o "${outputPath}" "${url}"`,
      { maxBuffer: 10 * 1024 * 1024, stdio: ["pipe", "pipe", "pipe"], timeout: 300000 },
    )

    if (!existsSync(outputPath)) {
      // yt-dlp might add extension, try to find the file
      const { readdirSync } = await import("node:fs")
      const files = readdirSync(tempDir).filter(f => f.startsWith("video"))
      if (files.length > 0) {
        const actualPath = join(tempDir, files[0])
        return { path: actualPath, metadata }
      }
      throw new Error("ダウンロードファイルが見つかりません")
    }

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
