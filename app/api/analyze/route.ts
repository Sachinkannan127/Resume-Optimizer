import { NextResponse } from "next/server";
import { AnalyzeRequestSchema } from "@/lib/schemas";
import { parseResume, enrichAnalysis } from "@/lib/groq";
import { assessResume } from "@/lib/analysis";
export async function POST(request: Request) {
  try {
    const body = AnalyzeRequestSchema.parse(await request.json()), resume = await parseResume(body.resumeText);
    const analysis = await enrichAnalysis(resume, body.jobText);
    return NextResponse.json({ resume, ...assessResume(resume, analysis) });
  } catch (error) { const status = error && typeof error === "object" && "status" in error && typeof error.status === "number" ? error.status : 502; return NextResponse.json({ error: error instanceof Error ? error.message : "Analysis failed." }, { status }); }
}
