"use client";
import { useEffect, useRef, useState } from "react";
import { ResumeSchema, type Resume } from "@/lib/schemas";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { ClosingTiles } from "@/components/ui/closing-tiles-sphere";
type Requirement = { requirement: string; category: "skill" | "experience" | "education" | "other"; importance: "essential" | "preferred"; present: boolean; evidence: string };
type Result = { resume: Resume; score: number; breakdown: Record<string, number>; requirements: Requirement[]; formattingWarnings: string[]; weakBullets: { bullet: string; reason: string; suggestion: string }[]; relevanceNotes: string[] };
type HeroDemoCard = { label: string; headline: string; detail: string; value?: string; suffix?: string; tags?: string[]; tone?: "lime" | "violet" };
const sample = `Maya Patel\nmaya.patel@email.com | San Francisco, CA\n\nProduct designer with 5+ years of experience creating useful digital products for growing teams.\n\nEXPERIENCE\nProduct Designer | Northstar Labs | 2021-Present\n- Led end-to-end design for a B2B workflow product used by operations teams.\n- Partnered with product and engineering to ship a redesigned onboarding experience.\n\nSKILLS\nFigma, user research, prototyping, design systems`;
const sampleJob = `Senior Product Designer\nLead end-to-end product design for a B2B platform. Partner with product and engineering, conduct user research, create prototypes, and contribute to design systems.`;
const heroCardColumns: HeroDemoCard[][] = [
  [
    { label: "ATS MATCH", value: "86", suffix: "/100", headline: "Strong role alignment", detail: "Relevant experience is easy to spot.", tone: "lime" },
    { label: "KEYWORD COVERAGE", headline: "12 skills matched", detail: "Bring the right expertise forward.", tags: ["Figma", "Research", "Systems"] },
    { label: "RESUME QUALITY", headline: "Clear and focused", detail: "Keep your story readable and ATS-friendly." },
  ],
  [
    { label: "ROLE FIT", value: "5+", suffix: "years", headline: "Experience that connects", detail: "Make the most relevant work stand out.", tone: "violet" },
    { label: "TARGETED EDIT", headline: "Make impact clear", detail: "Sharpen your wording without changing the facts." },
    { label: "EXPORT READY", headline: "ATS-safe formats", detail: "Review your tailored resume before PDF or DOCX export." },
  ],
  [
    { label: "YOUR STORY", headline: "Still yours", detail: "Suggestions stay grounded in the resume you provide.", tone: "violet" },
    { label: "CORE STRENGTHS", headline: "Design + research", detail: "Surface the skills that matter for this role.", tags: ["Product", "Research", "UX"] },
    { label: "FINAL REVIEW", headline: "You decide", detail: "Approve every change before you export." },
  ],
];
function formatResumePreview(resume: Resume) {
  const sections = [
    resume.summary && `SUMMARY\n${resume.summary}`,
    resume.experience.length > 0 && `EXPERIENCE\n${resume.experience.flatMap(item => [`${item.title} | ${item.employer} | ${item.dates}`, ...item.bullets.map(bullet => `• ${bullet}`)]).join("\n")}`,
    resume.skills.length > 0 && `SKILLS\n${resume.skills.join(", ")}`,
    resume.education.length > 0 && `EDUCATION\n${resume.education.map(item => `${item.degree} | ${item.school} | ${item.dates}`).join("\n")}`,
    resume.projects.length > 0 && `PROJECTS\n${resume.projects.map(item => `${item.name}: ${item.description}`).join("\n")}`,
    resume.certifications.length > 0 && `CERTIFICATIONS\n${resume.certifications.join(", ")}`,
  ].filter(Boolean);
  const contact = [resume.contact.email, resume.contact.phone, ...resume.contact.links].filter(Boolean).join(" | ");
  return [resume.contact.name || "Resume", contact, "", ...sections].filter(Boolean).join("\n\n");
}
export default function Home() {
  const [showWorkspace, setShowWorkspace] = useState(false), [showResults, setShowResults] = useState(false), [resumeText, setResumeText] = useState(""), [jobText, setJobText] = useState(""), [result, setResult] = useState<Result | null>(null), [tailored, setTailored] = useState<Result | null>(null), [improvements, setImprovements] = useState<string[]>([]), [useTailored, setUseTailored] = useState(false), [loading, setLoading] = useState(""), [openingWorkspace, setOpeningWorkspace] = useState(false), [error, setError] = useState("");
  const workspaceTimer = useRef<number | null>(null);
  useEffect(() => () => {
    if (workspaceTimer.current !== null) window.clearTimeout(workspaceTimer.current);
  }, []);
  function openWorkspace(withSample = false) {
    if (workspaceTimer.current !== null) return;
    if (withSample) {
      setResumeText(sample);
      setJobText(sampleJob);
    }
    setOpeningWorkspace(true);
    workspaceTimer.current = window.setTimeout(() => {
      workspaceTimer.current = null;
      setShowWorkspace(true);
      setOpeningWorkspace(false);
    }, 3000);
  }
  function goBack() {
    setError("");
    if (showResults) setShowResults(false);
    else setShowWorkspace(false);
  }
  async function analyze() {
    setError(""); setLoading("Analyzing");
    try {
      const response = await fetch("/api/analyze", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ resumeText, jobText }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setResult({ ...data, resume: ResumeSchema.parse(data.resume) });
      setShowResults(true);
      setTailored(null); setImprovements([]); setUseTailored(false);
    } catch (e) { setError(e instanceof Error ? e.message : "Analysis failed."); }
    finally { setLoading(""); }
  }
  async function optimize() {
    if (!result) return;
    setError(""); setLoading("Optimizing");
    try {
      const r = await fetch("/api/optimize", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ resume: result.resume, jobText, requirements: result.requirements }) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      const candidate = { ...data, resume: ResumeSchema.parse(data.resume) } as Result & { improvements: string[] };
      if (!Array.isArray(candidate.improvements) || candidate.improvements.length === 0) throw new Error("Optimization returned no improvement summary.");
      setTailored(candidate); setImprovements(candidate.improvements); setUseTailored(false);
    } catch (e) { setError(e instanceof Error ? e.message : "Optimization failed."); }
    finally { setLoading(""); }
  }
  async function upload(file: File) {
    const form = new FormData();
    form.set("file", file);
    setError("");
    setLoading("Parsing");
    try {
      const response = await fetch("/api/parse-resume", { method: "POST", body: form });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || `Resume parsing failed with status ${response.status}.`);
      if (!data?.resume) throw new Error("Resume parsing returned no resume data.");
      setResumeText(JSON.stringify(data.resume, null, 2));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Resume parsing failed. Please try again.");
    } finally {
      setLoading("");
    }
  }
  function optimizedResume() {
    if (!result) return null;
    return structuredClone(useTailored && tailored ? tailored.resume : result.resume);
  }
  async function exportResume(format: "pdf" | "docx") {
    const resume = optimizedResume();
    if (!resume || !tailored || !useTailored) return setError("Create and approve the one-page tailored resume before exporting.");
    setError(""); setLoading(`Exporting ${format.toUpperCase()}`);
    try {
      const response = await fetch("/api/export", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ format, resume }) });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error || `Export failed with status ${response.status}.`);
      }
      const blob = await response.blob();
      if (!blob.size) throw new Error("The export was empty. Please try again.");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `resumelift-tailored-resume.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed.");
    } finally {
      setLoading("");
    }
  }
  const isLanding = !showWorkspace && !showResults;
  const activeResult = useTailored && tailored ? tailored : result;
  return <main className={`shell ${isLanding ? "landing-shell" : "app-shell"}`} aria-busy={openingWorkspace || loading === "Analyzing"}>
    <div className="background-orbit orbit-one" aria-hidden="true" />
    <div className="background-orbit orbit-two" aria-hidden="true" />
    <div className="background-glow glow-one" aria-hidden="true" />
    <div className="background-glow glow-two" aria-hidden="true" />
    {openingWorkspace && <div className="workspace-loading-indicator" role="status" aria-live="polite" aria-label="Preparing your workspace"><span aria-hidden="true" /></div>}
    {loading === "Analyzing" && <div className="ai-analysis-overlay" role="status" aria-live="polite" aria-atomic="true">
      <div className="ai-analysis-card">
        <div className="ai-analysis-visual" aria-hidden="true">
          <div className="ai-analysis-document"><i /><i /><i /><span className="ai-analysis-scan-line" /></div>
          <span className="ai-analysis-sparkle">✦</span>
        </div>
        <h2>AI is analyzing your resume</h2>
        <p>Checking ATS alignment and matching your experience to the role.</p>
        <div className="ai-analysis-progress" aria-hidden="true"><span /></div>
        <p className="ai-analysis-note">This can take a few moments.</p>
      </div>
    </div>}
    {isLanding ? <header className="hero-header"><a className="brand" href="/" onClick={event => { event.preventDefault(); setShowWorkspace(false); setShowResults(false); setResult(null); }}><Logo /></a><nav className="hero-nav" aria-label="Main navigation"><a href="#how-it-works">How it works</a><a href="#trust">Why ResumeLift</a><ThemeToggle /><button className="button secondary nav-cta" disabled={openingWorkspace} onClick={() => openWorkspace()}>Get started</button></nav></header> : <header className="topbar"><div className="topbar-leading"><button className="back-button" type="button" aria-label="Go back" disabled={!!loading} onClick={goBack}><span aria-hidden="true">←</span><span>Back</span></button><a className="brand" href="/" onClick={event => { event.preventDefault(); setShowWorkspace(false); setShowResults(false); setResult(null); }}><Logo /></a></div><span className="muted">Private, grounded resume optimization</span><ThemeToggle /></header>}
    {isLanding && <>
    <section className="landing">
      <div className="landing-copy">
        <p className="eyebrow">SMARTER RESUMES. STRONGER APPLICATIONS.</p>
        <h1>Turn your resume into <span className="hero-title-accent">your next opportunity.</span></h1>
        <p className="lede">ResumeLift checks your ATS match, finds the gaps, and tailors your resume to the role without inventing your experience.</p>
        <div className="row landing-actions">
          <button className="button primary" disabled={openingWorkspace} onClick={() => openWorkspace()}>Optimize my resume <span>→</span></button>
          <button className="button secondary" disabled={openingWorkspace} onClick={() => openWorkspace(true)}>Explore with sample</button>
        </div>
        <div className="trust-row">
          <span>✓ Grounded AI suggestions</span>
          <span>✓ ATS-safe exports</span>
          <span>✓ Your voice preserved</span>
        </div>
      </div>
      <div className="landing-visual" aria-hidden="true">
        <div className="scrolling-card-columns">
          {heroCardColumns.map((cards, columnIndex) => (
            <div className="scrolling-card-column" key={columnIndex}>
              <div className="scrolling-card-track">
                {[0, 1].map(loopIndex => (
                  <div className="scrolling-card-set" key={loopIndex}>
                    {cards.map(card => (
                      <article className={`scrolling-card${card.tone ? ` ${card.tone}` : ""}`} key={card.label}>
                        <p className="scrolling-card-label">{card.label}</p>
                        {card.value && <div className="scrolling-card-value">{card.value}<small>{card.suffix}</small></div>}
                        <h3>{card.headline}</h3>
                        <p className="scrolling-card-detail">{card.detail}</p>
                        {card.tags && <div className="scrolling-card-tags">{card.tags.map(tag => <span key={tag}>{tag}</span>)}</div>}
                      </article>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
    <section className="landing-details" id="how-it-works" aria-labelledby="how-it-works-title">
      <div className="landing-section-heading">
        <p className="eyebrow">A BETTER APPLICATION, STEP BY STEP</p>
        <h2 id="how-it-works-title">A clear path from job post to stronger resume.</h2>
        <p className="muted">See where you fit, focus on the gaps that matter, and keep control of every change.</p>
      </div>
      <div className="steps-grid">
        <article className="step-card">
          <span className="step-number">01</span>
          <h3>See your match</h3>
          <p>Add your resume and a job description to review your match score, keyword gaps, and formatting checks.</p>
        </article>
        <article className="step-card">
          <span className="step-number">02</span>
          <h3>Shape your story</h3>
          <p>Get targeted wording and section priorities, then review the complete tailored version before using it.</p>
        </article>
        <article className="step-card">
          <span className="step-number">03</span>
          <h3>Export with confidence</h3>
          <p>Build your tailored resume from approved changes and download it as a PDF or DOCX.</p>
        </article>
      </div>
    </section>
    <section className="trust-panel" id="trust" aria-labelledby="trust-title">
      <div>
        <p className="eyebrow">YOUR EXPERIENCE, YOUR CALL</p>
        <h2 id="trust-title">Make your strengths clearer. Keep your story yours.</h2>
        <p className="muted">ResumeLift helps you present relevant experience clearly without taking control away from you.</p>
      </div>
      <ul className="trust-list">
        <li><span aria-hidden="true">✓</span> Suggestions are grounded in the resume you provide.</li>
        <li><span aria-hidden="true">✓</span> Approve the complete tailored version before exporting.</li>
        <li><span aria-hidden="true">✓</span> Download your tailored resume as a PDF or DOCX.</li>
      </ul>
    </section>
    <ClosingTiles
      title="Ready for your next opportunity?"
      ctaLabel="Optimize my resume"
      ctaSub="Start a grounded ATS scan"
      href="#"
      onCtaClick={() => openWorkspace()}
      avatar={<span className="closing-avatar-mark">R</span>}
      rows={8}
      height="min(760px, 90svh)"
      background="#2a1741"
      className="closing-cta"
    />
    <footer className="hero-footer">
      <div><a className="brand" href="/"><Logo /></a><p className="muted">Build a resume that gets noticed.</p></div>
      <div className="footer-links"><a href="#how-it-works">How it works</a><a href="#trust">Built for better applications</a></div>
      <p className="footer-note">2026 ResumeLift</p>
    </footer>
    </>}
    {showWorkspace && !showResults &&
    <div className="workspace-layout"><section className="workspace-intro"><p className="eyebrow">RESUME OPTIMIZER</p><h2>Start your personalized scan</h2><p className="muted">Upload your resume or paste the text, then add the target job description.</p><div className="workflow-steps"><span className="active">1 <b>Scan</b></span><span>2 <b>Review</b></span><span>3 <b>Export</b></span></div></section><section className="card workspace-card"><div className="drop"><input type="file" accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" onChange={e => e.target.files?.[0] && upload(e.target.files[0])} /></div><div className="form-grid"><div><label htmlFor="resume">Resume text</label><textarea id="resume" value={resumeText} onChange={e => setResumeText(e.target.value)} placeholder="Paste your resume..." /></div><div><label htmlFor="job">Job description</label><textarea id="job" value={jobText} onChange={e => setJobText(e.target.value)} placeholder="Paste the job description..." /></div><button className="button primary" disabled={!!loading} onClick={analyze}>{loading || "Run ATS scan"}</button></div></section>{error && <p className="error">{error}</p>}</div>}
    {showResults && result && activeResult && <section className="dashboard">
      <div className="dashboard-head">
        <div>
          <p className="eyebrow">RESUME / JOB MATCH</p>
          <h2>{activeResult.score}/100 match score</h2>
          <p className="muted">{useTailored && tailored ? `One-page tailored score, up from ${result.score}/100.` : "Weighted against the job requirements, with resume evidence checked."}</p>
        </div>
        <div className="row export-actions">
          <button className="button secondary" disabled={!useTailored || !!loading} onClick={() => exportResume("pdf")}>Export one-page PDF</button>
          <button className="button secondary" disabled={!useTailored || !!loading} onClick={() => exportResume("docx")}>Export one-page DOCX</button>
          <button className="button primary" disabled={!!loading} onClick={optimize}>{loading || (tailored ? "Rebuild one-page version" : "Build one-page version")}</button>
        </div>
      </div>
      {error && <p className="error export-error">{error}</p>}
      <div className="card">
        <div className="score">{activeResult.score}<small>/100</small></div>
        <div className="metrics">{Object.entries(activeResult.breakdown).map(([key, value]) => <div className="metric" key={key}><span className="muted">{key.replace(/([A-Z])/g, " $1")}</span><b>{value}</b></div>)}</div>
      </div>
      {tailored && <div className="card tailored-card">
        <div className="tailored-header">
          <div>
            <p className="eyebrow">FULL RESUME OPTIMIZATION</p>
            <h2>One-page tailored resume</h2>
            <p className="muted">Review the complete version, then approve it before exporting.</p>
            <ul className="improvement-list">{improvements.map(item => <li key={item}>{item}</li>)}</ul>
          </div>
          <button className={`button ${useTailored ? "secondary" : "primary"}`} aria-pressed={useTailored} onClick={() => { setUseTailored(value => !value); setError(""); }}>
            {useTailored ? "Switch back to original" : "Approve tailored resume"}
          </button>
        </div>
        <pre className="preview-text tailored-preview">{formatResumePreview(tailored.resume)}</pre>
      </div>}
      <div className="two-col">
        <div className="card">
          <h2>Job requirement coverage</h2>
          <p className="muted">Only requirements with verifiable resume evidence count as matched.</p>
          <table className="table">
            <thead><tr><th scope="col">Requirement</th><th scope="col">Priority</th><th scope="col">Status</th><th scope="col">Resume evidence</th></tr></thead>
            <tbody>{activeResult.requirements.map((requirement, index) => <tr key={`${requirement.requirement}-${index}`}>
              <td data-label="Requirement">{requirement.requirement}<small className="requirement-category">{requirement.category}</small></td>
              <td data-label="Priority">{requirement.importance}</td>
              <td data-label="Status"><span className={`pill ${requirement.present ? "yes" : "no"}`}>{requirement.present ? "Matched" : "Gap"}</span></td>
              <td data-label="Resume evidence">{requirement.present ? requirement.evidence : "No direct evidence found."}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="card">
          <h2>Resume quality</h2>
          {activeResult.formattingWarnings.length === 0 && activeResult.weakBullets.length === 0 && <p className="muted">No major formatting or content issues were found.</p>}
          {activeResult.formattingWarnings.map(warning => <div className="warning" key={warning}>{warning}</div>)}
          {activeResult.weakBullets.map(item => <div className="warning" key={item.bullet}><b>{item.reason}</b><br />{item.bullet}<br /><span className="muted">{item.suggestion}</span></div>)}
          {activeResult.relevanceNotes.map(note => <p className="muted" key={note}>{note}</p>)}
        </div>
      </div>
      <button className="button secondary" onClick={() => { setResult(null); setShowResults(false); setTailored(null); setImprovements([]); setUseTailored(false); }}>Start another scan</button>
    </section>}
  </main>;
}
