import { AnalysisSchema, OptimizationSchema, ResumeSchema, type Resume } from "./schemas";

const endpoint = "https://api.groq.com/openai/v1/chat/completions";
type JsonSchema<T> = {
  safeParse(value: unknown):
    | { success: true; data: T }
    | { success: false; error: { issues: Array<{ path: PropertyKey[]; message: string }> } };
};
type GroqPayload = {
  error?: { message?: string; failed_generation?: string };
  choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
};

async function jsonCall<T>(system: string, prompt: string, schema: JsonSchema<T>): Promise<T> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey || apiKey.includes("replace_with")) {
    throw Object.assign(new Error("GROQ_API_KEY is not configured. Add it to .env.local and restart Next.js."), { status: 503, code: "AI_NOT_CONFIGURED" });
  }
  const request = async (withJsonMode: boolean, requestSystem: string) => fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
      temperature: 0,
      max_tokens: 5000,
      ...(withJsonMode ? { response_format: { type: "json_object" } } : {}),
      messages: [
        { role: "system", content: `${requestSystem}\nReturn one valid JSON object only. No markdown or commentary.` },
        { role: "user", content: prompt },
      ],
    }),
  });

  let response = await request(true, system);
  let payload = await response.json() as GroqPayload;
  const providerMessage = payload.error?.message || "";
  if (!response.ok && (payload.error?.failed_generation || /failed (to )?validate JSON|failed_generation|invalid structured output/i.test(providerMessage))) {
    response = await request(false, `${system}\nOutput the smallest valid response that satisfies the requested JSON shape.`);
    payload = await response.json() as GroqPayload;
  }
  if (!response.ok) throw Object.assign(new Error(payload.error?.message || "Groq request failed."), { status: 502, code: "AI_PROVIDER_ERROR" });

  const content = payload.choices?.[0]?.message?.content;
  const text = Array.isArray(content) ? content.map(part => part.text || "").join("") : content || "";
  const start = text.indexOf("{"), end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw Object.assign(new Error("Groq returned no JSON object."), { status: 502, code: "AI_INVALID_OUTPUT" });
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw Object.assign(new Error("Groq returned malformed JSON."), { status: 502, code: "AI_INVALID_OUTPUT" });
  }
  const result = schema.safeParse(parsed);
  if (!result.success) {
    const issue = result.error.issues[0];
    console.error(`[${new Date().toISOString()}] AI_INVALID_OUTPUT ${issue.path.join(".")}: ${issue.message}`);
    throw Object.assign(new Error(`Groq returned JSON that did not match the expected schema (${issue.path.join(".") || "root"}).`), { status: 502, code: "AI_INVALID_OUTPUT" });
  }
  return result.data;
}

export async function parseResume(text: string): Promise<Resume> {
  return jsonCall("Extract only facts present in the resume. Never infer missing facts. Return contact {name,email,phone,links[]}, summary string, experience [{title,employer,dates,bullets[]}], education [{school,degree,dates}], skills[], projects [{name,description}], certifications[].", text, ResumeSchema);
}

export async function enrichAnalysis(resume: Resume, jobText: string) {
  return jsonCall("Return {keywords:[{keyword,present,where}],formattingWarnings:string[],weakBullets:[{bullet,reason,suggestion}],relevanceNotes:string[]}. Use only supplied facts. Do not invent score values.", `RESUME:\n${JSON.stringify(resume)}\nJOB:\n${jobText}`, AnalysisSchema);
}

export async function optimizeResume(resume: Resume, jobText: string) {
  const prompt = `RESUME:\n${JSON.stringify(resume)}\nJOB:\n${jobText}`;
  const system = "Return exactly 3 changes in {changes:[{id,section,original,optimized,reason}]}. Change only the summary, the first existing experience bullet, and the second existing experience bullet. The original value must be copied from the supplied resume and must never be empty. Preserve all facts, employers, titles, dates, skills, responsibilities, and metrics. Never create a new bullet. If a useful metric is missing, use [placeholder] only in optimized and explain it. Keep each change concise.";
  return jsonCall(system, prompt, OptimizationSchema);
}
