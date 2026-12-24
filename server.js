import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.join(__dirname, 'public');
const dataDir = process.env.XIANGGUANG_DATA_DIR || path.join(__dirname, 'data');
const configFile = path.join(dataDir, 'config.json');
const voicesFile = path.join(dataDir, 'voices.json');
const port = Number(process.env.PORT || 5173);
const builtInVoices = [
  { id: 'mimo_default', name: 'MiMo 默认', note: '冰糖 / Mia · 默认音色', language: '中英', gender: '混合', type: 'builtin' },
  { id: '冰糖', name: '冰糖', note: '活泼少女', language: '中文', gender: '女声', type: 'builtin' },
  { id: '茉莉', name: '茉莉', note: '知性女声', language: '中文', gender: '女声', type: 'builtin' },
  { id: '苏打', name: '苏打', note: '阳光少年', language: '中文', gender: '男声', type: 'builtin' },
  { id: '白桦', name: '白桦', note: '成熟男声', language: '中文', gender: '男声', type: 'builtin' },
  { id: 'Mia', name: 'Mia', note: 'Lively girl', language: '英文', gender: '女声', type: 'builtin' },
  { id: 'Chloe', name: 'Chloe', note: 'Sweet dreamy', language: '英文', gender: '女声', type: 'builtin' },
  { id: 'Milo', name: 'Milo', note: 'Sunny boy', language: '英文', gender: '男声', type: 'builtin' },
  { id: 'Dean', name: 'Dean', note: 'Steady gentle', language: '英文', gender: '男声', type: 'builtin' }
];

async function ensureData() {
  await fs.mkdir(dataDir, { recursive: true });
  try { await fs.access(configFile); } catch { await fs.writeFile(configFile, JSON.stringify({ apiKey: '', baseUrl: 'https://api.xiaomimimo.com/v1', defaultModel: 'mimo-v2.5-tts' }, null, 2)); }
  try { await fs.access(voicesFile); } catch { await fs.writeFile(voicesFile, '[]'); }
}
async function readJson(file, fallback) { try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return fallback; } }
async function writeJson(file, value) { await fs.writeFile(file, JSON.stringify(value, null, 2), 'utf8'); }
function send(res, status, body, headers = {}) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers }); res.end(JSON.stringify(body)); }
function text(res, status, body, headers = {}) { res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', ...headers }); res.end(body); }
async function bodyOf(req) {
  const chunks = [];
  for await (const chunk of req) { chunks.push(chunk); if (Buffer.concat(chunks).length > 28 * 1024 * 1024) throw new Error('请求体超过 28MB'); }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}
function cleanUrl(base) { return String(base || 'https://api.xiaomimimo.com/v1').replace(/\/$/, ''); }
function normalizeCloneAudio(value) {
  const input = String(value || '');
  const match = input.match(/^data:([^;,]+);base64,(.*)$/s);
  if (!match) return input;
  const [, declaredMime, base64] = match;
  // Some browsers and older saved entries report a WAV container as audio/mpeg.
  // MiMo validates the data URI MIME type, so infer the container from its bytes.
  let mime = declaredMime;
  if (base64.startsWith('UklGR')) mime = 'audio/wav';
  else if (base64.startsWith('SUQz') || /^\/+[\w-]/.test(base64.slice(0, 2))) mime = 'audio/mpeg';
  if (mime === 'audio/mp3') mime = 'audio/mpeg';
  return `data:${mime};base64,${base64}`;
}
async function mimoRequest(payload) {
  const config = await readJson(configFile, {});
  if (!config.apiKey) throw new Error('还没有填写 MiMo API Key，请先打开设置');
  const response = await fetch(`${cleanUrl(config.baseUrl)}/chat/completions`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'api-key': config.apiKey, Authorization: `Bearer ${config.apiKey}` }, body: JSON.stringify(payload)
  });
  const raw = await response.text();
  let result; try { result = JSON.parse(raw); } catch { result = { error: { message: raw } }; }
  if (!response.ok) throw new Error(result?.error?.message || `MiMo 请求失败（${response.status}）`);
  const audio = result?.choices?.[0]?.message?.audio?.data;
  if (!audio) throw new Error('MiMo 没有返回音频数据，请检查模型和参数');
  return { audioDataUrl: `data:audio/wav;base64,${audio}`, raw: result };
}
function makePayload({ model = 'mimo-v2.5-tts', text: content, instruction = '', voice = 'mimo_default', format = 'wav', cloneAudio = '', optimize = true }) {
  const messages = [];
  if (model === 'mimo-v2.5-tts-voicedesign') messages.push({ role: 'user', content: instruction || '一位自然、清晰、亲切的中文播音员，声音温暖而有质感。' });
  else messages.push({ role: 'user', content: instruction || '自然、清晰、耐听，语气松弛。' });
  messages.push({ role: 'assistant', content: content || '' });
  const audio = { format };
  if (model === 'mimo-v2.5-tts') audio.voice = voice || 'mimo_default';
  if (model === 'mimo-v2.5-tts-voiceclone') audio.voice = cloneAudio;
  if (model === 'mimo-v2.5-tts-voicedesign') audio.optimize_text_preview = optimize;
  return { model, messages, audio };
}
async function generate(payload) {
  const next = { ...payload };
  // Keep the selected library ID as the voice by default. This also preserves
  // newly added MiMo preset IDs that are not yet in the local built-in list.
  if (next.voiceId) next.voice = next.voiceId;
  if (next.voiceId) {
    const custom = await readJson(voicesFile, []);
    const saved = [...builtInVoices, ...custom].find(v => v.id === next.voiceId);
    if (saved?.type === 'custom') {
      next.model = saved.model || next.model || 'mimo-v2.5-tts';
      if (next.model === 'mimo-v2.5-tts-voicedesign') next.instruction = next.instruction || saved.prompt || '';
      if (next.model === 'mimo-v2.5-tts-voiceclone') next.cloneAudio = next.cloneAudio || saved.sample || '';
    } else if (saved?.id) {
      next.model = 'mimo-v2.5-tts';
      next.voice = saved.id;
    }
  }
  if (next.model === 'mimo-v2.5-tts-voiceclone') next.cloneAudio = normalizeCloneAudio(next.cloneAudio);
  if (next.model === 'mimo-v2.5-tts-voiceclone' && !next.cloneAudio) throw new Error('克隆音色缺少音频样本，请重新上传或保存音色');
  return mimoRequest(makePayload(next));
}

