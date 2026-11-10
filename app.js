const state = {
  screen: 'landing',
  resume: '',
  job: '',
  fileName: '',
  style: 'Concise',
  changes: [],
  approved: new Set(),
  sample: {
    resume: `MAYA PATEL
maya.patel@email.com | San Francisco, CA | linkedin.com/in/mayapatel

PRODUCT DESIGNER
Product designer with 5+ years of experience creating simple, useful digital products for growing teams. Strong collaborator across product, engineering, and research.

EXPERIENCE
Product Designer | Northstar Labs | 2021 – Present
• Led end-to-end design for a B2B workflow product used by operations teams.
• Partnered with product and engineering to ship a redesigned onboarding experience.
• Conducted user interviews and usability tests to uncover friction and prioritize improvements.

UX Designer | Brightline Studio | 2019 – 2021
• Designed responsive web experiences for early-stage technology companies.
• Created prototypes and presented design concepts to clients and stakeholders.

SKILLS
Figma, FigJam, user research, prototyping, interaction design, design systems, usability testing, HTML/CSS

EDUCATION
BFA, Interaction Design | California College of the Arts`,
    job: `Senior Product Designer
We are looking for a Senior Product Designer to shape intuitive experiences for our B2B platform. You will work closely with product managers and engineers from discovery through delivery.

Responsibilities:
• Lead end-to-end product design, from research and ideation to high-fidelity prototypes and launch.
• Translate complex workflows into simple, accessible user experiences.
• Partner with cross-functional teams and communicate design decisions to stakeholders.
• Use qualitative and quantitative insights to identify opportunities and measure impact.
• Contribute to our evolving design system and mentor other designers.

Requirements:
• 5+ years of product design experience, ideally in B2B SaaS.
• Strong portfolio showing interaction design, prototyping, and shipped work.
• Excellent communication and collaboration skills.
• Experience with Figma, user research, usability testing, and design systems.`
  }
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
function showToast(message) { const toast = $('#toast'); toast.textContent = message; toast.classList.add('show'); setTimeout(() => toast.classList.remove('show'), 2800); }
function go(screen) { $$('.screen').forEach(el => el.classList.toggle('active', el.id === screen)); state.screen = screen; window.scrollTo({ top: 0, behavior: 'smooth' }); updateSteps(screen); }
function updateSteps(screen) { const step = screen === 'workspace' ? 1 : screen === 'analysis' ? 3 : screen === 'tailor' ? 3 : screen === 'final' ? 4 : 1; $$('.step').forEach(el => el.classList.toggle('active', Number(el.dataset.step) <= step)); }
function loadSample() { $('#resume-text').value = state.sample.resume; $('#job-text').value = state.sample.job; $('#target-title').value = 'Senior Product Designer'; $('#target-company').value = 'Northstar'; $('#file-status').hidden = true; showToast('Sample resume and job description loaded'); }
function validateInput() { const message = $('#input-validation'); if (!$('#resume-text').value.trim() && !state.fileName) { message.textContent = 'Add your resume text or upload a file to continue.'; return false; } if (!$('#job-text').value.trim()) { message.textContent = 'Paste a job description to continue.'; return false; } message.textContent = ''; return true; }
async function analyze() {
  if (!validateInput()) return;
  state.resume = $('#resume-text').value.trim() || `Resume file: ${state.fileName}\n\nPlease review the uploaded file and paste its text for accurate analysis.`;
  state.job = $('#job-text').value.trim();
  const button = $('#analyze-button'); button.disabled = true; button.innerHTML = 'Analyzing resume & JD <span>…</span>';
  try {
    const result = await apiRequest('/api/analyze', { resume: state.resume, job: state.job });
    renderServerAnalysis(result); go('analysis');
  } catch (error) {
    $('#input-validation').textContent = error.message;
    showToast('Analysis could not be completed');
  } finally { button.disabled = false; button.innerHTML = 'Analyze resume <span>→</span>'; }
}
async function apiRequest(url, body) {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || 'The server could not complete this request.');
  return payload;
}
function renderServerAnalysis(result) {
  $('#score-value').textContent = Number(result.score) || 0;
  $('#score-label').textContent = result.label || 'Needs focus';
  $('#score-keyword-count').textContent = `${(result.keywords || []).filter(item => item.supported).length} matched job signals`;
  $('#breakdown-list').innerHTML = (result.breakdown || []).map(item => `<div class="breakdown-row"><span>${escapeHtml(item.name)}</span><div class="bar"><i style="width:${Math.max(0, Math.min(100, Number(item.value) || 0))}%"></i></div><b>${Number(item.value) || 0}%</b></div>`).join('');
  $('#resume-audit').innerHTML = (result.resumeAudit || []).map(item => auditRow(escapeHtml(item.label), escapeHtml(item.value), item.tone === 'good' ? 'good' : 'warn')).join('');
  $('#jd-audit').innerHTML = (result.jdAudit || []).map(item => auditRow(escapeHtml(item.label), escapeHtml(item.value), item.tone === 'good' ? 'good' : 'warn')).join('');
  $('#resume-quality').textContent = 'AI reviewed'; $('#jd-quality').textContent = 'AI reviewed';
  $('#keyword-list').innerHTML = (result.keywords || []).map(item => `<span class="keyword ${item.supported ? 'supported' : ''}">${escapeHtml(item.term)}</span>`).join(' ');
  const missing = (result.keywords || []).filter(item => !item.supported).slice(0, 5);
  $('#keyword-suggestions').innerHTML = missing.length ? `<p class="suggestion-heading">Suggested places to add relevant terms</p>${missing.map(item => `<div class="keyword-suggestion"><strong>${escapeHtml(item.term)}</strong><span>Add only if your experience supports it.</span></div>`).join('')}` : '<p class="suggestion-heading success-text">Your resume supports the main detected terms.</p>';
  $('#recommendation-list').innerHTML = (result.recommendations || []).map((item, index) => `<div class="recommendation"><span class="rec-number">0${index + 1}</span><div><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.body)}</p></div></div>`).join('');
}
function keywordData() {
  const phraseBank = ['product design','software development','project management','user research','market research','data analysis','data visualization','stakeholder management','cross-functional','customer experience','business strategy','problem solving','communication','leadership','collaboration','python','javascript','typescript','react','sql','aws','figma','agile','scrum','accessibility','design systems','machine learning','salesforce','financial modeling','quality assurance','documentation','high-fidelity prototypes'];
  const job = state.job.toLowerCase();
  const lower = state.resume.toLowerCase();
  const found = phraseBank.filter(term => job.includes(term)).map(term => ({ term, supported: lower.includes(term) }));
  const titleWords = (state.job.split('\n')[0] || '').toLowerCase().split(/\s+/).filter(word => word.length > 3 && !['senior','junior','lead','level','role'].includes(word));
  titleWords.forEach(term => { if (!found.some(item => item.term === term)) found.unshift({ term, supported: lower.includes(term) }); });
  return found.slice(0, 14);
}
function renderAnalysis() {
  const data = keywordData(); const supported = data.filter(x => x.supported).length;
  const score = Math.max(42, Math.min(94, 58 + supported * 4 + Math.min(12, (state.resume.match(/20\d\d/g) || []).length * 2)));
  $('#score-value').textContent = score; $('#score-keyword-count').textContent = `${supported} of ${data.length} job signals found`;
  $('#score-label').textContent = score > 82 ? 'Strong foundation' : score > 65 ? 'Good starting point' : 'Needs focus';
  $('#keyword-list').innerHTML = data.map(x => `<span class="keyword ${x.supported ? 'supported' : ''}">${x.term}</span>`).join(' ');
  const sections = ['summary', 'experience', 'skills', 'education', 'projects', 'certifications'];
  const sectionCount = sections.filter(section => new RegExp(`\\b${section}\\b`, 'i').test(state.resume)).length;
  const bullets = (state.resume.match(/^[\s]*[•*-]\s+/gm) || []).length;
  const metrics = (state.resume.match(/\b\d+(?:\.\d+)?(?:%|\+|x|k|m)?\b|\$\d+/gi) || []).length;
  const contact = /[\w.+-]+@[\w-]+\.[\w.-]+/.test(state.resume) || /\b(?:linkedin|github)\.com/i.test(state.resume);
  const jobLines = state.job.split(/\n/).map(line => line.trim()).filter(Boolean);
  const responsibilityCount = state.job.split(/[•*-]\s+/).filter(line => line.length > 25).length;
  const requirementWords = ['requirements', 'qualifications', 'must have', 'you have', 'experience with'].filter(term => state.job.toLowerCase().includes(term)).length;
  const title = jobLines[0] || 'Target role';
  $('#resume-audit').innerHTML = auditRow('Structure', `${sectionCount} of 6 standard sections detected`, sectionCount >= 4 ? 'good' : 'warn') + auditRow('Evidence', `${bullets} bullets and ${metrics} measurable detail${metrics === 1 ? '' : 's'} found`, metrics ? 'good' : 'warn') + auditRow('Contact details', contact ? 'Contact or profile link detected' : 'Add email or profile link', contact ? 'good' : 'warn');
  $('#jd-audit').innerHTML = auditRow('Target role', escapeHtml(title), 'good') + auditRow('Responsibilities', `${Math.max(1, responsibilityCount)} responsibility signals found`, responsibilityCount >= 3 ? 'good' : 'warn') + auditRow('Requirements', `${requirementWords || 1} requirement groups found`, requirementWords ? 'good' : 'warn');
  $('#resume-quality').textContent = sectionCount >= 4 && metrics ? 'Good foundation' : 'Needs detail';
  $('#jd-quality').textContent = responsibilityCount >= 3 ? 'Clear target' : 'Add more detail';
  const missingTerms = data.filter(x => !x.supported).slice(0, 5);
  $('#keyword-suggestions').innerHTML = missingTerms.length ? `<p class="suggestion-heading">Suggested places to add relevant terms</p>${missingTerms.map(x => `<div class="keyword-suggestion"><strong>${x.term}</strong><span>Consider adding this to a matching skill, project, or experience bullet if accurate.</span></div>`).join('')}` : '<p class="suggestion-heading success-text">Your resume already supports the main detected terms.</p>';
  const categories = [['Relevant skills & keywords', score],['Experience alignment', Math.max(35, score - 3)],['Achievements & impact', state.resume.match(/\d+%|\$\d+|\d+\+/g) ? 78 : 56],['Role-specific requirements', Math.max(35, score - 7)],['Clarity & readability', state.resume.length > 300 ? 84 : 62],['ATS-friendly structure', /experience|skills|education/i.test(state.resume) ? 88 : 54]];
  $('#breakdown-list').innerHTML = categories.map(([name, value]) => `<div class="breakdown-row"><span>${name}</span><div class="bar"><i style="width:${value}%"></i></div><b>${value}%</b></div>`).join('');
  const missing = data.filter(x => !x.supported).slice(0, 3).map(x => x.term).join(', ') || 'No major keyword gaps detected';
  const recs = [['Make impact measurable', 'Add outcomes to experience bullets where you have the detail available.'], ['Mirror the job language', `Consider relevant missing terms such as ${missing}, but only when they accurately describe your work.`], ['Strengthen the clearest match', 'Bring the experience and skills most directly connected to this job closer to the top of your resume.']];
  $('#recommendation-list').innerHTML = recs.map((r, i) => `<div class="recommendation"><span class="rec-number">0${i + 1}</span><div><strong>${r[0]}</strong><p>${r[1]}</p></div></div>`).join('');
}
function auditRow(label, value, tone) { return `<div class="audit-row"><span class="audit-icon ${tone}">${tone === 'good' ? '✓' : '!'}</span><div><strong>${label}</strong><p>${value}</p></div></div>`; }
function rewriteText(text) {
  let revised = text.replace(/\s+/g, ' ').trim().replace(/^I\s+/i, '');
  revised = revised.replace(/\bhelped\b/gi, 'supported').replace(/\bworked with\b/gi, 'partnered with').replace(/\bresponsible for\b/gi, 'managed');
  revised = revised.replace(/creating simple, useful digital products/gi, 'creating practical digital products').replace(/led end-to-end design/gi, 'led end-to-end product design');
  if (state.style === 'Concise') revised = revised.replace(/\b(in order to|successfully|various|multiple)\b/gi, '').replace(/\s{2,}/g, ' ').trim();
  if (state.style === 'Achievement-focused' && !/^(led|owned|delivered|created|improved|increased|reduced|built|launched|partnered)/i.test(revised)) revised = `Delivered: ${revised}`;
  if (state.style === 'Leadership-oriented' && !/^(led|owned|managed|directed|partnered)/i.test(revised)) revised = `Led ${revised.charAt(0).toLowerCase()}${revised.slice(1)}`;
  return revised.charAt(0).toUpperCase() + revised.slice(1);
}
function rewriteWithJobContext(text, kind) {
  let revised = rewriteText(text);
  const supportedTerms = keywordData().filter(item => item.supported).map(item => item.term).map(term => term === 'figma' ? 'Figma' : term);
  const usableTerms = supportedTerms.filter(term => !revised.toLowerCase().includes(term)).slice(0, 2);
  if (kind === 'summary' && usableTerms.length) {
    revised = `${revised.replace(/[.]$/, '')}, with experience in ${usableTerms.join(' and ')}.`;
  }
  if (kind === 'bullet' && usableTerms.length && !/[.!?]$/.test(revised)) revised += '.';
  if (kind === 'bullet' && state.style === 'Achievement-focused' && !/\bimpact|outcome|result|improv|increas|reduc/i.test(revised)) {
    revised = `${revised.replace(/[.]$/, '')}, creating clearer outcomes for the team.`;
  }
  return revised;
}
function buildChanges() {
  const resume = state.resume; const bullets = resume.split('\n').filter(line => line.trim().startsWith('•')).map(line => line.replace(/^•\s*/, ''));
  const first = bullets[0] || 'Led work on a digital product.'; const second = bullets[1] || 'Partnered with cross-functional teams to deliver product improvements.'; const summary = extractSummary(resume);
  state.changes = [{ id: 1, type: 'PROFESSIONAL SUMMARY', title: 'Make your opening more direct', original: summary, revised: rewriteWithJobContext(summary, 'summary') }, { id: 2, type: 'EXPERIENCE · SELECTED BULLET', title: 'Clarify ownership and action', original: first, revised: rewriteWithJobContext(first, 'bullet') }, { id: 3, type: 'EXPERIENCE · SELECTED BULLET', title: 'Lead with collaboration', original: second, revised: rewriteWithJobContext(second, 'bullet') }];
  state.approved = new Set(); renderChanges();
}
async function generateRewrites() {
  const status = $('#ai-status'); const button = document.querySelector('[data-action="generate-rewrites"]');
  if (status) status.innerHTML = '<span>●</span> Connecting to secure AI service…';
  if (button) { button.disabled = true; button.textContent = 'Generating suggestions…'; }
  try {
    const result = await apiRequest('/api/rewrite', { resume: state.resume, job: state.job, style: state.style });
    if (!Array.isArray(result.changes) || result.changes.length === 0) throw new Error('The AI service returned no reviewable changes.');
    const sources = getRewriteSources();
    const changes = result.changes.slice(0, 3).map((change, index) => ({
      ...change,
      id: index + 1,
      type: sources[index].type,
      original: sources[index].original,
      revised: normalizeRewrite(change.revised, sources[index].original)
    }));
    if (changes.length !== 3 || changes.some(change => !change.revised)) throw new Error('The AI service returned incomplete resume changes.');
    state.changes = changes;
    state.approved = new Set(); renderChanges();
    if (status) status.innerHTML = '<span>✓</span> AI suggestions generated from your resume and JD';
    showToast('AI rewrite suggestions generated');
  } catch (error) {
    if (status) status.innerHTML = `<span>!</span> ${escapeHtml(error.message)}`;
    showToast('AI rewrite could not be completed');
  } finally { if (button) { button.disabled = false; button.textContent = '↻ Generate AI suggestions'; } }
}
function getRewriteSources() {
  const lines = state.resume.split('\n');
  const bullets = lines.filter(line => line.trim().startsWith('•')).map(line => line.trim().replace(/^•\s*/, ''));
  return [
    { type: 'PROFESSIONAL SUMMARY', original: extractSummary(state.resume) },
    { type: 'EXPERIENCE · SELECTED BULLET', original: bullets[0] || '' },
    { type: 'EXPERIENCE · SELECTED BULLET', original: bullets[1] || '' }
  ];
}
function normalizeRewrite(revised, original) {
  const value = typeof revised === 'string' ? revised.replace(/\s+/g, ' ').trim() : '';
  if (!value || !original || value.length < 20) return original;
  const unsupportedNumbers = (value.match(/\b\d+(?:\.\d+)?(?:%|\+|x|k|m)?\b|\$\d+/gi) || []).filter(number => !original.includes(number));
  return unsupportedNumbers.length ? original : value;
}
function extractSummary(text) { const lines = text.split('\n'); const index = lines.findIndex(line => line.trim().toUpperCase() === 'EXPERIENCE'); const candidates = lines.slice(0, index > 2 ? index : 8).filter(line => { const value = line.trim(); return value.length > 55 && !value.includes('@') && value !== value.toUpperCase(); }); return candidates[0] || 'Product designer with experience creating useful digital products for growing teams.'; }
function renderChanges() { $('#change-count').textContent = state.changes.length; $('#approved-count').textContent = state.approved.size; $('#change-list').innerHTML = state.changes.map(change => `<article class="change-card ${state.approved.has(change.id) ? 'approved' : ''}" data-change="${change.id}"><div class="change-top"><span class="change-type">${change.type}</span><span class="change-state">${state.approved.has(change.id) ? '✓ Approved' : 'Needs review'}</span></div><h3>${change.title}</h3><div class="compare"><div class="original"><label>Original</label>${escapeHtml(change.original)}</div><div class="revised"><label>Suggested · ${state.style}</label><div class="revised-content">${escapeHtml(change.revised)}</div></div></div><div class="change-actions">${state.approved.has(change.id) ? '<button class="mini-button" data-change-action="reject">Reject</button>' : '<button class="mini-button" data-change-action="edit">Edit</button><button class="mini-button accept" data-change-action="accept">Accept change</button>'}</div></article>`).join(''); }
function escapeHtml(text) { return text.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c])); }
function approve(id) { state.approved.add(id); renderChanges(); showToast('Change approved'); }
function editChange(card, id) { const change = state.changes.find(item => item.id === id); const content = card.querySelector('.revised-content'); content.innerHTML = `<textarea class="edit-area">${escapeHtml(change.revised)}</textarea>`; card.querySelector('.change-actions').innerHTML = '<button class="mini-button" data-change-action="cancel-edit">Cancel</button><button class="mini-button accept" data-change-action="save-edit">Save & approve</button>'; }
function preview() { if (!state.approved.size) { showToast('Review and approve at least one change first'); return; } renderPreview(); go('final'); }
function renderPreview() {
  const lines = state.resume.split('\n');
  const name = lines[0] || 'Your Name';
  const contact = lines.find(line => line.includes('@')) || 'Your contact details';
  const summaryChange = state.changes.find(x => x.id === 1);
  const summary = state.approved.has(1) && summaryChange ? summaryChange.revised : extractSummary(state.resume);
  const expStart = Math.max(0, lines.findIndex(x => x.toUpperCase() === 'EXPERIENCE'));
  const skillsIndex = lines.findIndex(x => x.toUpperCase() === 'SKILLS');
  const experience = lines.slice(expStart, skillsIndex > expStart ? skillsIndex : lines.length).filter(x => x.trim());
  const sourceBullets = experience.filter(x => x.trim().startsWith('•')).map(x => x.trim().replace(/^•\s*/, ''));
  const renderedBullets = sourceBullets.map((bullet, index) => {
    const change = state.changes.find(x => x.id === index + 2);
    return `<li>${escapeHtml(state.approved.has(index + 2) && change ? change.revised : bullet)}</li>`;
  }).join('');
  const expTitle = experience.find(x => x.includes('|')) || 'Product Designer | Experience';
  const role = expTitle.split('|')[0].trim();
  const company = expTitle.split('|').slice(1).join('|').trim();
  const skills = skillsIndex >= 0 ? lines[skillsIndex + 1] : 'Add your skills';
  const eduIndex = lines.findIndex(x => x.toUpperCase() === 'EDUCATION');
  const education = eduIndex >= 0 ? lines.slice(eduIndex + 1).find(x => x.trim()) : '';
  $('#resume-preview').innerHTML = `<h1>${escapeHtml(name)}</h1><div class="contact">${escapeHtml(contact)}</div><h2>Professional summary</h2><p>${escapeHtml(summary)}</p><h2>Experience</h2><p class="role">${escapeHtml(role)}<span class="date">${escapeHtml((expTitle.match(/20\\d\\d\\s*[–-]\\s*(?:Present|20\\d\\d)/) || [''])[0])}</span></p><p class="company">${escapeHtml(company)}</p><ul>${renderedBullets}</ul><h2>Skills</h2><p class="skill-line">${escapeHtml(skills)}</p>${education ? `<h2>Education</h2><p>${escapeHtml(education)}</p>` : ''}`;
}
function pdfEscape(text) { return text.replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)').replace(/[^\x20-\x7E]/g,''); }
function downloadPdf() { if (!$('#confirm-details').checked) { showToast('Please confirm you reviewed your contact details'); return; } const lines = $('#resume-preview').innerText.split('\n').map(x => x.trim()).filter(Boolean); const content = ['BT','/F1 22 Tf','50 760 Td',`(${pdfEscape(lines[0] || 'Resume')}) Tj`,'/F1 9 Tf','0 -18 Td',`(${pdfEscape(lines[1] || '')}) Tj`,'/F1 12 Tf','0 -35 Td']; lines.slice(2).forEach(line => { content.push(`(${pdfEscape(line)}) Tj`, '0 -17 Td'); }); content.push('ET'); const stream = content.join('\n'); const objects = [`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj`,`2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj`,`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj`,`4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj`,`5 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj`]; let pdf = '%PDF-1.4\n'; const offsets = [0]; objects.forEach(obj => { offsets.push(pdf.length); pdf += obj + '\n'; }); const xref = pdf.length; pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`; offsets.slice(1).forEach(offset => { pdf += `${String(offset).padStart(10,'0')} 00000 n \n`; }); pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`; const blob = new Blob([pdf], { type: 'application/pdf' }); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'resumelift-tailored-resume.pdf'; link.click(); URL.revokeObjectURL(link.href); showToast('Your tailored PDF is ready'); }

