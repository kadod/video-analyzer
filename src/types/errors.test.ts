import { describe, expect, it } from "vitest"
import {
  AnalysisError,
  DownloadError,
  ExtractionError,
  PluginNotFoundError,
  TranscriptionError,
  VideoAnalyzerError,
} from "./errors.js"

describe("errors", () => {
  it("VideoAnalyzerError has remediation", () => {
    const err = new VideoAnalyzerError("test", "fix it")
    expect(err.message).toBe("test")
    expect(err.remediation).toBe("fix it")
    expect(err.name).toBe("VideoAnalyzerError")
    expect(err).toBeInstanceOf(Error)
  })

  it("DownloadError extends VideoAnalyzerError", () => {
    const err = new DownloadError("fail")
    expect(err).toBeInstanceOf(VideoAnalyzerError)
    expect(err.name).toBe("DownloadError")
    expect(err.remediation).toContain("yt-dlp")
  })

  it("ExtractionError has default remediation", () => {
    const err = new ExtractionError("fail")
    expect(err.remediation).toContain("ffmpeg")
  })

  it("TranscriptionError has default remediation", () => {
    const err = new TranscriptionError("fail")
    expect(err.remediation).toContain("whisper-cpp")
  })

  it("AnalysisError has default remediation", () => {
    const err = new AnalysisError("fail")
    expect(err.remediation).toContain("API key")
  })

  it("PluginNotFoundError has default remediation", () => {
    const err = new PluginNotFoundError("fail")
    expect(err.remediation).toContain("--list-models")
  })
})
