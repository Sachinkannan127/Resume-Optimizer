import { NextResponse } from "next/server";
import { z } from "zod";
import { optimizeResume } from "@/lib/groq";
import { ResumeSchema } from "@/lib/schemas";
const RequestSchema = z.object({ resume: ResumeSchema, jobText: z.string().min(40) });
export async function POST(request: Request) {
  try { const body = RequestSchema.parse(await request.json()); return NextResponse.json(await optimizeResume(body.resume, body.jobText)); }
  catch (error) { const status = error && typeof error === "object" && "status" in error && typeof error.status === "number" ? error.status : 502; return NextResponse.json({ error: error instanceof Error ? error.message : "Optimization failed." }, { status }); }
}
