import { NextResponse } from "next/server";
import { AnalyzeRequestSchema } from "@/lib/schemas";
import { parseResume, enrichAnalysis } from "@/lib/groq";
import { deterministicAnalysis } from "@/lib/analysis";
export async function POST(request: Request) {
  try {
    const body = AnalyzeRequestSchema.parse(await request.json()), resume = await parseResume(body.resumeText);
    const deterministic = deterministicAnalysis(resume, body.jobText), ai = await enrichAnalysis(resume, body.jobText);
    return NextResponse.json({ resume, score: deterministic.score, breakdown: deterministic.breakdown, ...ai, formattingWarnings: [...new Set([...deterministic.formattingWarnings, ...ai.formattingWarnings])] });
  } catch (error) { const status = error && typeof error === "object" && "status" in error && typeof error.status === "number" ? error.status : 502; return NextResponse.json({ error: error instanceof Error ? error.message : "Analysis failed." }, { status }); }
}
