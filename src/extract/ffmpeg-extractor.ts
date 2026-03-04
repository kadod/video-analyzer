import { readFile, readdir } from "node:fs/promises"
import { join } from "node:path"
import { z } from "zod"
import { ExtractionError } from "../types/index.js"
import type { ExtractedFrames, VideoFile } from "../types/index.js"
import { commandExists, execCommand } from "../utils/exec.js"
import { logger } from "../utils/logger.js"
import { withTempDir } from "../utils/temp.js"

const FRAME_WIDTH = 1280 // リサイズ幅（トークン節約）
const SCENE_THRESHOLD = 0.3 // シーン変化の閾値

const ExtractFramesInputSchema = z.object({
  maxFrames: z.number().int().positive().optional(),
  startTime: z.number().nonnegative().optional(),
  endTime: z.number().positive().optional(),
})

/**
 * 動画の長さに応じたフレーム数を決定。
 * 画面収録やプレゼンの場合、内容を逃さないために多めに取る。
 */
function computeMaxFrames(duration: number, maxFrames?: number): number {
  if (maxFrames) return maxFrames
  if (duration <= 30) return 10
  if (duration <= 60) return 20
  if (duration <= 180) return 40
  if (duration <= 600) return 80
  if (duration <= 1800) return 120
  return 150
}

/**
 * シーン変化検出で重要なフレームのタイムスタンプを取得。
 * ffmpegのsceneフィルターで画面が大きく変わった瞬間を検出する。
 */
async function detectSceneChanges(
  videoPath: string,
  threshold: number,
): Promise<number[]> {
  try {
    const { stdout } = await execCommand(
      `ffmpeg -i "${videoPath}" -vf "select='gt(scene,${threshold})',showinfo" -vsync vfr -f null - 2>&1 | grep "pts_time" | sed 's/.*pts_time:\\([0-9.]*\\).*/\\1/'`,
      { timeout: 180_000 },
    )
    const timestamps = stdout
      .split("\n")
      .filter((line) => line.trim().length > 0)
      .map((line) => parseFloat(line.trim()))
      .filter((t) => !isNaN(t))

    logger.debug(`Scene changes detected: ${timestamps.length} points`)
    return timestamps
  } catch (error: unknown) {
    logger.warn(`Scene detection failed, falling back to uniform: ${error instanceof Error ? error.message : String(error)}`)
    return []
  }
}

/**
 * シーン変化点 + 均一サンプリングを統合して最適なタイムスタンプ配列を生成。
 *
 * 戦略:
 * 1. シーン変化点を全て取る（画面が変わった瞬間 = 最重要）
 * 2. シーン変化点の間にギャップが大きい箇所を均一補間で埋める
 * 3. 全体を maxFrames に収まるようダウンサンプル
 */
function mergeTimestamps(
  sceneTimestamps: number[],
  duration: number,
  maxFrames: number,
): number[] {
  const timestamps = new Set<number>()

  // 先頭と末尾は必ず含める
  timestamps.add(0)
  if (duration > 1) {
    timestamps.add(Math.max(0, duration - 1))
  }

  // シーン変化点を追加
  for (const t of sceneTimestamps) {
    if (t >= 0 && t < duration) {
      timestamps.add(Math.round(t * 10) / 10)
    }
  }

  // ギャップ補間: シーン変化点間で maxGap 秒以上空いたら均一に埋める
  const maxGap = Math.max(5, duration / maxFrames * 1.5)
  const sorted = [...timestamps].sort((a, b) => a - b)
  const fillers: number[] = []

  for (let i = 0; i < sorted.length - 1; i++) {
    const gap = (sorted[i + 1] ?? 0) - (sorted[i] ?? 0)
    if (gap > maxGap) {
      const fillCount = Math.floor(gap / maxGap)
      const fillInterval = gap / (fillCount + 1)
      for (let j = 1; j <= fillCount; j++) {
        fillers.push(Math.round(((sorted[i] ?? 0) + fillInterval * j) * 10) / 10)
      }
    }
  }
  for (const f of fillers) timestamps.add(f)

  // maxFrames にダウンサンプル
  let result = [...timestamps].sort((a, b) => a - b)
  if (result.length > maxFrames) {
    // 均等に間引く（先頭と末尾は保持）
    const step = (result.length - 1) / (maxFrames - 1)
    const downsampled: number[] = []
    for (let i = 0; i < maxFrames; i++) {
      const idx = Math.round(i * step)
      const val = result[idx]
      if (val !== undefined) downsampled.push(val)
    }
    result = downsampled
  }

  return result
}

