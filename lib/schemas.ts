import { z } from "zod";

const text = z.preprocess(value => value == null ? "" : String(value), z.string());
const textList = z.preprocess(value => Array.isArray(value) ? value : [], z.array(text));
const boolean = z.preprocess(value => value === true || value === "true" || value === 1, z.boolean());

const ContactSchema = z.object({ name: text, email: text, phone: text, links: textList });
const ExperienceSchema = z.object({ title: text, employer: text, dates: text, bullets: textList });
const EducationSchema = z.object({ school: text, degree: text, dates: text });
const ProjectSchema = z.object({ name: text, description: text });

export const ResumeSchema = z.object({
  contact: ContactSchema.default({ name: "", email: "", phone: "", links: [] }),
  summary: text.default(""),
  experience: z.array(ExperienceSchema).default([]),
  education: z.array(EducationSchema).default([]),
  skills: textList,
  projects: z.array(ProjectSchema).default([]),
  certifications: textList,
});
export type Resume = z.infer<typeof ResumeSchema>;

export const OnePageResumeSchema = z.object({
  contact: z.object({
    name: z.string(),
    email: z.string(),
    phone: z.string(),
    links: z.array(z.string()).max(3),
  }),
  summary: z.string().max(420),
  experience: z.array(z.object({
    title: z.string(),
    employer: z.string(),
    dates: z.string(),
    bullets: z.array(z.string().max(190)).max(3),
  })).max(5),
  education: z.array(z.object({
    school: z.string(),
    degree: z.string(),
    dates: z.string(),
  })).max(3),
  skills: z.array(z.string().max(50)).max(18),
  projects: z.array(z.object({
    name: z.string().max(80),
    description: z.string().max(200),
  })).max(2),
  certifications: z.array(z.string().max(90)).max(4),
}).superRefine((resume, context) => {
  const bulletCount = resume.experience.reduce((count, item) => count + item.bullets.length, 0);
  const characterCount = [
    resume.contact.name, resume.contact.email, resume.contact.phone, ...resume.contact.links,
    resume.summary,
    ...resume.experience.flatMap(item => [item.title, item.employer, item.dates, ...item.bullets]),
    ...resume.education.flatMap(item => [item.school, item.degree, item.dates]),
    ...resume.skills,
    ...resume.projects.flatMap(item => [item.name, item.description]),
    ...resume.certifications,
  ].join(" ").length;

  if (bulletCount > 10) {
    context.addIssue({ code: "custom", path: ["experience"], message: "A one-page resume can contain at most 10 experience bullets." });
  }
  if (characterCount > 3800) {
    context.addIssue({ code: "custom", path: [], message: "The tailored resume exceeds the one-page content limit." });
  }
});

export const JobRequirementSchema = z.object({
  requirement: z.string().min(3),
  category: z.enum(["skill", "experience", "education", "other"]),
  importance: z.enum(["essential", "preferred"]),
  present: z.boolean(),
  evidence: z.string(),
});

export const AnalysisSchema = z.object({
  requirements: z.array(JobRequirementSchema).min(1).max(14),
  formattingWarnings: textList,
  weakBullets: z.array(z.object({ bullet: text, reason: text, suggestion: text })).default([]),
  relevanceNotes: textList,
  unsupportedClaims: z.array(z.string()),
});
export type Analysis = z.infer<typeof AnalysisSchema>;
export type JobRequirement = z.infer<typeof JobRequirementSchema>;

export const ResumeOptimizationSchema = OnePageResumeSchema;

export const AnalyzeRequestSchema = z.object({ resumeText: z.string().min(40), jobText: z.string().min(40) });
