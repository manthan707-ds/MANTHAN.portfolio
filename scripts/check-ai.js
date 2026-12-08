// Run: npm run check:ai
// Reads .env, then tests your Gemini key against the chat model chain and the voice model. Never prints the key.
import fs from 'node:fs'

try {
  for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line)
    if (m && !line.trim().startsWith('#') && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '')
  }
} catch { console.log('No .env file found in this folder. Copy .env.example to .env first.'); process.exit(1) }

const key = process.env.GEMINI_API_KEY
if (!key || key === 'your_key_here' || key.startsWith('PASTE')) { console.log('GEMINI_API_KEY is empty. Put your key in .env.'); process.exit(1) }
console.log(`Key found (${key.slice(0, 3)}..., ${key.length} characters).\n`)

const base = 'https://generativelanguage.googleapis.com/v1beta/models/'
const headers = { 'Content-Type': 'application/json', 'x-goog-api-key': key }
const hint = (s) => s === 400 || s === 401 ? 'key rejected: create a new one in AI Studio' : s === 403 ? 'no access to this model with this key/project' : s === 404 ? 'model not available' : s === 429 ? 'rate limit or free quota reached' : ''

async function chat(model) {
  const r = await fetch(`${base}${model}:generateContent`, { method: 'POST', headers, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Say hi in five words.' }] }], generationConfig: { maxOutputTokens: 50, thinkingConfig: { thinkingLevel: 'low' } } }) })
  const d = await r.json().catch(() => ({}))
  if (r.ok) return console.log(`OK    ${model}: ${d.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim()}`) || true
  console.log(`FAIL  ${model}: HTTP ${r.status} ${hint(r.status)} | ${(d.error?.message || '').slice(0, 140)}`)
  return false
}

const chatModels = [process.env.GEMINI_MODEL || 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite']
let chatOk = false
for (const m of [...new Set(chatModels)]) if (await chat(m)) { chatOk = true; break }

const tts = process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts'
const tr = await fetch(`${base}${tts}:generateContent`, { method: 'POST', headers, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Hello there.' }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice: process.env.GEMINI_TTS_VOICE || 'Algenib' } } } }) })
const td = await tr.json().catch(() => ({}))
const hasAudio = !!td.candidates?.[0]?.content?.parts?.some((p) => (p.inlineData || p.inline_data)?.data)
console.log(tr.ok && hasAudio ? `OK    voice ${tts}` : `FAIL  voice ${tts}: HTTP ${tr.status} ${hint(tr.status)} | ${(td.error?.message || 'no audio returned').slice(0, 140)} (the site falls back to the browser voice)`)
console.log(chatOk ? '\nChat works. Start the site with: npm run dev' : '\nChat is not working yet. Fix the FAIL lines above first.')
