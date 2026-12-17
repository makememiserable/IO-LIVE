"use client";

import { useCallback, useEffect, useRef, useState } from "react";

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Novelty and old robotic voices that macOS and Chrome list. Never use them. */
const ROBOTIC = /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|kathy|grandma|grandpa|eddy|flo|reed|rocko|sandy|shelley)\b/i;

/** How natural a voice usually sounds: premium/neural voices first, then Siri/Google voices, then the rest. */
function quality(v: SpeechSynthesisVoice) {
  const n = v.name.toLowerCase();
  if (/premium|neural|natural/.test(n)) return 4;
  if (/enhanced|siri/.test(n)) return 3;
  if (/google|microsoft/.test(n) || !v.localService) return 2;
  return 1;
}

/** The best-sounding voices for the first language in `want` that has any. */
function pickVoices(voices: SpeechSynthesisVoice[], want: string[]) {
  for (const w of want) {
    const match = voices.filter((v) => v.lang.replace("_", "-").startsWith(w) && !ROBOTIC.test(v.name));
    if (!match.length) continue;
    const best = Math.max(...match.map(quality));
    return match.filter((v) => quality(v) === best).sort((a, b) => a.name.localeCompare(b.name));
  }
  return [];
}

/** Text to speech with the browser's built-in voices. Each persona keeps the same voice. */
export function useSpeaker() {
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const load = () => setVoices(window.speechSynthesis.getVoices());
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", load);
      window.speechSynthesis.cancel();
    };
  }, []);

  const speak = useCallback(
    (id: string, text: string, lang: string, voiceSeed: string) => {
      if (!("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const want = lang === "zh-TW" ? ["zh-TW", "zh-HK", "zh"] : ["en-US", "en-GB", "en"];
      const pool = pickVoices(voices, want);
      if (pool.length) u.voice = pool[hash(voiceSeed) % pool.length];
      u.lang = lang === "zh-TW" ? "zh-TW" : "en-US";
      u.rate = 1;
      u.onstart = () => setSpeakingId(id);
      u.onend = u.onerror = () => setSpeakingId((cur) => (cur === id ? null : cur));
      window.speechSynthesis.speak(u);
    },
    [voices],
  );
  const stop = useCallback(() => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeakingId(null);
  }, []);
  return { speak, stop, speakingId };
}

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

/** Speech to text with the browser's recognizer (Chrome, Edge, Safari). */
export function useDictation(onText: (finalText: string) => void) {
  const recRef = useRef<Recognition | null>(null);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [supported, setSupported] = useState(true);
  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    const t = setTimeout(() => setSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition)), 0);
    return () => clearTimeout(t);
  }, []);

  const start = useCallback(
    (lang: string) => {
      const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
      const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
      if (!Ctor) return;
      const rec = new Ctor();
      rec.lang = lang === "zh-TW" ? "zh-TW" : "en-US";
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (e) => {
        let live = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) onText(r[0].transcript);
          else live += r[0].transcript;
        }
        setInterim(live);
      };
      rec.onend = rec.onerror = () => {
        setListening(false);
        setInterim("");
      };
      recRef.current = rec;
      rec.start();
      setListening(true);
    },
    [onText],
  );
  const stop = useCallback(() => recRef.current?.stop(), []);
  return { start, stop, listening, interim, supported };
}
