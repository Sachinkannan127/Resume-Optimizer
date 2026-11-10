import { z } from "zod";
const text = z.preprocess(value => value == null ? "" : String(value), z.string());
const textList = z.preprocess(value => Array.isArray(value) ? value : [], z.array(text));
const boolean = z.preprocess(value => value === true || value === "true" || value === 1, z.boolean());
export const ResumeSchema = z.object({
  contact: z.object({ name: text, email: text, phone: text, links: textList }).default({ name: "", email: "", phone: "", links: [] }),
  summary: text.default(""), experience: z.array(z.object({ title: text, employer: text, dates: text, bullets: textList })).default([]),
  education: z.array(z.object({ school: text, degree: text, dates: text })).default([]), skills: textList,
  projects: z.array(z.object({ name: text, description: text })).default([]), certifications: textList,
});
export type Resume = z.infer<typeof ResumeSchema>;
export const AnalysisSchema = z.object({
  keywords: z.array(z.object({ keyword: text, present: boolean, where: text })).default([]),
  formattingWarnings: textList, weakBullets: z.array(z.object({ bullet: text, reason: text, suggestion: text })).default([]), relevanceNotes: textList,
});
export type Analysis = z.infer<typeof AnalysisSchema>;
export const OptimizationSchema = z.object({ changes: z.array(z.object({ id: text, section: text, original: text, optimized: text, reason: text })).default([]) });
export const AnalyzeRequestSchema = z.object({ resumeText: z.string().min(40), jobText: z.string().min(40) });
