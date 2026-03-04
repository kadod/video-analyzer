import { z } from "zod"
import type { AnalysisOptions, AnalysisResult } from "./analysis.js"
import type { VideoFile } from "./video.js"

export const Capability = z.enum(["native_video", "frame_analysis"])
export type Capability = z.infer<typeof Capability>

export const ExtractedFrameSchema = z.object({
  timestamp: z.number().nonnegative(),
  base64: z.string().min(1),
})
export type ExtractedFrame = z.infer<typeof ExtractedFrameSchema>

export const ExtractedFramesSchema = z.object({
  frames: z.array(ExtractedFrameSchema),
  totalFrames: z.number().nonnegative(),
})
export type ExtractedFrames = z.infer<typeof ExtractedFramesSchema>

export const TranscriptSegmentSchema = z.object({
  start: z.number().nonnegative(),
  end: z.number().nonnegative(),
  text: z.string(),
})
export type TranscriptSegment = z.infer<typeof TranscriptSegmentSchema>

export const TranscriptSchema = z.object({
  segments: z.array(TranscriptSegmentSchema),
  fullText: z.string(),
  language: z.string(),
})
export type Transcript = z.infer<typeof TranscriptSchema>

export interface PluginRequest {
  video: VideoFile
  frames?: ExtractedFrames
  transcript?: Transcript
  prompt: string
  options: AnalysisOptions
}

export interface ModelPlugin {
  name: string
  capabilities: Capability[]
  needsTranscript: boolean
  isAvailable(): boolean
  analyze(request: PluginRequest): Promise<AnalysisResult>
}
