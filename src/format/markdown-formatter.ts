import type { AnalysisResult, Formatter } from "../types/index.js"

export class MarkdownFormatter implements Formatter {
  format(result: AnalysisResult): string {
    const lines: string[] = []

    lines.push(`# ${result.metadata.title}`)
    lines.push("")
    lines.push("## 概要")
    lines.push(result.summary)
    lines.push("")
    lines.push("## 詳細分析")
    lines.push(result.details)

    if (result.transcript) {
      lines.push("")
      lines.push("## 文字起こし")
      lines.push(result.transcript)
    }

    lines.push("")
    lines.push("---")
    lines.push(
      `モデル: ${result.model} | 処理時間: ${result.metadata.duration}s`,
    )

    return lines.join("\n")
  }
}
