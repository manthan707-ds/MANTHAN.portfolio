// Spoken replies for the assistant.
// 1. Best: /api/tts (Gemini text-to-speech, a deep gravelly voice) played through an <audio> element.
// 2. Fallback: the browser's built-in voice, tuned low and slow. Used if /api/tts fails or is not deployed.
// Not a clone of any real person's voice.

const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null

export const voiceSupported = !!synth || (typeof Audio !== 'undefined')

const PITCH = 1.45  // 0 to 2, higher is cuter (some network voices ignore pitch)
const RATE = 1.0    // 0.1 to 10, 1 is normal

// Soft female English voices first. Local voices come before Google network voices, which ignore pitch.
const PREFERRED = [
  /microsoft (aria|jenny|zira|heera|neerja|sonia|libby)/i,
  /\b(samantha|karen|tessa|moira|serena|fiona|victoria)\b/i,
  /google uk english female/i,
  /\bfemale\b/i,
]
const AVOID = /\bmale\b(?<!female)|david|mark|guy|ryan|george|james|prabhat|ravi|daniel|arthur|alex|fred|oliver|rishi/i

function pickVoice() {
  if (!synth) return null
  const en = synth.getVoices().filter((v) => /^en([-_]|$)/i.test(v.lang) && !AVOID.test(v.name))
  for (const re of PREFERRED) {
    const hit = en.find((v) => re.test(v.name))
    if (hit) return hit
  }
  return en[0] || null
}

// Voices load asynchronously in Chrome; touching getVoices() early lets the list fill in.
if (synth) {
  synth.getVoices()
  synth.addEventListener?.('voiceschanged', () => synth.getVoices())
}

// Remove things that sound bad read aloud: links, email addresses, markdown marks.
export function speakable(text) {
  return String(text || '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\S+@\S+\.\S+/g, 'the email on the contact page')
    .replace(/[*_`#>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

// The UI listens to this so the ring can glow while the assistant speaks.
const listeners = new Set()
let speaking = false
function setSpeaking(v) { if (speaking === v) return; speaking = v; listeners.forEach((f) => f(v)) }
export function onSpeaking(fn) { listeners.add(fn); return () => listeners.delete(fn) }
let nextPending = false  // true while a second chunk of the same reply is queued (keeps the ring glowing between chunks)
let activeUrl = null        // the reply audio currently loaded (the silent unlock clip must not count as speaking)

let player = null           // one shared <audio>: once a tap has unlocked it, later replies may play from async code
let token = 0               // bumps on every speak/stop so a slow request cannot talk over a newer one
let failures = 0            // after two failures in a row, skip /api/tts for the rest of the visit
const cache = new Map()     // reply text -> blob URL, so replaying the same line costs nothing

const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='

export function stop() {
  token++
  nextPending = false
  setSpeaking(false)
  if (player) { player.pause(); player.removeAttribute('src') }
  if (synth) synth.cancel()
}

// Call from a click. iOS and some browsers only allow sound after a tap, so this unlocks later replies.
export function unlock() {
  if (typeof Audio !== 'undefined') {
    if (!player) {
      player = new Audio()
      player.onplaying = () => { if (player.src === activeUrl) setSpeaking(true) }
      player.onended = () => { if (!nextPending) setSpeaking(false) }
      player.onpause = () => { if (!nextPending) setSpeaking(false) }
    }
    activeUrl = null
    player.src = SILENT_WAV
    player.play().catch(() => {})
  }
  if (synth) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u) }
}

function speakInBrowser(clean, mine) {
  if (!synth) return
  synth.cancel()
  const voice = pickVoice()
  // Short chunks: Chrome silently cuts off long utterances after about 15 seconds.
  const pieces = (clean.match(/[^.!?]+[.!?]*/g) || [clean]).map((x) => x.trim()).filter(Boolean)
  pieces.forEach((piece, i) => {
    const u = new SpeechSynthesisUtterance(piece)
    if (voice) { u.voice = voice; u.lang = voice.lang } else u.lang = 'en-US'
    u.pitch = PITCH
    u.rate = RATE
    u.volume = 1
    if (i === 0) u.onstart = () => { if (mine === token) setSpeaking(true) }
    if (i === pieces.length - 1) u.onend = u.onerror = () => { if (mine === token) setSpeaking(false) }
    synth.speak(u)
  })
}

// Fetch (or reuse) the audio for one piece of text.
async function audioFor(clean) {
  let url = cache.get(clean)
  if (!url) {
    const res = await fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: clean }) })
    if (!res.ok) throw new Error('tts ' + res.status)
    url = URL.createObjectURL(await res.blob())
    cache.set(clean, url)
  }
  return url
}

// First sentence on its own, the rest together: the short first piece is ready sooner, so she starts talking sooner.
function splitForSpeech(clean) {
  const sentences = (clean.match(/[^.!?]+[.!?]*/g) || [clean]).map((x) => x.trim()).filter(Boolean)
  return sentences.length < 2 ? [clean] : [sentences[0], sentences.slice(1).join(' ')]
}

// Resolves as soon as the voice STARTS (not when it ends), so the screen can show the text at the same moment.
export async function speak(text) {
  stop()
  const mine = token
  const clean = speakable(text)
  if (!clean) return
  if (failures < 2 && player) {
    const parts = splitForSpeech(clean)
    const jobs = parts.map((piece) => audioFor(piece)) // both pieces are requested at once
    jobs.slice(1).forEach((j) => j.catch(() => {}))    // a failure of the second is handled when it is needed
    try {
      const first = await jobs[0]
      failures = 0
      if (mine !== token) return          // the visitor asked something new or closed the assistant meanwhile
      if (jobs.length > 1) {
        nextPending = true
        const playSecond = async () => {
          player.removeEventListener('ended', playSecond)
          if (mine !== token) return
          try {
            const second = await jobs[1]
            if (mine !== token) return
            nextPending = false
            activeUrl = second
            player.src = second
            await player.play()
          } catch (e) { nextPending = false; setSpeaking(false); if (mine === token) speakInBrowser(parts[1], mine) }
        }
        player.addEventListener('ended', playSecond)
      }
      activeUrl = first
      player.src = first
      await player.play()
      return
    } catch (e) {
      failures++
      nextPending = false
      if (mine !== token) return
    }
  }
  speakInBrowser(clean, mine)
}
