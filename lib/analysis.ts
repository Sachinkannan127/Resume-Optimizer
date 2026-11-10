import type { Resume, Analysis } from "./schemas";
const STOP = new Set("the and for with from that this are you your our into will have has to of in a an on be is as or by at".split(" "));
export function words(text: string) { return [...new Set(text.toLowerCase().match(/[a-z][a-z0-9+#.-]{2,}/g) ?? [])].filter(w => !STOP.has(w)); }
export function resumeToText(resume: Resume) { return JSON.stringify(resume); }
export function deterministicAnalysis(resume: Resume, jobText: string): Analysis & { score: number; breakdown: Record<string, number> } {
  const source = resumeToText(resume).toLowerCase(), jobWords = words(jobText).filter(w => w.length > 3).slice(0, 40);
  const keywords = jobWords.map(keyword => ({ keyword, present: source.includes(keyword), where: source.includes(keyword) ? "Resume content" : "Add only where supported by your experience" }));
  const keywordMatch = Math.round((keywords.filter(k => k.present).length / Math.max(1, keywords.length)) * 100), bullets = resume.experience.flatMap(e => e.bullets);
  const weakBullets = bullets.filter(b => !/\d/.test(b) || /^(was|were|helped|worked|responsible)/i.test(b)).slice(0, 8).map(b => ({ bullet: b, reason: !/\d/.test(b) ? "No measurable outcome" : "Vague or passive opening", suggestion: "Add the result, scope, or measurable outcome if you have it." }));
  const formattingWarnings = [resume.experience.length === 0 ? "No experience section was detected." : "", resume.skills.length < 3 ? "Add a focused skills section." : "", bullets.length > 35 ? "Resume may be longer than two pages." : ""].filter(Boolean);
  const breakdown = { keywordMatch, skillsMatch: Math.min(100, resume.skills.filter(skill => source.includes(skill.toLowerCase())).length * 20 + 40), experienceRelevance: Math.min(100, 55 + resume.experience.length * 10), formatting: formattingWarnings.length ? 70 : 92, readability: resume.summary.length > 60 && bullets.length > 0 ? 88 : 62 };
  return { score: Math.round(Object.values(breakdown).reduce((a, b) => a + b, 0) / 5), breakdown, keywords, formattingWarnings, weakBullets, relevanceNotes: ["Deterministic checks are combined with server-side AI relevance notes."] };
}
