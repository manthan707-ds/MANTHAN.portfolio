// Voice input for the assistant, using the browser's built-in speech recognition (no API key, no cost).
// Works in Chrome, Edge and Safari. Firefox has none, so listenSupported is false there and the mic button is hidden.
// Chrome and Edge send the audio to the browser maker's speech service, so a connection is needed.

const getSR = () => (typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null)

export const listenSupported = !!getSR()

// Starts listening for one question. It stops by itself after a short silence.
// onInterim(text): live words while the visitor is still talking
// onError(code): 'not-allowed' (mic blocked), 'no-speech', 'network', ...
// onEnd(text): always called once at the end with the final text (empty if nothing was heard)
export function listen({ lang = 'en-IN', onInterim, onError, onEnd }) {
  const SR = getSR()
  const rec = new SR()
  rec.lang = lang
  rec.interimResults = true
  rec.continuous = false
  rec.maxAlternatives = 1
  let finalText = ''
  rec.onresult = (e) => {
    let interim = ''
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript
      if (e.results[i].isFinal) finalText += t
      else interim += t
    }
    if (onInterim) onInterim((finalText + interim).trim())
  }
  rec.onerror = (e) => { if (e.error !== 'aborted' && onError) onError(e.error) }
  rec.onend = () => { if (onEnd) onEnd(finalText.trim()) }
  rec.start()
  return { stop: () => rec.stop(), abort: () => rec.abort() }
}
