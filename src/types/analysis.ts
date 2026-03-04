import { z } from "zod"
import { VideoFileSchema, VideoMetadataSchema } from "./video.js"

export const WhisperModel = z.enum(["tiny", "base", "small"])
export type WhisperModel = z.infer<typeof WhisperModel>

export const AnalysisOptionsSchema = z.object({
  model: z.string().optional(),
  format: z.enum(["json", "markdown"]).default("json"),
  maxFrames: z.number().int().positive().optional(),
  language: z.string().default("ja"),
  noAudio: z.boolean().default(false),
  whisperModel: WhisperModel.default("base"),
  baseUrl: z.string().url().optional(),
  apiKey: z.string().optional(),
  verbose: z.boolean().default(false),
})
export type AnalysisOptions = z.infer<typeof AnalysisOptionsSchema>

export const TokenUsageSchema = z.object({
  inputTokens: z.number().nonnegative().optional(),
  outputTokens: z.number().nonnegative().optional(),
  totalTokens: z.number().nonnegative().optional(),
})
export type TokenUsage = z.infer<typeof TokenUsageSchema>

export const AnalysisRequestSchema = z.object({
  video: VideoFileSchema,
  prompt: z.string().min(1),
  options: AnalysisOptionsSchema,
})
export type AnalysisRequest = z.infer<typeof AnalysisRequestSchema>

export const AnalysisResultSchema = z.object({
  summary: z.string(),
  details: z.string(),
  transcript: z.string().optional(),
  metadata: VideoMetadataSchema,
  model: z.string(),
  tokenUsage: TokenUsageSchema,
})
export type AnalysisResult = z.infer<typeof AnalysisResultSchema>