function mcpResponse(id, result) { return { jsonrpc: '2.0', id, result }; }
function mcpError(id, code, message) { return { jsonrpc: '2.0', id, error: { code, message } }; }
async function handleMcp(req, res) {
  let input; try { input = await bodyOf(req); } catch (e) { return send(res, 400, { error: e.message }); }
  const { id = null, method, params = {} } = input;
  try {
    if (method === 'initialize') return send(res, 200, mcpResponse(id, { protocolVersion: '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'xiangguang-voice-station', version: '0.3.0' } }));
    if (method === 'notifications/initialized') return res.writeHead(202).end();
    if (method === 'tools/list') return send(res, 200, mcpResponse(id, { tools: [
      { name: 'synthesize_speech', description: '使用 MiMo 生成一段语音，返回可播放的 WAV data URL。', inputSchema: { type: 'object', properties: { text: { type: 'string' }, instruction: { type: 'string' }, voice: { type: 'string' }, model: { type: 'string' } }, required: ['text'] } },
      { name: 'list_voices', description: '列出内置和已保存的音色。', inputSchema: { type: 'object', properties: {} } },
      { name: 'save_voice', description: '保存一个音色设计或克隆音色，供工作站复用。', inputSchema: { type: 'object', properties: { name: { type: 'string' }, model: { type: 'string' }, prompt: { type: 'string' }, sample: { type: 'string' } }, required: ['name', 'model'] } },
      { name: 'render_dialogue', description: '按顺序批量生成多人对话，每个说话人可以有独立风格和音色。', inputSchema: { type: 'object', properties: { lines: { type: 'array' } }, required: ['lines'] } }
    ] }));
    if (method === 'tools/call') {
      const name = params.name; const args = params.arguments || {};
      if (name === 'list_voices') { const custom = await readJson(voicesFile, []); return send(res, 200, mcpResponse(id, { content: [{ type: 'text', text: JSON.stringify([...builtInVoices, ...custom]) }] })); }
      if (name === 'save_voice') { const custom = await readJson(voicesFile, []); const voice = { id: `custom_${Date.now()}`, type: 'custom', createdAt: new Date().toISOString(), ...args }; custom.push(voice); await writeJson(voicesFile, custom); return send(res, 200, mcpResponse(id, { content: [{ type: 'text', text: JSON.stringify(voice) }] })); }
      if (name === 'synthesize_speech') { const result = await generate(args); return send(res, 200, mcpResponse(id, { content: [{ type: 'text', text: JSON.stringify(result) }] })); }
      if (name === 'render_dialogue') { const items = []; for (const line of args.lines || []) items.push({ ...line, ...(await generate(line)) }); return send(res, 200, mcpResponse(id, { content: [{ type: 'text', text: JSON.stringify(items) }] })); }
      return send(res, 200, mcpError(id, -32601, `未知工具 ${name}`));
    }
    return send(res, 200, mcpError(id, -32601, `未知方法 ${method}`));
  } catch (e) { return send(res, 200, mcpError(id, -32000, e.message)); }
}

async function route(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname === '/mcp' && req.method === 'POST') return handleMcp(req, res);
  if (url.pathname.startsWith('/api/')) {
    if (url.pathname === '/api/config' && req.method === 'GET') { const c = await readJson(configFile, {}); return send(res, 200, { guideSeen: Boolean(c.guideSeen), apiKeySet: Boolean(c.apiKey), baseUrl: c.baseUrl, defaultModel: c.defaultModel }); }
    if (url.pathname === '/api/config' && req.method === 'PUT') { const incoming = await bodyOf(req); const current = await readJson(configFile, {}); const next = { ...current, baseUrl: cleanUrl(incoming.baseUrl || current.baseUrl), defaultModel: incoming.defaultModel || current.defaultModel }; if (incoming.guideSeen === true) next.guideSeen = true; if (typeof incoming.apiKey === 'string' && incoming.apiKey.trim()) next.apiKey = incoming.apiKey.trim(); await writeJson(configFile, next); return send(res, 200, { apiKeySet: Boolean(next.apiKey), baseUrl: next.baseUrl, defaultModel: next.defaultModel }); }
    if (url.pathname === '/api/voices' && req.method === 'GET') { return send(res, 200, [...builtInVoices, ...(await readJson(voicesFile, []))]); }
    if (url.pathname === '/api/voices' && req.method === 'POST') { const voice = { id: `custom_${Date.now()}`, type: 'custom', createdAt: new Date().toISOString(), ...(await bodyOf(req)) }; const list = await readJson(voicesFile, []); list.push(voice); await writeJson(voicesFile, list); return send(res, 201, voice); }
    if (url.pathname.startsWith('/api/voices/') && req.method === 'DELETE') { const id = decodeURIComponent(url.pathname.split('/').pop()); const list = (await readJson(voicesFile, [])).filter(v => v.id !== id); await writeJson(voicesFile, list); return send(res, 200, { ok: true }); }
    if (url.pathname === '/api/tts' && req.method === 'POST') { const result = await generate(await bodyOf(req)); return send(res, 200, result); }
    if (url.pathname === '/api/dialogue/render' && req.method === 'POST') { const { lines = [] } = await bodyOf(req); const items = []; for (const line of lines) { try { items.push({ ...line, ...(await generate(line)) }); } catch (e) { items.push({ ...line, error: e.message }); } } return send(res, 200, { items }); }
    return send(res, 404, { error: 'API 路由不存在' });
  }
  let filePath = url.pathname === '/' ? path.join(publicDir, 'index.html') : path.join(publicDir, url.pathname.replace(/^\//, ''));
  if (!filePath.startsWith(publicDir)) return text(res, 403, 'Forbidden');
  try { const content = await fs.readFile(filePath); const ext = path.extname(filePath); const type = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' }[ext] || 'application/octet-stream'; res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store, no-cache, must-revalidate' }); res.end(content); } catch { text(res, 404, 'Not found'); }
}

export async function startServer(requestedPort = port) {
  await ensureData();
  const server = http.createServer((req, res) => route(req, res).catch(e => send(res, 500, { error: e.message })));
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(requestedPort, '127.0.0.1', resolve); });
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  startServer().then(() => console.log(`真涨岛配音工作站已启动：http://127.0.0.1:${port}`)).catch(error => { console.error(error); process.exitCode = 1; });
}
