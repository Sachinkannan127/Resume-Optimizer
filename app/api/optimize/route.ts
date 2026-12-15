import { NextResponse } from "next/server";
import { z } from "zod";
import { enrichAnalysis, optimizeResume } from "@/lib/groq";
import { assessResume } from "@/lib/analysis";
import { ResumeSchema } from "@/lib/schemas";
const RequestSchema = z.object({ resume: ResumeSchema, jobText: z.string().min(40) });
export async function POST(request: Request) {
  try {
    const body = RequestSchema.parse(await request.json());
    let optimized = await optimizeResume(body.resume, body.jobText);
    let analysis = await enrichAnalysis(optimized.resume, body.jobText, body.resume);
    if (analysis.unsupportedClaims.length) {
      optimized = await optimizeResume(body.resume, body.jobText, analysis.unsupportedClaims);
      analysis = await enrichAnalysis(optimized.resume, body.jobText, body.resume);
    }
    if (analysis.unsupportedClaims.length) {
      throw Object.assign(new Error("The generated resume included claims that could not be verified against the source. Please retry the optimization."), { status: 422, code: "UNSUPPORTED_OPTIMIZATION_CLAIMS" });
    }
    return NextResponse.json({ ...optimized, ...assessResume(optimized.resume, analysis) });
  }
  catch (error) { const status = error && typeof error === "object" && "status" in error && typeof error.status === "number" ? error.status : 502; return NextResponse.json({ error: error instanceof Error ? error.message : "Optimization failed." }, { status }); }
}
