import { NextResponse } from "next/server";
import { z } from "zod";
import { enrichAnalysis, optimizeResume } from "@/lib/groq";
import { assessResume } from "@/lib/analysis";
import { JobRequirementSchema, ResumeSchema } from "@/lib/schemas";
const RequestSchema = z.object({
  resume: ResumeSchema,
  jobText: z.string().min(40),
  requirements: z.array(JobRequirementSchema).min(1).max(14).optional(),
});
export async function POST(request: Request) {
  let stage = "request validation";
  try {
    const body = RequestSchema.parse(await request.json());
    const requirements = body.requirements ?? [];
    stage = "resume rewrite";
    let optimized = await optimizeResume(body.resume, body.jobText, [], requirements);
    stage = "resume fact-check";
    let analysis = await enrichAnalysis(optimized.resume, body.jobText, body.resume);
    if (analysis.unsupportedClaims.length) {
      stage = "unsupported-claim rewrite";
      optimized = await optimizeResume(body.resume, body.jobText, analysis.unsupportedClaims, requirements);
      stage = "revised resume fact-check";
      analysis = await enrichAnalysis(optimized.resume, body.jobText, body.resume);
    }
    if (analysis.unsupportedClaims.length) {
      throw Object.assign(new Error("The generated resume included claims that could not be verified against the source. Please retry the optimization."), { status: 422, code: "UNSUPPORTED_OPTIMIZATION_CLAIMS" });
    }
    return NextResponse.json({ ...optimized, ...assessResume(optimized.resume, analysis) });
  }
  catch (error) {
    const status = error && typeof error === "object" && "status" in error && typeof error.status === "number" ? error.status : 502;
    const code = error && typeof error === "object" && "code" in error && typeof error.code === "string" ? `, ${error.code}` : "";
    console.error(`[api/optimize] ${stage} failed (HTTP ${status}${code})`);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Optimization failed." }, { status });
  }
}
