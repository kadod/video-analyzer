import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { z } from "zod"
import type { Transcript, WhisperModel } from "../types/index.js"
import { commandExists, execCommand } from "../utils/exec.js"
import { logger } from "../utils/logger.js"
import { withTempDir } from "../utils/temp.js"

const WHISPER_MODEL_PATHS = [
  "/opt/homebrew/share/whisper-cpp/models",
  "/usr/local/share/whisper-cpp/models",
]

const TranscribeInputSchema = z.object({
  whisperModel: z.enum(["tiny", "base", "small"]).default("base"),
})

function findModelPath(model: WhisperModel): string | undefined {
  for (const dir of WHISPER_MODEL_PATHS) {
    const path = join(dir, `ggml-${model}.bin`)
    return path
  }
  return undefined
}

const WhisperSegmentSchema = z.object({
  timestamps: z.object({
    from: z.string(),
    to: z.string(),
  }),
  text: z.string(),
})

const WhisperOutputSchema = z.object({
  transcription: z.array(WhisperSegmentSchema),
})

function parseTimestamp(ts: string): number {
  // Format: "HH:MM:SS.mmm" or similar
  const parts = ts.replace(/[[\]]/g, "").split(":")
  if (parts.length === 3) {
    const hours = parseFloat(parts[0] ?? "0")
    const minutes = parseFloat(parts[1] ?? "0")
    const seconds = parseFloat(parts[2] ?? "0")
    return hours * 3600 + minutes * 60 + seconds
  }
  return 0
}

export async function transcribe(
  videoPath: string,
  options?: { whisperModel?: WhisperModel },
): Promise<Transcript | undefined> {
  const parsed = TranscribeInputSchema.parse(options ?? {})

  // Check whisper-cpp availability (graceful degradation)
  if (!(await commandExists("whisper-cpp"))) {
    logger.warn("whisper-cpp が見つかりません。音声文字起こしをスキップします → brew install whisper-cpp")
    return undefined
  }

  const modelPath = findModelPath(parsed.whisperModel)
  if (!modelPath) {
    logger.warn(`Whisper model ${parsed.whisperModel} が見つかりません。音声文字起こしをスキップします`)
    return undefined
  }

  logger.info(`Transcribing audio with whisper-cpp (model: ${parsed.whisperModel})`)

  return withTempDir(async (tempDir) => {
    const audioPath = join(tempDir, "audio.wav")
    const outputPath = join(tempDir, "audio")

    // Extract audio track from video → 16kHz WAV
    try {
      await execCommand(
        `ffmpeg -i "${videoPath}" -ar 16000 -ac 1 -c:a pcm_s16le "${audioPath}"`,
        { timeout: 120_000 },
      )
    } catch (error: unknown) {
      logger.warn(`音声トラック抽出に失敗: ${error instanceof Error ? error.message : String(error)}`)
      return undefined
    }

    // Run whisper-cpp
    try {
      await execCommand(
        `whisper-cpp -f "${audioPath}" -m "${modelPath}" -ojf -of "${outputPath}" -l auto`,
        { timeout: 600_000 }, // 10 min for long videos
      )
    } catch (error: unknown) {
      logger.warn(`whisper-cpp 実行に失敗: ${error instanceof Error ? error.message : String(error)}`)
      return undefined
    }

    // Parse JSON output
    try {
      const jsonContent = await readFile(`${outputPath}.json`, "utf-8")
      const whisperOutput = WhisperOutputSchema.parse(JSON.parse(jsonContent))

      const segments = whisperOutput.transcription.map((seg) => ({
        start: parseTimestamp(seg.timestamps.from),
        end: parseTimestamp(seg.timestamps.to),
        text: seg.text.trim(),
      }))

      const fullText = segments.map((s) => s.text).join(" ")

      logger.info(`Transcription complete: ${segments.length} segments`)

      return {
        segments,
        fullText,
        language: "auto",
      }
    } catch (error: unknown) {
      logger.warn(`whisper-cpp 出力のパースに失敗: ${error instanceof Error ? error.message : String(error)}`)
      return undefined
    }
  }, "whisper-")
}
