import { z } from "zod"
import type { AnalysisOptions, AnalysisResult, ExtractedFrames, Transcript, VideoFile } from "../types/index.js"
import { AnalysisOptionsSchema } from "../types/index.js"
import { download } from "../download/index.js"
import { extractFrames } from "../extract/ffmpeg-extractor.js"
import { transcribe } from "../extract/whisper-transcriber.js"
import { registry } from "../plugins/plugin-registry.js"
import { logger } from "../utils/logger.js"
import { cleanupTempDir } from "../utils/temp.js"

const AnalyzeInputSchema = z.object({
  source: z.string().min(1),
  prompt: z.string().min(1),
  options: AnalysisOptionsSchema.optional(),
})

const DEFAULT_PROMPT = "この動画の内容を詳しく説明してください"
const CHUNK_DURATION = 120 // 2分チャンク
const MIN_DURATION_FOR_CHUNKING = 180 // 3分以上で並列チャンク有効

interface ChunkResult {
  chunkIndex: number
  startTime: number
  endTime: number
  text: string
  tokenUsage: { inputTokens?: number; outputTokens?: number; totalTokens?: number }
}

/**
 * 動画を時間チャンクに分割する計画を作成。
 */
function planChunks(duration: number, chunkDuration: number): { start: number; end: number }[] {
  const chunks: { start: number; end: number }[] = []
  for (let start = 0; start < duration; start += chunkDuration) {
    chunks.push({
      start,
      end: Math.min(start + chunkDuration, duration),
    })
  }
  return chunks
}

/**
 * チャンクの結果を1つのAnalysisResultに統合。
 */
function mergeChunkResults(
  chunks: ChunkResult[],
  video: VideoFile,
  model: string,
  transcript?: Transcript,
): AnalysisResult {
  const sorted = chunks.sort((a, b) => a.chunkIndex - b.chunkIndex)
  const allText = sorted.map((c) => c.text).join("\n\n")
  const lines = allText.split("\n")
  const summary = lines.slice(0, 5).join("\n")

  const totalInput = sorted.reduce((sum, c) => sum + (c.tokenUsage.inputTokens ?? 0), 0)
  const totalOutput = sorted.reduce((sum, c) => sum + (c.tokenUsage.outputTokens ?? 0), 0)

  return {
    summary,
    details: allText,
    transcript: transcript?.fullText,
    metadata: video.metadata,
    model,
    tokenUsage: {
      inputTokens: totalInput,
      outputTokens: totalOutput,
      totalTokens: totalInput + totalOutput,
    },
  }
}

