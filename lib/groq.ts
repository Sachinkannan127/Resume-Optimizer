import { AnalysisSchema, ResumeOptimizationSchema, ResumeSchema, type JobRequirement, type Resume } from "./schemas";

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

async function jsonCall<T>(system: string, prompt: string, schema: JsonSchema<T>, maxTokens = 2500): Promise<T> {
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
      max_tokens: maxTokens,
      ...(withJsonMode ? { response_format: { type: "json_object" } } : {}),
      messages: [
        { role: "system", content: `${requestSystem}\nReturn one valid JSON object only. No markdown or commentary.` },
        { role: "user", content: prompt },
      ],
    }),
  });

  const call = async (withJsonMode: boolean, requestSystem: string) => {
    let response = await request(withJsonMode, requestSystem);
    let payload = await response.json() as GroqPayload;
    const providerMessage = payload.error?.message || "";
    if (!response.ok && (payload.error?.failed_generation || /failed (to )?validate JSON|failed_generation|invalid structured output/i.test(providerMessage))) {
      response = await request(false, `${requestSystem}\nOutput the smallest valid response that satisfies the requested JSON shape.`);
      payload = await response.json() as GroqPayload;
    }
    if (!response.ok) {
      const rateLimited = response.status === 429;
      throw Object.assign(new Error(rateLimited ? "The AI service is temporarily rate-limited. Please try again shortly." : payload.error?.message || "Groq request failed."), { status: rateLimited ? 429 : 502, code: rateLimited ? "AI_RATE_LIMITED" : "AI_PROVIDER_ERROR" });
    }

    const content = payload.choices?.[0]?.message?.content;
    const text = Array.isArray(content) ? content.map(part => part.text || "").join("") : content || "";
    const start = text.indexOf("{"), end = text.lastIndexOf("}");
    if (start < 0 || end <= start) throw Object.assign(new Error("Groq returned no JSON object."), { status: 502, code: "AI_INVALID_OUTPUT" });
    try {
      return JSON.parse(text.slice(start, end + 1)) as unknown;
    } catch {
      throw Object.assign(new Error("Groq returned malformed JSON."), { status: 502, code: "AI_INVALID_OUTPUT" });
    }
  };

  let parsed: unknown;
  try {
    parsed = await call(true, system);
  } catch (error) {
    if (!(error && typeof error === "object" && "code" in error && error.code === "AI_INVALID_OUTPUT")) throw error;
    parsed = await call(false, `${system}\nThe previous response was invalid. Return a complete, minimal JSON object that satisfies the schema.`);
  }
  let result = schema.safeParse(parsed);
  if (!result.success) {
    const details = result.error.issues.slice(0, 5).map(issue => `${issue.path.join(".") || "root"}: ${issue.message}`).join("; ");
    console.error(`[${new Date().toISOString()}] AI_INVALID_OUTPUT ${details}`);
    parsed = await call(false, `${system}\nThe previous JSON failed validation: ${details}. Correct it and return the smallest valid JSON object.`);
    result = schema.safeParse(parsed);
  }
  if (!result.success) {
    const details = result.error.issues.slice(0, 5).map(issue => `${issue.path.join(".") || "root"}: ${issue.message}`).join("; ");
    throw Object.assign(new Error(`Groq returned JSON that did not match the expected schema (${details}).`), { status: 502, code: "AI_INVALID_OUTPUT" });
  }
  return result.data;
}

export async function parseResume(text: string): Promise<Resume> {
  return jsonCall("Extract only facts present in the resume. Never infer missing facts. Return contact {name,email,phone,links[]}, summary string, experience [{title,employer,dates,bullets[]}], education [{school,degree,dates}], skills[], projects [{name,description}], certifications[].", text, ResumeSchema, 3000);
}

