const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

loadEnvFile();

const PORT = Number(process.env.PORT || 3000);
const MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
const ROOT = __dirname;
const MAX_BODY = 2 * 1024 * 1024;
const MIME_TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };

function loadEnvFile() {
  const file = path.join(__dirname, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
      if (data.length > MAX_BODY) {
        reject(Object.assign(new Error('Request is too large.'), { status: 413 }));
        req.destroy();
      }
    });
    req.on('end', () => {
      try { resolve(JSON.parse(data || '{}')); } catch { reject(Object.assign(new Error('Invalid JSON request.'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

function validateInput(body) {
  if (typeof body.resume !== 'string' || body.resume.trim().length < 40) throw Object.assign(new Error('Resume text must be at least 40 characters.'), { status: 400 });
  if (typeof body.job !== 'string' || body.job.trim().length < 40) throw Object.assign(new Error('Job description must be at least 40 characters.'), { status: 400 });
}

async function callGroq(system, user) {
  if (!process.env.GROQ_API_KEY || process.env.GROQ_API_KEY.includes('replace_with')) {
    throw Object.assign(new Error('GROQ_API_KEY is not configured on the server.'), { status: 503, code: 'AI_NOT_CONFIGURED' });
  }
  const request = async (includeFormat, requestSystem = system, temperature = 0.1) => {
    const body = { model: MODEL, temperature, max_tokens: 4096, messages: [{ role: 'system', content: requestSystem }, { role: 'user', content: user }] };
    if (includeFormat) body.response_format = { type: 'json_object' };
    return fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify(body)
    });
  };
  const parseJson = content => {
    const text = Array.isArray(content)
      ? content.map(part => typeof part === 'string' ? part : part?.text || part?.content || '').join('')
      : typeof content === 'object' && content !== null ? content.text || content.content || '' : content;
    const cleaned = String(text || '').replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start < 0 || end <= start) throw new Error('Groq response did not contain a JSON object.');
    return JSON.parse(cleaned.slice(start, end + 1));
  };
  let response = await request(true);
  let payload = await response.json();
  if (response.status === 429) {
    const retrySeconds = Math.min(8, Math.max(1, Number(payload.error?.message?.match(/try again in ([\d.]+)s/i)?.[1] || 4)));
    await new Promise(resolve => setTimeout(resolve, retrySeconds * 1000));
    response = await request(true);
    payload = await response.json();
  }
  if (!response.ok && payload.error?.failed_generation) {
    const fallbackSystem = `${system}\n\nOutput one compact valid JSON object. Do not explain your answer. Do not use markdown or code fences.`;
    response = await request(false, fallbackSystem, 0);
    payload = await response.json();
  }
  if (!response.ok) throw Object.assign(new Error(payload.error?.message || 'Groq request failed.'), { status: 502, code: 'AI_PROVIDER_ERROR' });
  try {
    return parseJson(payload.choices?.[0]?.message?.content);
  } catch {
    const retrySystem = `${system}\n\nIMPORTANT: Return one valid JSON object only. No markdown, commentary, or code fences.`;
    response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({ model: MODEL, temperature: 0, max_tokens: 4096, messages: [{ role: 'system', content: retrySystem }, { role: 'user', content: user }] })
    });
    payload = await response.json();
    if (!response.ok) throw Object.assign(new Error(payload.error?.message || 'Groq request failed.'), { status: 502, code: 'AI_PROVIDER_ERROR' });
    try { return parseJson(payload.choices?.[0]?.message?.content); } catch (error) {
      console.error(`[${new Date().toISOString()}] AI_INVALID_OUTPUT ${error.message}; finish_reason=${payload.choices?.[0]?.finish_reason || 'unknown'}`);
      throw Object.assign(new Error('Groq returned invalid structured output after retry. Check the configured model and API key.'), { status: 502, code: 'AI_INVALID_OUTPUT' });
    }
  }
}

const ANALYSIS_SYSTEM = `You are a careful resume analyst. Compare the candidate resume to the job description.
Return JSON only with this exact shape:
{"score":0,"label":"Needs focus","breakdown":[{"name":"Relevant skills & keywords","value":0},{"name":"Experience alignment","value":0},{"name":"Achievements & impact","value":0},{"name":"Role-specific requirements","value":0},{"name":"Clarity & readability","value":0},{"name":"ATS-friendly structure","value":0}],"keywords":[{"term":"string","supported":true}],"resumeAudit":[{"label":"Structure","value":"string","tone":"good"}],"jdAudit":[{"label":"Target role","value":"string","tone":"good"}],"recommendations":[{"title":"string","body":"string"}]}
Use only evidence from the inputs. Scores are estimates from 0 to 100. Never invent candidate facts. Include missing JD terms only as unsupported suggestions.`;

const REWRITE_SYSTEM = `You rewrite only text that exists in the supplied resume. Return JSON only:
{"changes":[{"id":1,"type":"PROFESSIONAL SUMMARY","title":"string","original":"exact copied source text","revised":"grounded rewrite"}]}
Return exactly three changes: the opening professional summary, the first resume bullet beginning with •, and the second resume bullet beginning with •.
The "original" field must be copied character-for-character from the resume, without the bullet marker. The "revised" field must preserve every fact, employer, date, skill, responsibility, and metric from that original. Do not invent achievements, tools, numbers, or experience. Add job keywords only when the original or another supplied resume section supports them. Keep each revised value concise.`;

async function handleApi(req, res, pathname) {
  const body = await readJson(req);
  validateInput(body);
  if (pathname === '/api/analyze') {
    const result = await callGroq(ANALYSIS_SYSTEM, `RESUME:\n${body.resume}\n\nJOB DESCRIPTION:\n${body.job}`);
    return sendJson(res, 200, result);
  }
  if (pathname === '/api/rewrite') {
    const style = ['Concise', 'Achievement-focused', 'Leadership-oriented'].includes(body.style) ? body.style : 'Concise';
    const resumeForRewrite = body.resume.slice(0, 14000);
    const jobForRewrite = body.job.slice(0, 10000);
    const result = await callGroq(REWRITE_SYSTEM, `STYLE: ${style}\n\nRESUME:\n${resumeForRewrite}\n\nJOB DESCRIPTION:\n${jobForRewrite}`);
    return sendJson(res, 200, result);
  }
  return sendJson(res, 404, { error: 'API route not found.' });
}

function serveStatic(req, res, pathname) {
  const requested = pathname === '/' ? '/index.html' : pathname;
  const file = path.resolve(ROOT, `.${requested}`);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return sendJson(res, 404, { error: 'Not found.' });
  res.writeHead(200, { 'Content-Type': MIME_TYPES[path.extname(file)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (req.method === 'POST' && (url.pathname === '/api/analyze' || url.pathname === '/api/rewrite')) return await handleApi(req, res, url.pathname);
    if (req.method === 'GET') return serveStatic(req, res, url.pathname);
    return sendJson(res, 405, { error: 'Method not allowed.' });
  } catch (error) {
    console.error(`[${new Date().toISOString()}] ${error.code || 'REQUEST_ERROR'} ${error.message}`);
    return sendJson(res, error.status || 500, { error: error.message || 'Unexpected server error.', code: error.code || 'REQUEST_ERROR' });
  }
});

server.listen(PORT, () => console.log(`ResumeLift running at http://localhost:${PORT}`));
