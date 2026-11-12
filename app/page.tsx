"use client";
import { useState } from "react";
import type { Resume } from "@/lib/schemas";
import { deterministicAnalysis } from "@/lib/analysis";
import { Logo } from "./Logo";
type Result = { resume: Resume; score: number; breakdown: Record<string, number>; keywords: { keyword: string; present: boolean; where: string }[]; formattingWarnings: string[]; weakBullets: { bullet: string; reason: string; suggestion: string }[] };
type Change = { id: string; section: string; original: string; optimized: string; reason: string };
const sample = `Maya Patel\nmaya.patel@email.com | San Francisco, CA\n\nProduct designer with 5+ years of experience creating useful digital products for growing teams.\n\nEXPERIENCE\nProduct Designer | Northstar Labs | 2021-Present\n- Led end-to-end design for a B2B workflow product used by operations teams.\n- Partnered with product and engineering to ship a redesigned onboarding experience.\n\nSKILLS\nFigma, user research, prototyping, design systems`;
const sampleJob = `Senior Product Designer\nLead end-to-end product design for a B2B platform. Partner with product and engineering, conduct user research, create prototypes, and contribute to design systems.`;
export default function Home() {
  const [showWorkspace, setShowWorkspace] = useState(false), [resumeText, setResumeText] = useState(""), [jobText, setJobText] = useState(""), [result, setResult] = useState<Result | null>(null), [changes, setChanges] = useState<Change[]>([]), [approved, setApproved] = useState<Set<string>>(new Set()), [loading, setLoading] = useState(""), [error, setError] = useState("");
  async function analyze() { setError(""); setLoading("Analyzing"); try { const r = await fetch("/api/analyze", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ resumeText, jobText }) }); const data = await r.json(); if (!r.ok) throw new Error(data.error); setResult(data); } catch (e) { setError(e instanceof Error ? e.message : "Analysis failed."); } finally { setLoading(""); } }
  async function optimize() {
    if (!result) return;
    setError(""); setLoading("Optimizing");
    try {
      const r = await fetch("/api/optimize", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ resume: result.resume, jobText }) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      const bullets = result.resume.experience.flatMap(item => item.bullets);
      const used = new Set<number>();
      const canonical = (data.changes || []).map((change: Change, index: number) => {
        const isSummary = change.section.toLowerCase().includes("summary") || index === 0;
        if (isSummary) return { ...change, id: String(index + 1), original: result.resume.summary };
        const source = normalizeText(change.original);
        let bulletIndex = bullets.findIndex((bullet, itemIndex) => !used.has(itemIndex) && normalizeText(bullet) === source);
        if (bulletIndex < 0) bulletIndex = bullets.findIndex((_, itemIndex) => !used.has(itemIndex));
        if (bulletIndex >= 0) used.add(bulletIndex);
        return { ...change, id: String(index + 1), original: bulletIndex >= 0 ? bullets[bulletIndex] : change.original };
      });
      setChanges(canonical); setApproved(new Set());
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
    const resume: Resume = structuredClone(result.resume);
    for (const change of changes) {
      if (!approved.has(change.id)) continue;
      if (change.section.toLowerCase().includes("summary")) resume.summary = change.optimized;
      for (const item of resume.experience) {
        item.bullets = item.bullets.map(bullet => normalizeText(bullet) === normalizeText(change.original) ? change.optimized : bullet);
      }
    }
    return resume;
  }
  function toggleApproved(id: string) { setApproved(current => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; }); }
  function editChange(change: Change) { const revised = window.prompt("Edit this tailored text:", change.optimized); if (revised === null || !revised.trim()) return; setChanges(current => current.map(item => item.id === change.id ? { ...item, optimized: revised.trim() } : item)); setApproved(current => new Set(current).add(change.id)); }
  function normalizeText(value: string) { return value.replace(/[•*-]\s*/g, "").replace(/[‐‑‒–—]/g, "-").replace(/\s+/g, " ").trim().toLowerCase(); }
  async function exportResume(format: "pdf" | "docx") {
    const resume = optimizedResume();
    if (!resume) return setError("Scan a resume before exporting.");
    if (!approved.size) return setError("Approve at least one optimization before exporting.");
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
  const isLanding = !showWorkspace && !result;
  return <main className={`shell ${isLanding ? "landing-shell" : "app-shell"}`}>
    <div className="background-orbit orbit-one" aria-hidden="true" />
    <div className="background-orbit orbit-two" aria-hidden="true" />
    <div className="background-glow glow-one" aria-hidden="true" />
    <div className="background-glow glow-two" aria-hidden="true" />
    {isLanding ? <header className="hero-header"><a className="brand" href="/" onClick={event => { event.preventDefault(); setShowWorkspace(false); setResult(null); }}><Logo /></a><nav className="hero-nav" aria-label="Main navigation"><a href="#how-it-works">How it works</a><a href="#trust">Why ResumeLift</a><button className="button secondary nav-cta" onClick={() => setShowWorkspace(true)}>Get started</button></nav></header> : <header className="topbar"><a className="brand" href="/" onClick={event => { event.preventDefault(); setShowWorkspace(false); setResult(null); }}><Logo /></a><span className="muted">Private, grounded resume optimization</span></header>}
    {!showWorkspace && !result && <>
    <section className="landing" id="how-it-works"><div className="landing-copy"><p className="eyebrow">SMARTER RESUMES. STRONGER APPLICATIONS.</p><h1>Turn your resume into your next opportunity.</h1><p className="lede">ResumeLift checks your ATS match, finds the gaps, and tailors your resume to the role without inventing your experience.</p><div className="row landing-actions"><button className="button primary" onClick={() => setShowWorkspace(true)}>Optimize my resume <span>→</span></button><button className="button secondary" onClick={() => { setResumeText(sample); setJobText(sampleJob); setShowWorkspace(true); }}>Explore with sample</button></div><div className="trust-row" id="trust"><span>✓ Grounded AI suggestions</span><span>✓ ATS-safe exports</span><span>✓ Your voice preserved</span></div></div><div className="landing-visual"><div className="card score-preview"><div className="preview-top"><Logo compact /><span className="pill yes">Ready to tailor</span></div><p className="eyebrow">ATS MATCH SCORE</p><div className="visual-score">86<small>/100</small></div><div className="visual-bar"><i /></div><div className="visual-lines"><span /><span /><span className="short" /></div></div><div className="floating-card float-one"><b>+18%</b><span>Match improvement</span></div><div className="floating-card float-two"><b>12</b><span>Keywords matched</span></div></div></section><footer className="hero-footer"><div><a className="brand" href="/"><Logo /></a><p className="muted">Build a resume that gets noticed.</p></div><div className="footer-links"><a href="#how-it-works">How it works</a><a href="#trust">Built for better applications</a></div><p className="footer-note">2026 ResumeLift</p></footer></>}
    {showWorkspace && !result &&
    <div className="workspace-layout"><section className="workspace-intro"><p className="eyebrow">RESUME OPTIMIZER</p><h2>Start your personalized scan</h2><p className="muted">Upload your resume or paste the text, then add the target job description.</p><div className="workflow-steps"><span className="active">1 <b>Scan</b></span><span>2 <b>Review</b></span><span>3 <b>Export</b></span></div></section><section className="card workspace-card"><div className="drop"><input type="file" accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" onChange={e => e.target.files?.[0] && upload(e.target.files[0])} /></div><div className="form-grid"><div><label htmlFor="resume">Resume text</label><textarea id="resume" value={resumeText} onChange={e => setResumeText(e.target.value)} placeholder="Paste your resume..." /></div><div><label htmlFor="job">Job description</label><textarea id="job" value={jobText} onChange={e => setJobText(e.target.value)} placeholder="Paste the job description..." /></div><button className="button primary" disabled={!!loading} onClick={analyze}>{loading || "Run ATS scan"}</button></div></section>{error && <p className="error">{error}</p>}</div>}
    {result && <section className="dashboard"><div className="dashboard-head"><div><p className="eyebrow">ATS RESULTS</p><h2>{result.score}/100 match score</h2><p className="muted">Hybrid score: deterministic checks plus grounded relevance notes.</p></div><div className="row"><button className="button secondary" onClick={() => exportResume("pdf")}>Export tailored PDF</button><button className="button secondary" onClick={() => exportResume("docx")}>Export tailored DOCX</button><button className="button primary" disabled={!!loading} onClick={optimize}>{loading || "Optimize resume"}</button></div></div>{error && <p className="error export-error">{error}</p>}<div className="card"><div className="score">{result.score}<small>/100</small></div>{changes.length > 0 && <p className="muted">Tailored score: <b>{deterministicAnalysis(optimizedResume() || result.resume, jobText).score}/100</b> after {approved.size} approved change{approved.size === 1 ? "" : "s"}.</p>}<div className="metrics">{Object.entries(result.breakdown).map(([key, value]) => <div className="metric" key={key}><span className="muted">{key.replace(/([A-Z])/g, " $1")}</span><b>{value}</b></div>)}</div></div><div className="two-col"><div className="card"><h2>Keyword gaps</h2><table className="table"><thead><tr><th>Keyword</th><th>Status</th><th>Where</th></tr></thead><tbody>{result.keywords.map(k => <tr key={k.keyword}><td>{k.keyword}</td><td><span className={`pill ${k.present ? "yes" : "no"}`}>{k.present ? "Present" : "Gap"}</span></td><td>{k.where}</td></tr>)}</tbody></table></div><div className="card"><h2>Quality checks</h2>{result.formattingWarnings.map(w => <div className="warning" key={w}>{w}</div>)}{result.weakBullets.map(w => <div className="warning" key={w.bullet}><b>{w.reason}</b><br />{w.bullet}<br /><span className="muted">{w.suggestion}</span></div>)} </div></div>{changes.length > 0 && <div className="card"><div className="row"><h2>Optimization review</h2><span className="muted">{approved.size}/{changes.length} approved</span></div><div className="changes">{changes.map(c => <article key={c.id}><p className="eyebrow">{c.section}</p><div className="diff"><div><b>Original</b><br />{c.original}</div><div className="new"><b>Optimized</b><br />{c.optimized}<br /><small>{c.reason}</small></div></div><div className="row"><button className="button secondary" onClick={() => editChange(c)}>Edit</button><button className={`button ${approved.has(c.id) ? "secondary" : "primary"}`} onClick={() => toggleApproved(c.id)}>{approved.has(c.id) ? "Reject change" : "Accept change"}</button></div></article>)}</div></div>}{approved.size > 0 && <div className="card"><h2>Tailored resume preview</h2><p className="muted">Only approved changes are applied to this preview and exports.</p><pre className="preview-text">{JSON.stringify(optimizedResume(), null, 2)}</pre></div>}<button className="button secondary" onClick={() => { setResult(null); setChanges([]); setApproved(new Set()); }}>Start another scan</button></section>}</main>;
}