/**
 * 指定タイムスタンプ群でフレームを抽出。
 * 各タイムスタンプに対して -ss でシークし1フレームだけ取得。
 * 大量タイムスタンプの場合はバッチ処理。
 */
async function extractAtTimestamps(
  videoPath: string,
  timestamps: number[],
  tempDir: string,
): Promise<void> {
  // バッチサイズ: 並列でffmpegを走らせすぎないように
  const BATCH_SIZE = 20
  for (let i = 0; i < timestamps.length; i += BATCH_SIZE) {
    const batch = timestamps.slice(i, i + BATCH_SIZE)
    const promises = batch.map((t, j) => {
      const idx = i + j + 1
      const outPath = join(tempDir, `frame-${String(idx).padStart(4, "0")}.jpg`)
      return execCommand(
        `ffmpeg -ss ${t} -i "${videoPath}" -vf "scale=${FRAME_WIDTH}:-2" -frames:v 1 -q:v 3 -update 1 "${outPath}" -y`,
        { timeout: 60_000 },
      ).catch(() => {
        // フレーム取得失敗は無視（動画末尾付近など）
      })
    })
    await Promise.all(promises)
  }
}

export async function extractFrames(
  video: VideoFile,
  options?: { maxFrames?: number; startTime?: number; endTime?: number },
): Promise<ExtractedFrames> {
  const parsed = ExtractFramesInputSchema.parse(options ?? {})

  if (!(await commandExists("ffmpeg"))) {
    throw new ExtractionError(
      "ffmpeg が見つかりません",
      "brew install ffmpeg を実行してください",
    )
  }

  // チャンク対応: startTime/endTime が指定されたらその区間だけ
  const segStart = parsed.startTime ?? 0
  const segEnd = parsed.endTime ?? video.metadata.duration
  const segDuration = segEnd - segStart
  const maxFrames = parsed.maxFrames ?? computeMaxFrames(segDuration)

  const isChunk = parsed.startTime !== undefined || parsed.endTime !== undefined
  if (isChunk) {
    logger.debug(`Chunk: ${segStart.toFixed(0)}-${segEnd.toFixed(0)}s, target ${maxFrames} frames`)
  } else {
    logger.info(`Target: ${maxFrames} frames for ${segDuration.toFixed(0)}s video`)
  }

  // チャンクモードではシーン検出をスキップ（パイプライン全体で1回だけ実行）
  let targetTimestamps: number[]
  if (!isChunk && segDuration > 10) {
    const sceneTimestamps = await detectSceneChanges(video.path, SCENE_THRESHOLD)
    targetTimestamps = sceneTimestamps.length > 0
      ? mergeTimestamps(sceneTimestamps, segDuration, maxFrames)
      : generateUniformTimestamps(segDuration, maxFrames, segStart)
  } else {
    targetTimestamps = generateUniformTimestamps(segDuration, maxFrames, segStart)
  }

  if (!isChunk) {
    logger.info(`Extracting ${targetTimestamps.length} frames`)
  }

  return withTempDir(async (tempDir) => {
    // Phase 3: フレーム抽出（リサイズ込み）
    await extractAtTimestamps(video.path, targetTimestamps, tempDir)

    // Phase 4: 読み込み + base64変換
    const files = await readdir(tempDir)
    const jpgFiles = files.filter((f) => f.endsWith(".jpg")).sort()

    const frames: { timestamp: number; base64: string }[] = []
    for (let i = 0; i < jpgFiles.length; i++) {
      const file = jpgFiles[i]
      if (!file) continue
      const framePath = join(tempDir, file)
      const data = await readFile(framePath)
      frames.push({
        timestamp: targetTimestamps[i] ?? (segStart + i * segDuration / jpgFiles.length),
        base64: data.toString("base64"),
      })
    }

    logger.info(`Extracted ${frames.length} frames (${FRAME_WIDTH}px, scene-aware)`)

    return {
      frames,
      totalFrames: frames.length,
    }
  }, "ffmpeg-frames-")
}

function generateUniformTimestamps(duration: number, count: number, offset = 0): number[] {
  const interval = duration > 0 ? duration / count : 1
  const timestamps: number[] = []
  for (let i = 0; i < count; i++) {
    timestamps.push(Math.round((offset + i * interval) * 10) / 10)
  }
  return timestamps
}
