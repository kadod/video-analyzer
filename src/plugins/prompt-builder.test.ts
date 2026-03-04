import { describe, expect, it } from "vitest"
import { buildFrameAnalysisMessages, buildClaudeMessages } from "./prompt-builder.js"
import type { ExtractedFrames, VideoFile } from "../types/index.js"

const mockVideo: VideoFile = {
  path: "/tmp/test.mp4",
  metadata: {
    title: "Test Video",
    duration: 120,
    platform: "local",
    resolution: "1280x720",
  },
}

const mockFrames: ExtractedFrames = {
  frames: [
    { timestamp: 0, base64: "AAAA" },
    { timestamp: 30, base64: "BBBB" },
    { timestamp: 60, base64: "CCCC" },
  ],
  totalFrames: 3,
}

describe("buildFrameAnalysisMessages", () => {
  it("includes video metadata in first text block", () => {
    const messages = buildFrameAnalysisMessages(mockVideo, mockFrames, undefined, "test prompt")
    const firstText = messages[0]
    expect(firstText?.type).toBe("text")
    expect(firstText?.text).toContain("Test Video")
    expect(firstText?.text).toContain("2:00")
    expect(firstText?.text).toContain("1280x720")
    expect(firstText?.text).toContain("test prompt")
  })

  it("interleaves timestamps and images", () => {
    const messages = buildFrameAnalysisMessages(mockVideo, mockFrames, undefined, "test")
    // Pattern: text(metadata), [text(ts), image] × 3
    // Total: 1 + 3*2 = 7
    expect(messages.length).toBe(7)
    expect(messages[1]?.text).toContain("0:00")
    expect(messages[2]?.type).toBe("image_url")
    expect(messages[3]?.text).toContain("0:30")
    expect(messages[5]?.text).toContain("1:00")
  })

  it("includes transcript when provided", () => {
    const transcript = { segments: [], fullText: "Hello world", language: "en" }
    const messages = buildFrameAnalysisMessages(mockVideo, mockFrames, transcript, "test")
    const firstText = messages[0]
    expect(firstText?.text).toContain("Hello world")
    expect(firstText?.text).toContain("音声文字起こし")
  })
})

describe("buildClaudeMessages", () => {
  it("uses image type with base64 source", () => {
    const messages = buildClaudeMessages(mockVideo, mockFrames, undefined, "test")
    const imageBlock = messages[2]
    expect(imageBlock?.type).toBe("image")
    expect(imageBlock?.source?.type).toBe("base64")
    expect(imageBlock?.source?.media_type).toBe("image/jpeg")
  })
})
