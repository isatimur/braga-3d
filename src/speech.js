// Speech through the Web Speech API (docs/specs/learn-v1.md 6). A voice is
// used only when its language is exactly the one asked for: no fallback from
// pt-PT to pt-BR or to a bare "pt". Every browser call is guarded, and the
// module reads no global at load, so Node can import it (scripts/learn.test.mjs).
// It holds no language constant: learn.js passes 'pt-PT'; the guide can pass
// another language later (roadmap 2b).

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';

// Android may report pt_PT: the underscore counts as a hyphen
export const sameLang = (v, lang) => (v?.lang || '').replace('_', '-').toLowerCase() === lang.toLowerCase();

// the first voice of exactly this language, else null
export function pickVoice(voices, lang) {
  return (voices || []).find((v) => sameLang(v, lang)) || null;
}

function safeVoices() {
  try {
    return speechSynthesis.getVoices() || [];
  } catch {
    return [];
  }
}

// cb(voices) now and on every voiceschanged; returns the unsubscribe
export function onVoices(cb) {
  if (!canSpeak()) return () => {};
  const f = () => cb(safeVoices());
  speechSynthesis.addEventListener?.('voiceschanged', f);
  f();
  return () => speechSynthesis.removeEventListener?.('voiceschanged', f);
}

let beforeSpeech = () => {};
export function onSpeech(cb) {
  beforeSpeech = cb;
}

export function stopSpeech() {
  if (!canSpeak()) return;
  try {
    speechSynthesis.cancel();
  } catch {
    return;
  }
}

// speaks text with this voice; false when it cannot (no API, no voice, a throw)
export function speak(text, voice, lang) {
  if (!canSpeak() || !voice) return false;
  beforeSpeech();
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang || String(voice.lang || '').replace('_', '-');
    u.voice = voice;
    speechSynthesis.speak(u);
    return true;
  } catch {
    return false;
  }
}
