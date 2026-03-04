import { access, constants } from "node:fs/promises"
import { basename, extname } from "node:path"
import { z } from "zod"
import { DownloadError } from "../types/index.js"
import type { VideoFile } from "../types/index.js"
import { execCommand } from "../utils/exec.js"
import { logger } from "../utils/logger.js"

const SUPPORTED_FORMATS = new Set([".mp4", ".webm", ".mkv", ".avi", ".mov"])

const LocalFileInputSchema = z.string().min(1)

export async function loadLocalFile(filePath: string): Promise<VideoFile> {
  LocalFileInputSchema.parse(filePath)

  // Check file exists
  try {
    await access(filePath, constants.R_OK)
  } catch {
    throw new DownloadError(
      `ファイルが見つかりません: ${filePath}`,
      "ファイルパスが正しいか確認してください",
    )
  }

  // Check format
  const ext = extname(filePath).toLowerCase()
  if (!SUPPORTED_FORMATS.has(ext)) {
    throw new DownloadError(
      `非対応のフォーマット: ${ext}`,
      `対応フォーマット: ${[...SUPPORTED_FORMATS].join(", ")}`,
    )
  }

  // Get metadata via ffprobe
  let duration = 0
  let resolution: string | undefined
  try {
    const { stdout } = await execCommand(
      `ffprobe -v quiet -print_format json -show_format -show_streams "${filePath}"`,
    )
    const probe = JSON.parse(stdout) as {
      format?: { duration?: string }
      streams?: { width?: number; height?: number; codec_type?: string }[]
    }

    if (probe.format?.duration) {
      duration = parseFloat(probe.format.duration)
    }

    const videoStream = probe.streams?.find((s) => s.codec_type === "video")
    if (videoStream?.width && videoStream?.height) {
      resolution = `${videoStream.width}x${videoStream.height}`
    }
  } catch (error: unknown) {
    logger.warn(`ffprobe でメタデータ取得に失敗: ${error instanceof Error ? error.message : String(error)}`)
  }

  return {
    path: filePath,
    metadata: {
      title: basename(filePath, ext),
      duration,
      platform: "local",
      resolution,
    },
  }
}
