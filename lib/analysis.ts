import type { Analysis, JobRequirement, Resume } from "./schemas";

export function resumeToText(resume: Resume) {
  return [
    resume.contact.name, resume.contact.email, resume.contact.phone, ...resume.contact.links,
    resume.summary,
    ...resume.experience.flatMap(item => [item.title, item.employer, item.dates, ...item.bullets]),
    ...resume.education.flatMap(item => [item.school, item.degree, item.dates]),
    ...resume.skills,
    ...resume.projects.flatMap(item => [item.name, item.description]),
    ...resume.certifications,
  ].filter(Boolean).join(" ");
}

function normalize(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9+#]+/g, " ").trim().replace(/\s+/g, " ");
}

function weightedCoverage(requirements: JobRequirement[]) {
  if (!requirements.length) return null;
  const weights = requirements.map(requirement => requirement.importance === "essential" ? 2 : 1);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const covered = requirements.reduce((sum, requirement, index) => sum + (requirement.present ? weights[index] : 0), 0);
  return Math.round((covered / total) * 100);
}

export function assessResume(resume: Resume, analysis: Analysis) {
  const source = normalize(resumeToText(resume));
  const requirements = analysis.requirements.map(requirement => {
    const evidence = normalize(requirement.evidence);
    const present = requirement.present && evidence.length >= 3 && ` ${source} `.includes(` ${evidence} `);
    return {
      ...requirement,
      present,
      evidence: present ? requirement.evidence : "",
    };
  });
  const requirementFit = weightedCoverage(requirements) ?? 0;
  const skillsMatch = weightedCoverage(requirements.filter(item => item.category === "skill")) ?? requirementFit;
  const experienceMatch = weightedCoverage(requirements.filter(item => item.category === "experience")) ?? requirementFit;
  const bulletCount = resume.experience.reduce((count, item) => count + item.bullets.length, 0);
  const summaryWords = resume.summary.trim().split(/\s+/).filter(Boolean).length;
  const qualitySignals = [
    resume.experience.length > 0 ? 100 : 20,
    resume.skills.length >= 5 ? 100 : resume.skills.length > 0 ? 70 : 25,
    bulletCount >= 3 && bulletCount <= 10 ? 100 : bulletCount > 0 ? 70 : 20,
    summaryWords >= 25 && summaryWords <= 80 ? 100 : summaryWords > 0 ? 70 : 30,
  ];
  const resumeQuality = Math.round(qualitySignals.reduce((sum, value) => sum + value, 0) / qualitySignals.length);
  const score = Math.round(requirementFit * 0.6 + skillsMatch * 0.18 + experienceMatch * 0.18 + resumeQuality * 0.04);
  const formattingWarnings = [
    resume.experience.length === 0 ? "No experience section was detected." : "",
    resume.skills.length < 3 ? "Add a focused skills section." : "",
    bulletCount > 10 ? "Prioritize the most relevant experience to fit a one-page resume." : "",
    summaryWords > 80 ? "Shorten the summary to keep the resume focused." : "",
  ].filter(Boolean);

  return {
    score,
    breakdown: { requirementFit, skillsMatch, experienceMatch, resumeQuality },
    requirements,
    formattingWarnings: [...new Set([...formattingWarnings, ...analysis.formattingWarnings])],
    weakBullets: analysis.weakBullets,
    relevanceNotes: analysis.relevanceNotes,
  };
}