function formatTimestamp(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${String(s).padStart(2, "0")}`
}

export async function analyze(
  source: string,
  prompt?: string,
  options?: Partial<AnalysisOptions>,
): Promise<AnalysisResult> {
  const input = AnalyzeInputSchema.parse({
    source,
    prompt: prompt ?? DEFAULT_PROMPT,
    options: options ?? {},
  })

  const parsedOptions = AnalysisOptionsSchema.parse(input.options ?? {})
  const startTime = Date.now()
  let tempVideoDir: string | undefined

  try {
    // 1. Download
    logger.info(`Processing: ${input.source}`)
    const video = await download(input.source)

    if (video.path.includes("ytdlp-")) {
      const parts = video.path.split("/")
      const tempIdx = parts.findIndex((p) => p.startsWith("ytdlp-"))
      if (tempIdx >= 0) {
        tempVideoDir = parts.slice(0, tempIdx + 1).join("/")
      }
    }

    // 2. Select plugin
    const plugin = registry.resolve(parsedOptions.model, parsedOptions.baseUrl)
    logger.info(`Using model: ${plugin.name}`)

    // 3. Gemini: native video (no chunking needed)
    if (plugin.capabilities.includes("native_video")) {
      logger.info("Native video analysis (skipping extraction)")
      const result = await plugin.analyze({
        video,
        prompt: input.prompt,
        options: parsedOptions,
      })
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1)
      logger.info(`Analysis complete in ${elapsed}s`)
      return result
    }

    // 4. Whisper transcription (start early, runs alongside frame extraction)
    const transcriptPromise = parsedOptions.noAudio
      ? Promise.resolve(undefined)
      : transcribe(video.path, { whisperModel: parsedOptions.whisperModel })

    const duration = video.metadata.duration

    // 5. Short video: single pass
    if (duration < MIN_DURATION_FOR_CHUNKING) {
      const [frames, transcript] = await Promise.all([
        extractFrames(video, { maxFrames: parsedOptions.maxFrames }),
        transcriptPromise,
      ])

      const result = await plugin.analyze({
        video,
        frames,
        transcript: transcript ?? undefined,
        prompt: input.prompt,
        options: parsedOptions,
      })

      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1)
      logger.info(`Analysis complete in ${elapsed}s`)
      return result
    }

    // 6. Long video: CHUNKED PARALLEL ANALYSIS
    const chunks = planChunks(duration, CHUNK_DURATION)
    const framesPerChunk = Math.max(20, Math.floor((parsedOptions.maxFrames ?? 200) / chunks.length))

    logger.info(`Parallel analysis: ${chunks.length} chunks × ${framesPerChunk} frames (${chunks.length * framesPerChunk} total)`)

    // Phase A: Extract frames for ALL chunks in parallel
    const frameExtractionStart = Date.now()
    const chunkFrames = await Promise.all(
      chunks.map((chunk) =>
        extractFrames(video, {
          maxFrames: framesPerChunk,
          startTime: chunk.start,
          endTime: chunk.end,
        }),
      ),
    )
    const extractElapsed = ((Date.now() - frameExtractionStart) / 1000).toFixed(1)
    logger.info(`All frames extracted in ${extractElapsed}s`)

    // Get transcript result
    const transcript = (await transcriptPromise) ?? undefined

    // Phase B: Send chunks to API
    // Ollama processes sequentially (local inference), so run chunks one by one
    // Cloud APIs can handle parallel requests
    const isLocal = plugin.name === "ollama"
    const apiStart = Date.now()

    const analyzeChunk = async (chunk: { start: number; end: number }, i: number): Promise<ChunkResult> => {
      const frames = chunkFrames[i]
      if (!frames) {
        return {
          chunkIndex: i,
          startTime: chunk.start,
          endTime: chunk.end,
          text: "",
          tokenUsage: {},
        }
      }

      const chunkPrompt = [
        `これは動画の ${formatTimestamp(chunk.start)} 〜 ${formatTimestamp(chunk.end)} の区間（全${chunks.length}区間中の第${i + 1}区間）です。`,
        `この区間の内容を詳しく記述してください。画面に表示されている文字、操作、遷移を全て読み取ってください。`,
        ``,
        `ユーザーの指示: ${input.prompt}`,
      ].join("\n")

      const result = await plugin.analyze({
        video,
        frames,
        transcript,
        prompt: chunkPrompt,
        options: parsedOptions,
      })

      logger.info(`Chunk ${i + 1}/${chunks.length} done (${formatTimestamp(chunk.start)}-${formatTimestamp(chunk.end)})`)

      return {
        chunkIndex: i,
        startTime: chunk.start,
        endTime: chunk.end,
        text: `### ${formatTimestamp(chunk.start)} 〜 ${formatTimestamp(chunk.end)}\n\n${result.details}`,
        tokenUsage: result.tokenUsage,
      }
    }

    let chunkResults: ChunkResult[]
    if (isLocal) {
      // Sequential for local inference (Ollama)
      logger.info(`Sequential analysis: ${chunks.length} chunks (local model)`)
      chunkResults = []
      for (let i = 0; i < chunks.length; i++) {
        chunkResults.push(await analyzeChunk(chunks[i], i))
      }
    } else {
      // Parallel for cloud APIs
      chunkResults = await Promise.all(chunks.map((chunk, i) => analyzeChunk(chunk, i)))
    }

    const apiElapsed = ((Date.now() - apiStart) / 1000).toFixed(1)
    logger.info(`All API calls done in ${apiElapsed}s (${isLocal ? "sequential" : "parallel"})`)

    const merged = mergeChunkResults(chunkResults, video, plugin.name, transcript)
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1)
    logger.info(`Analysis complete in ${elapsed}s (${chunks.length} chunks parallel)`)

    return merged
  } finally {
    if (tempVideoDir) {
      await cleanupTempDir(tempVideoDir)
    }
  }
}
