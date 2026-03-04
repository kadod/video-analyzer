import { z } from "zod"
import type { AnalysisResult } from "./analysis.js"

export const OutputFormat = z.enum(["json", "markdown"])
export type OutputFormat = z.infer<typeof OutputFormat>

export interface Formatter {
  format(result: AnalysisResult): string
}