export async function enrichAnalysis(resume: Resume, jobText: string, sourceResume?: Resume) {
  const system = `Assess how well the resume supports the job requirements. Return {requirements:[{requirement,category,importance,present,evidence}],formattingWarnings:string[],weakBullets:[{bullet,reason,suggestion}],relevanceNotes:string[],unsupportedClaims:string[]}.
Extract 5 to 12 distinct, concrete requirements from the job description. Use category "skill" only for tools or competencies; use "experience" for responsibilities, scope, and role duties; use "education" for degrees and certifications; use "other" for remaining criteria. Mark importance "preferred" only when the job description calls a criterion preferred, optional, or a bonus; otherwise use "essential". Mark present true only when the resume explicitly supports that requirement. For every present requirement, evidence must be an exact quote copied from the resume; otherwise set present false and evidence to an empty string. Do not infer skills, seniority, outcomes, or qualifications. Keep notes concise.
${sourceResume ? "Compare the tailored resume to the original resume. List every material claim in the tailored resume that is not supported by the original under unsupportedClaims. Do not treat wording improvements or reordered content as unsupported when the underlying fact remains the same." : "Set unsupportedClaims to an empty array."}`;
  const prompt = `RESUME TO ASSESS:\n${JSON.stringify(resume)}\n${sourceResume ? `ORIGINAL RESUME FOR FACT CHECK:\n${JSON.stringify(sourceResume)}\n` : ""}JOB DESCRIPTION:\n${jobText}`;
  return jsonCall(system, prompt, AnalysisSchema, 1400);
}

export async function optimizeResume(resume: Resume, jobText: string, unsupportedClaims: string[] = [], jobRequirements: JobRequirement[] = []) {
  const requirementChecklist = jobRequirements.map(item =>
    `- ${item.importance} ${item.category}: ${item.requirement} (${item.present ? "supported by the resume" : "not supported by the resume"})`,
  ).join("\n");
  const prompt = `JOB DESCRIPTION:\n${jobText}\n${requirementChecklist ? `ANALYZED JOB REQUIREMENTS:\n${requirementChecklist}\n` : ""}SOURCE RESUME:\n${JSON.stringify(resume)}`;
  const system = `Return one complete resume JSON object with contact, summary, experience, education, skills, projects, and certifications. Act as a senior resume writer and make a genuinely job-specific rewrite, not a generic cleanup or a list of suggestions. Rewrite the summary and relevant experience and project bullets to foreground source-supported evidence for the job. Prioritize essential requirements, then preferred ones; surface a requirement only when the resume supports it. Use the job description's terminology naturally where it accurately describes the source facts, and reorder skills, experience, and projects by relevance. Do not copy the existing summary verbatim unless it is already specifically tailored to this job. Do not upgrade the user's previous job titles or seniority to match the target role. Do not add generic claims such as "user-centered", "strategic", "high-impact", or "driving" unless the original resume clearly supports them.
Keep the resume concise enough for one US Letter page: no more than 5 experience entries, 3 bullets per entry, 10 bullets total, 18 skills, 3 education entries, 2 projects, and 4 certifications. Keep the summary under 60 words and the complete text under 3,800 characters.
Preserve the user's name, contact details, employers, titles, dates, degrees, certifications, skills, responsibilities, and metrics unless correcting obvious formatting. You may shorten or reorder content, but must not invent facts, metrics, tools, credentials, or outcomes. Use job-description wording only where it accurately describes source facts. Prioritize job-relevant material; omit only the least relevant details when needed to fit one page. Never use placeholders or output advice in place of edited resume content.
${unsupportedClaims.length ? `A fact check rejected these claims in a previous draft: ${unsupportedClaims.join("; ")}. Remove or rewrite them so every statement is supported by the source resume.` : ""}`;
  const optimized = await jsonCall(system, prompt, ResumeOptimizationSchema, 2500);
  const improvements: string[] = [];
  if (optimized.summary !== resume.summary) improvements.push("Rewrote the summary to emphasize job-aligned experience.");
  const normalizeForComparison = (value: unknown) => JSON.stringify(value).normalize("NFKC").replace(/[‐‑‒–—]/g, "-").replace(/\s+/g, " ").toLowerCase();
  if (normalizeForComparison(optimized.experience) !== normalizeForComparison(resume.experience)) improvements.push("Refined and prioritized experience details for the target role.");
  if (JSON.stringify(optimized.skills) !== JSON.stringify(resume.skills)) improvements.push("Reordered and focused the skills section on job requirements.");
  if (JSON.stringify(optimized.projects) !== JSON.stringify(resume.projects)) improvements.push("Prioritized the most relevant project details.");
  if (JSON.stringify(optimized.education) !== JSON.stringify(resume.education) || JSON.stringify(optimized.certifications) !== JSON.stringify(resume.certifications)) improvements.push("Condensed supporting qualifications to preserve one-page readability.");
  if (!improvements.length) improvements.push("The existing content already aligns closely; it was retained without unsupported changes.");
  return { resume: optimized, improvements };
}
