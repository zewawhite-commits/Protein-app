/** Getting a photo, video or voice note ready to post. */
import { resizeImage } from './photos';
import type { NewMedia } from './social';

export const MAX_VIDEO_S = 90, MAX_VOICE_S = 180, MAX_FILE = 50 * 1024 * 1024, MAX_PHOTOS = 6;

export async function photoFrom(file: File): Promise<NewMedia> {
  try { return { type: 'image', blob: await resizeImage(file, 1440) }; } catch { throw new Error('That photo couldn’t be opened. Try a JPG or PNG.'); }
}

/** Checks the length and size of a video and takes a still from it for the grid. */
export async function videoFrom(file: File): Promise<NewMedia> {
  const type = file.type.split(';')[0];
  if (!['video/mp4', 'video/webm', 'video/quicktime'].includes(type)) throw new Error('Choose an MP4, MOV or WebM video.');
  if (file.size > MAX_FILE) throw new Error('That video is over 50 MB. Choose a shorter one.');
  const url = URL.createObjectURL(file), v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto';
  const wait = (ev: string, ms: number) => new Promise<void>((ok, no) => { const t = setTimeout(() => no(new Error('slow')), ms); v.addEventListener(ev, () => { clearTimeout(t); ok(); }, { once: true }); v.addEventListener('error', () => { clearTimeout(t); no(new Error('unreadable')); }, { once: true }); });
  try {
    const ready = wait('loadeddata', 15000); v.src = url;
    try { await ready; } catch { throw new Error('This phone can’t play that video. Try another one.'); }
    let seconds = v.duration;
    if (!Number.isFinite(seconds)) { // recordings made in a browser don't say how long they are until you jump to the end
      const s = wait('durationchange', 4000).catch(() => undefined); v.currentTime = 1e7; await s; seconds = v.duration;
    }
    if (Number.isFinite(seconds) && seconds > MAX_VIDEO_S + 1) throw new Error(`Videos can be up to ${MAX_VIDEO_S} seconds.`);
    let thumb: Blob | undefined;
    try {
      const s = wait('seeked', 4000); v.currentTime = Math.min(0.5, (Number.isFinite(seconds) ? seconds : 1) / 2); await s;
      const k = Math.min(1, 900 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas');
      c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k); c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
      thumb = await new Promise<Blob | undefined>((r) => c.toBlob((b) => r(b ?? undefined), 'image/jpeg', 0.8));
    } catch { /* no still: the grid shows a play tile instead */ }
    return { type: 'video', blob: file, thumb, ...(Number.isFinite(seconds) ? { seconds } : {}) };
  } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
}

const AUDIO = ['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/aac', 'audio/x-m4a'];
export async function audioFrom(file: File): Promise<NewMedia> {
  if (!AUDIO.includes(file.type.split(';')[0])) throw new Error('Choose an MP3, M4A, WAV or OGG file.');
  if (file.size > MAX_FILE) throw new Error('That file is over 50 MB.');
  const url = URL.createObjectURL(file);
  const seconds = await new Promise<number | undefined>((ok) => { const a = new Audio(); const t = setTimeout(() => ok(undefined), 4000); a.onloadedmetadata = () => { clearTimeout(t); ok(Number.isFinite(a.duration) ? a.duration : undefined); }; a.onerror = () => { clearTimeout(t); ok(undefined); }; a.src = url; });
  URL.revokeObjectURL(url);
  return { type: 'audio', blob: file, ...(seconds ? { seconds } : {}) };
}

export const canRecord = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
/** Records from the microphone. `stop` gives the voice note; `cancel` throws it away. */
export async function startRecording(): Promise<{ stop: () => Promise<NewMedia>; cancel: () => void }> {
  let stream: MediaStream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { throw new Error((e as Error).name === 'NotFoundError' ? 'No microphone was found.' : 'Microphone access is off. Allow it in your phone’s settings to record.'); }
  // MP4 first: it plays on every phone.
  const type = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined), parts: Blob[] = [], from = Date.now();
  const off = () => stream.getTracks().forEach((t) => t.stop());
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  rec.start(500);
  return {
    stop: () => new Promise((ok, no) => {
      const seconds = (Date.now() - from) / 1000;
      rec.onstop = () => { off(); const blob = new Blob(parts, { type: (rec.mimeType || type || 'audio/webm').split(';')[0] }); if (blob.size) ok({ type: 'audio', blob, seconds }); else no(new Error('Nothing was recorded. Try again.')); };
      if (rec.state === 'inactive') rec.onstop(new Event('stop')); else rec.stop();
    }),
    cancel: () => { rec.onstop = null; if (rec.state !== 'inactive') rec.stop(); off(); },
  };
}
