/**
 * The phone's own speech recognition, dressed as the browser's `SpeechRecognition`, so Voice, Coach, Search and Snap
 * work the same in the phone app. Nothing is recorded or stored.
 */
import { SpeechRecognition as Plugin } from '@capacitor-community/speech-recognition';

type Results = { resultIndex: number; results: ({ transcript: string }[] & { isFinal: boolean })[] };
/** How long to wait for a first word, and how long a pause ends a single sentence. */
const FIRST = 8000, PAUSE = 1700, LAST_WORDS = 700;

let active: NativeSpeech | null = null;
let ready: Promise<unknown> | null = null;
let langs: string[] = [];
const same = (a: string, b: string) => a.replace('_', '-').toLowerCase() === b.replace('_', '-').toLowerCase();
/** An iPhone hears nothing at all in a language it doesn't list, so use the nearest one it does. */
export function nearest(lang: string, list: string[]): string {
  if (!list.length || list.some((l) => same(l, lang))) return lang;
  const base = lang.slice(0, 2).toLowerCase(), near = list.filter((l) => l.toLowerCase().startsWith(base));
  return (base === 'en' && near.find((l) => same(l, 'en-GB'))) || near[0] || 'en-GB';
}

const prepare = () => (ready ??= (async () => {
  await Plugin.addListener('partialResults', (d) => active?.heard(d.matches ?? []));
  await Plugin.addListener('listeningState', (d) => { if (d.status === 'stopped') active?.quiet(); });
  langs = await Promise.race([Plugin.getSupportedLanguages().then((r) => (r.languages ?? []).map(String), () => []), new Promise<string[]>((ok) => { setTimeout(() => ok([]), 1200); })]);
})());

export class NativeSpeech {
  lang = 'en-GB'; interimResults = false; continuous = false; maxAlternatives = 1;
  onresult: ((e: Results) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  onstart: (() => void) | null = null;
  private last: string[] = [];
  private done = false;
  private told = false;
  private timers: ReturnType<typeof setTimeout>[] = [];
  private pause?: ReturnType<typeof setTimeout>;

  start() { void this.run(); }
  stop() { if (this.done) return; void Plugin.stop().catch(() => undefined); this.quiet(); }
  abort() { this.last = []; this.told = true; void Plugin.stop().catch(() => undefined); this.finish(); }

  private async run() {
    try {
      let p = (await Plugin.checkPermissions()).speechRecognition;
      if (p !== 'granted') p = (await Plugin.requestPermissions()).speechRecognition;
      if (p !== 'granted') return this.fail('not-allowed');
      await prepare();
      if (this.done) return;
      if (active && active !== this) active.abort();
      // The last listen may still be letting go of the microphone.
      for (let i = 0; i < 6 && (await Plugin.isListening()).listening; i++) { await Plugin.stop().catch(() => undefined); await new Promise((r) => { setTimeout(r, 120); }); }
      if (this.done) return;
      active = this;
      await Plugin.start({ language: nearest(this.lang, langs), maxResults: Math.max(1, this.maxAlternatives), partialResults: true, popup: false });
      if (this.done) { void Plugin.stop().catch(() => undefined); return; }
      this.onstart?.();
      this.timers.push(setTimeout(() => { if (!this.last.length) { void Plugin.stop().catch(() => undefined); this.fail('no-speech'); } }, FIRST));
      // Android ends quietly on an error (nothing heard, no connection), so look now and then.
      const look = async () => { if (this.done) return; const on = await Plugin.isListening().then((r) => r.listening, () => false); if (!on) this.quiet(); else this.timers.push(setTimeout(look, 600)); };
      this.timers.push(setTimeout(look, 1500));
    } catch (e) {
      this.fail(/permission|denied|microphone/i.test(String((e as Error)?.message)) ? 'not-allowed' : 'aborted');
    }
  }

  heard(matches: string[]) {
    const ways = matches.map((m) => String(m).trim()).filter(Boolean);
    if (this.done || !ways.length) return;
    this.last = ways;
    if (this.interimResults) this.tell(false);
    if (!this.continuous) { clearTimeout(this.pause); this.pause = setTimeout(() => this.stop(), PAUSE); }
  }
  /** The microphone stopped: the last words can still arrive a moment later. */
  quiet() { if (this.done) return; clearTimeout(this.pause); this.pause = setTimeout(() => { if (this.done) return; if (this.last.length) this.tell(true); this.finish(); }, LAST_WORDS); }
  private tell(isFinal: boolean) {
    if (isFinal && this.told) return;
    this.told = isFinal;
    const line = Object.assign(this.last.slice(0, Math.max(1, this.maxAlternatives)).map((transcript) => ({ transcript })), { isFinal });
    this.onresult?.({ resultIndex: 0, results: [line] });
  }
  private fail(error: string) { if (this.done) return; this.onerror?.({ error }); this.finish(); }
  private finish() {
    if (this.done) return;
    this.done = true;
    clearTimeout(this.pause); this.timers.forEach(clearTimeout);
    if (active === this) active = null;
    this.onend?.();
  }
}
