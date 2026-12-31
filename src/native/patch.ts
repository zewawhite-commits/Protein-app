/**
 * Runs before anything else in the phone app: gives the page the phone's own versions of what a browser would supply
 * (speech, sharing, saving files, vibration, notifications), so the screens are the same ones the website uses.
 */
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';
import { SpeechRecognition as SpeechPlugin } from '@capacitor-community/speech-recognition';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { serverAddress } from '@/lib/web';
import { NativeSpeech } from './speech';

const win = window as unknown as Record<string, unknown>;
const put = (o: object, k: string, value: unknown) => { try { Object.defineProperty(o, k, { value, configurable: true, writable: true }); } catch { /* fixed on this phone */ } };

const base64 = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(r.error); r.readAsDataURL(b); });
async function keep(b: Blob, name: string): Promise<string> {
  const path = `share/${name.replace(/[^\p{L}\p{N}._ -]+/gu, '_') || 'file'}`;
  return (await Filesystem.writeFile({ path, data: await base64(b), directory: Directory.Cache, recursive: true })).uri;
}
async function share(d: { title?: string; text?: string; url?: string; files?: File[] }) {
  try {
    if (d.files?.length) { const files: string[] = []; for (const f of d.files) files.push(await keep(f, f.name)); await Share.share({ files, title: d.title }); }
    else await Share.share({ title: d.title, text: d.text, url: d.url });
  } catch (e) {
    if (/cancel/i.test(String((e as Error)?.message))) throw new DOMException('Cancelled', 'AbortError');
    throw e;
  }
}

/** Reading out loud on phones whose app window has no voice of its own (Android). */
function giveVoice() {
  if ('speechSynthesis' in window) return;
  class Utterance { text: string; lang = ''; rate = 1; pitch = 1; voice = null; onend: (() => void) | null = null; onerror: (() => void) | null = null; constructor(t = '') { this.text = t; } }
  let turn = 0;
  put(window, 'SpeechSynthesisUtterance', Utterance);
  put(window, 'speechSynthesis', {
    getVoices: () => [], addEventListener: () => undefined, removeEventListener: () => undefined, speaking: false,
    cancel: () => { turn++; void TextToSpeech.stop().catch(() => undefined); },
    speak: (u: Utterance) => {
      const mine = ++turn, over = () => { if (mine === turn) u.onend?.(); };
      void TextToSpeech.speak({ text: u.text, lang: u.lang || navigator.language || 'en-GB', rate: u.rate, pitch: u.pitch }).then(over, over);
    },
  });
}

export async function patch() {
  const phone = Capacitor.getPlatform();
  // Every "is this installed?" check in the app reads this, so the website's own pages never show.
  put(navigator, 'standalone', true);

  const ask = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => ask(typeof input === 'string' || input instanceof URL ? serverAddress(String(input), location.origin) : input, init);

  put(navigator, 'share', share);
  put(navigator, 'canShare', () => true);
  put(navigator, 'vibrate', (p: number | number[]) => {
    const ms = Array.isArray(p) ? p.reduce((a, b) => a + b, 0) : p;
    void (ms <= 40 ? Haptics.impact({ style: ms <= 12 ? ImpactStyle.Light : ImpactStyle.Medium }) : Haptics.vibrate({ duration: Math.min(ms, 1500) })).catch(() => undefined);
    return true;
  });

  // "Download" hands the file to the phone's share sheet: Save to Files, email, WhatsApp, print.
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    if (!this.download || !/^(blob|data):/.test(this.href)) return click.call(this);
    const name = this.download;
    void ask(this.href).then((r) => r.blob()).then((b) => share({ files: [new File([b], name)] })).catch(() => undefined);
  };

  // Permission for alerts. The reminders themselves are scheduled with the phone (reminders.ts).
  const word = (p: string) => (p === 'granted' ? 'granted' : p === 'denied' ? 'denied' : 'default');
  const Alerts = {
    permission: word((await LocalNotifications.checkPermissions().catch(() => ({ display: 'prompt' }))).display),
    requestPermission: async () => (Alerts.permission = word((await LocalNotifications.requestPermissions()).display)),
  };
  put(window, 'Notification', Alerts);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void LocalNotifications.checkPermissions().then((r) => { Alerts.permission = word(r.display); }, () => undefined); });

  giveVoice();
  // iPhones always have speech recognition; a few Android phones don't.
  const hears = phone === 'ios' || await Promise.race([SpeechPlugin.available().then((r) => r.available, () => false), new Promise<boolean>((ok) => { setTimeout(() => ok(true), 800); })]);
  if (hears) put(window, 'SpeechRecognition', NativeSpeech); else delete win.SpeechRecognition;
  win.webkitSpeechRecognition = undefined;
}
