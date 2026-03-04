import { describe, expect, it } from "vitest"
import { extractFrames } from "./ffmpeg-extractor.js"
import type { VideoFile } from "../types/index.js"

describe("extractFrames", () => {
  const testVideo: VideoFile = {
    path: "/tmp/test-video.mp4",
    metadata: {
      title: "test-video",
      duration: 3,
      platform: "local",
      resolution: "320x240",
    },
  }

  it("extracts frames from a video file", async () => {
    const result = await extractFrames(testVideo, { maxFrames: 3 })

    expect(result.frames.length).toBeGreaterThan(0)
    expect(result.frames.length).toBeLessThanOrEqual(3)
    expect(result.totalFrames).toBe(result.frames.length)

    // Each frame should have timestamp and base64 data
    for (const frame of result.frames) {
      expect(frame.timestamp).toBeGreaterThanOrEqual(0)
      expect(frame.base64.length).toBeGreaterThan(0)
    }
  })

  it("respects maxFrames option", async () => {
    const result = await extractFrames(testVideo, { maxFrames: 1 })
    expect(result.frames.length).toBe(1)
  })
})