document.addEventListener('click', event => { const action = event.target.closest('[data-action]')?.dataset.action; if (action === 'start') go('workspace'); if (action === 'home') { event.preventDefault(); go('landing'); } if (action === 'sample') { go('workspace'); loadSample(); } if (action === 'sample-job') { $('#job-text').value = state.sample.job; showToast('Sample job description added'); } if (action === 'reset') { state.resume = ''; state.job = ''; state.fileName = ''; $('#resume-text').value = ''; $('#job-text').value = ''; $('#file-status').hidden = true; go('landing'); } if (action === 'clear-resume') { $('#resume-text').value = ''; state.fileName = ''; $('#file-status').hidden = true; } if (action === 'toggle-details') { const field = $('#details-fields'); field.hidden = !field.hidden; event.target.closest('.disclosure').setAttribute('aria-expanded', String(!field.hidden)); } if (action === 'analyze') analyze(); if (action === 'back-input') go('workspace'); if (action === 'tailor') { buildChanges(); go('tailor'); generateRewrites(); } if (action === 'generate-rewrites') generateRewrites(); if (action === 'back-analysis') go('analysis'); if (action === 'preview') preview(); if (action === 'edit-final') go('tailor'); if (action === 'download-pdf') downloadPdf(); const style = event.target.closest('.style-option'); if (style) { state.style = style.dataset.style; $$('.style-option').forEach(x => x.classList.toggle('active', x === style)); if (state.changes.length) generateRewrites(); } const changeAction = event.target.closest('[data-change-action]')?.dataset.changeAction; if (changeAction) { const card = event.target.closest('.change-card'); const id = Number(card.dataset.change); if (changeAction === 'accept') approve(id); if (changeAction === 'reject') { state.approved.delete(id); renderChanges(); showToast('Change rejected'); } if (changeAction === 'edit') editChange(card, id); if (changeAction === 'cancel-edit') renderChanges(); if (changeAction === 'save-edit') { const change = state.changes.find(x => x.id === id); change.revised = card.querySelector('.edit-area').value.trim() || change.revised; approve(id); } } });
$('#resume-file').addEventListener('change', event => { const file = event.target.files[0]; if (!file) return; state.fileName = file.name; $('#file-status').hidden = false; $('#file-status').textContent = `${file.name} selected. For accurate demo analysis, paste the resume text below.`; if (file.type === 'text/plain' || file.name.endsWith('.txt')) { const reader = new FileReader(); reader.onload = () => { $('#resume-text').value = reader.result; $('#file-status').textContent = `${file.name} loaded`; }; reader.readAsText(file); } });
