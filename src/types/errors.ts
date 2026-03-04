export class VideoAnalyzerError extends Error {
  public readonly remediation: string

  constructor(message: string, remediation: string) {
    super(message)
    this.name = "VideoAnalyzerError"
    this.remediation = remediation
  }
}

export class DownloadError extends VideoAnalyzerError {
  constructor(message: string, remediation = "yt-dlp が見つかりません → brew install yt-dlp") {
    super(message, remediation)
    this.name = "DownloadError"
  }
}

export class ExtractionError extends VideoAnalyzerError {
  constructor(message: string, remediation = "ffmpeg が見つかりません → brew install ffmpeg") {
    super(message, remediation)
    this.name = "ExtractionError"
  }
}

export class TranscriptionError extends VideoAnalyzerError {
  constructor(
    message: string,
    remediation = "whisper-cpp が見つかりません → brew install whisper-cpp（音声なしで続行します）",
  ) {
    super(message, remediation)
    this.name = "TranscriptionError"
  }
}

export class AnalysisError extends VideoAnalyzerError {
  constructor(message: string, remediation = "API key が設定されていません → export GEMINI_API_KEY=xxx") {
    super(message, remediation)
    this.name = "AnalysisError"
  }
}

export class PluginNotFoundError extends VideoAnalyzerError {
  constructor(
    message: string,
    remediation = "指定されたモデルが見つかりません → video-analyzer --list-models",
  ) {
    super(message, remediation)
    this.name = "PluginNotFoundError"
  }
}
