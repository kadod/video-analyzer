import type { AnalysisResult, Formatter } from "../types/index.js"

export class JsonFormatter implements Formatter {
  format(result: AnalysisResult): string {
    const output = {
      video: {
        title: result.metadata.title,
        duration: result.metadata.duration,
        platform: result.metadata.platform,
        url: result.metadata.url,
        resolution: result.metadata.resolution,
      },
      analysis: {
        summary: result.summary,
        details: result.details,
      },
      transcript: result.transcript
        ? { fullText: result.transcript }
        : undefined,
      model: {
        name: result.model,
        tokenUsage: result.tokenUsage,
      },
    }

    return JSON.stringify(output, null, 2)
  }
}
