import "server-only";

/**
 * Neural text to speech with Azure AI Speech. The key stays on the server:
 * set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION (for example "eastus") in .env.
 * Without them the press room falls back to the browser's own voices.
 */
export function ttsConfigured() {
  return Boolean(process.env.AZURE_SPEECH_KEY && process.env.AZURE_SPEECH_REGION);
}

export type VoiceGender = "female" | "male";

// Native Taiwan Mandarin voices, and a mix of English accents so reporters sound different.
const VOICES: Record<"en" | "zh-TW", Record<VoiceGender, string[]>> = {
  "zh-TW": {
    female: ["zh-TW-HsiaoChenNeural", "zh-TW-HsiaoYuNeural"],
    male: ["zh-TW-YunJheNeural"],
  },
  en: {
    female: ["en-US-AvaNeural", "en-GB-SoniaNeural", "en-US-EmmaNeural", "en-AU-NatashaNeural"],
    male: ["en-US-AndrewNeural", "en-GB-RyanNeural", "en-US-BrianNeural", "en-AU-WilliamNeural"],
  },
};

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** The same persona always gets the same voice in a language. */
export function voiceFor(lang: "en" | "zh-TW", seed: string, gender?: VoiceGender | null) {
  const g: VoiceGender = gender ?? (hash(seed) % 2 ? "male" : "female");
  const pool = VOICES[lang][g];
  return pool[hash(seed + lang) % pool.length];
}

const xml = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);

// Small in-memory cache so replays and other trainees hearing the same question cost nothing.
const cache = new Map<string, ArrayBuffer>();
const CACHE_MAX = 200;

export class TtsError extends Error {}

export async function synthesize(text: string, lang: "en" | "zh-TW", voice: string): Promise<ArrayBuffer> {
  const id = `${voice}|${text}`;
  const hit = cache.get(id);
  if (hit) return hit;
  const xmlLang = lang === "zh-TW" ? "zh-TW" : voice.slice(0, 5);
  const ssml = `<speak version="1.0" xml:lang="${xmlLang}"><voice name="${voice}">${xml(text)}</voice></speak>`;
  const res = await fetch(`https://${process.env.AZURE_SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": process.env.AZURE_SPEECH_KEY!,
      "Content-Type": "application/ssml+xml",
      "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
      "User-Agent": "ie-training-tool",
    },
    body: ssml,
  });
  if (!res.ok) throw new TtsError(`Azure speech returned ${res.status}`);
  const audio = await res.arrayBuffer();
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(id, audio);
  return audio;
}
