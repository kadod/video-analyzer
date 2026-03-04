import { z } from "zod"
import type { AnalysisResult, Formatter } from "../types/index.js"
import { JsonFormatter } from "./json-formatter.js"
import { MarkdownFormatter } from "./markdown-formatter.js"

const FormatInputSchema = z.enum(["json", "markdown"]).default("json")

export function getFormatter(format?: string): Formatter {
  const parsed = FormatInputSchema.parse(format ?? "json")

  switch (parsed) {
    case "json":
      return new JsonFormatter()
    case "markdown":
      return new MarkdownFormatter()
  }
}

export function formatResult(result: AnalysisResult, format?: string): string {
  return getFormatter(format).format(result)
}

export { JsonFormatter } from "./json-formatter.js"
export { MarkdownFormatter } from "./markdown-formatter.js"
