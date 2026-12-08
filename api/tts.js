// POST /api/tts   body: { text }   ->   audio/wav
// Turns an assistant reply into a deep, gravelly spoken voice with Gemini text-to-speech, using the same GEMINI_API_KEY as chat.
// If this endpoint fails for any reason, the browser falls back to its built-in voice (see src/lib/voice.js).
import { cleanSpeechText, pcmToWav } from './_lib.js'

const VOICE = process.env.GEMINI_TTS_VOICE || 'Algenib' // a "gravelly" prebuilt voice; try Alnilam or Orus (firm) or Charon (deep) if you prefer
const STYLE = 'Speak in a soft, sweet, gentle voice of a kind young woman, slightly higher in pitch. Warm and cute, smiling as she talks, unhurried and friendly.'

// Tried in order. Gemini 3.8 TTS: verbatim text in parts[].text, style in parts[].speechMetadata, voice in speechConfig.voiceConfig.voice.
// The Flash-Lite TTS model is built for low latency (real-time voice agents), so it goes first; the full Flash TTS is the backup.
const ATTEMPTS = [...new Set([process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'])]
  .map((model) => ({ model, shape: 'new' }))

function buildBody(shape, text) {
  if (shape === 'new') {
    return {
      contents: [{ role: 'user', parts: [{ text, speechMetadata: { style: STYLE } }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice: VOICE } } },
    }
  }
  return {
    contents: [{ role: 'user', parts: [{ text: `${STYLE}\n\n${text}` }] }],
    generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } } },
  }
}

// Best-effort per-visitor limit (memory is per serverless instance), tighter than chat because audio costs more.
const WINDOW_MS = 60_000
const MAX_PER_WINDOW = 24 // each spoken answer uses up to 2 requests (see src/lib/voice.js)
const hits = new Map()
function limited(ip) {
  const now = Date.now()
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS)
  recent.push(now)
  hits.set(ip, recent)
  if (hits.size > 500) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k)
  return recent.length > MAX_PER_WINDOW
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const ip = String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim()
  if (limited(ip)) return res.status(429).json({ error: 'Too many requests' })

  const text = cleanSpeechText(req.body?.text)
  if (!text) return res.status(400).json({ error: 'No text' })
  if (!process.env.GEMINI_API_KEY) return res.status(500).json({ error: 'Voice is not configured' })

  try {
    for (const { model, shape } of ATTEMPTS) {
      let r
      try {
        r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
          body: JSON.stringify(buildBody(shape, text)),
          signal: AbortSignal.timeout(9000), // do not leave the visitor waiting on a stuck request
        })
      } catch (err) { console.error('Gemini TTS request failed or timed out:', model, err?.name || err); continue }
      if (!r.ok) {
        console.error('Gemini TTS error:', model, r.status, (await r.text()).slice(0, 300)) // server log only
        if (r.status === 401 || r.status === 403) break // bad key or no access: other models will not help
        continue
      }
      const data = await r.json()
      const parts = data.candidates?.[0]?.content?.parts || []
      const inline = parts.map((p) => p.inlineData || p.inline_data).find(Boolean)
      if (!inline?.data) { console.error('Gemini TTS: no audio in response from', model); continue }
      const bytes = Buffer.from(inline.data, 'base64')
      const mime = inline.mimeType || inline.mime_type || ''
      const wav = bytes.subarray(0, 4).toString('ascii') === 'RIFF' ? bytes : pcmToWav(bytes, Number(/rate=(\d+)/.exec(mime)?.[1]) || 24000)
      res.setHeader('Content-Type', 'audio/wav')
      res.setHeader('Content-Length', String(wav.length))
      res.setHeader('Cache-Control', 'no-store')
      return res.status(200).end(wav)
    }
    return res.status(502).json({ error: 'Upstream error' })
  } catch (err) {
    console.error('TTS API error:', err)
    return res.status(500).json({ error: 'Server error' })
  }
}
