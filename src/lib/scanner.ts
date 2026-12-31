import { codeFromScan } from './barcodes';
import { readShortBarcode } from './shortBarcode';

interface Detector { detect(v: HTMLVideoElement): Promise<{ rawValue: string }[]> }
type DetectorClass = { new (o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> };
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'itf', 'code_128', 'qr_code', 'data_matrix'];

/** The phone's own barcode reader where there is one (faster, and better at small or curved codes). */
async function phoneReader(): Promise<Detector | null> {
  const D = (window as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  if (!D) return null;
  try {
    const has = (await D.getSupportedFormats?.()) ?? [];
    return has.includes('ean_13') ? new D({ formats: FORMATS.filter((f) => has.includes(f)) }) : null;
  } catch { return null; }
}

/** Grey, smoothed along the bars and stretched from black to white, so a dim, grainy code stands out. Changes `d`. */
export function brighten(d: Uint8ClampedArray, w: number, h: number) {
  const g = new Float32Array(w * h), hist = new Uint32Array(256), R = 4, n = 2 * R + 1;
  for (let i = 0; i < g.length; i++) g[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  const out = new Float32Array(w * h);
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -R; y <= R; y++) sum += g[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / n;
      sum += g[Math.min(h - 1, y + R + 1) * w + x] - g[Math.max(0, y - R) * w + x];
    }
  }
  for (const v of out) hist[Math.max(0, Math.min(255, Math.round(v)))]++;
  let lo = 0, hi = 255;
  for (let c = 0; lo < 255 && (c += hist[lo]) < out.length * 0.01; lo++);
  for (let c = 0; hi > 0 && (c += hist[hi]) < out.length * 0.01; hi--);
  const k = 255 / Math.max(8, hi - lo);
  for (let i = 0; i < out.length; i++) { const v = (out[i] - lo) * k; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
}

/** Opens the back camera and reports every product code it reads. Returns a function that stops it. */
export async function startScanner(video: HTMLVideoElement, onCode: (code: string) => void): Promise<() => void> {
  if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) throw new Error('unsupported');
  // Without a size, phones give a small picture in which thin bars blur together.
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
  const off = () => stream.getTracks().forEach((t) => t.stop());
  try {
    const track = stream.getVideoTracks()[0];
    const can = track.getCapabilities?.() as { focusMode?: string[] } | undefined;
    if (can?.focusMode?.includes('continuous')) await track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => undefined);
    const read = (text: string) => { const c = codeFromScan(text); if (c) onCode(c); };
    const own = await phoneReader();
    if (own) {
      video.srcObject = stream;
      await video.play();
      let on = true;
      const look = async () => {
        while (on) {
          if (video.readyState >= 2) for (const r of await own.detect(video).catch(() => [])) read(r.rawValue);
          await new Promise((r) => setTimeout(r, 150));
        }
      };
      void look();
      return () => { on = false; off(); video.srcObject = null; };
    }
    const [{ BrowserMultiFormatReader }, { BarcodeFormat: F, DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')]);
    const hints = new Map<number, unknown>([[DecodeHintType.TRY_HARDER, true], [DecodeHintType.POSSIBLE_FORMATS, [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.ITF, F.CODE_128, F.QR_CODE, F.DATA_MATRIX]]]);
    const reader = new BrowserMultiFormatReader(hints as never, { delayBetweenScanAttempts: 120 });
    const controls = await reader.decodeFromStream(stream, video, (r) => { if (r) read(r.getText()); });
    // A few times a second, a second look: short US codes, then the same picture brightened (dark rooms), upright or turned on its side.
    const hard = new BrowserMultiFormatReader(hints as never); let turn = false;
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
    const second = setInterval(() => {
      const { videoWidth: w, videoHeight: h } = video;
      if (!ctx || !w || !h) return;
      const k = Math.min(1, 1280 / Math.max(w, h));
      canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const c = readShortBarcode(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
      if (c) { read(c); return; }
      turn = !turn;
      if (turn) { canvas.width = Math.round(h * k); canvas.height = Math.round(w * k); ctx.translate(canvas.width, 0); ctx.rotate(Math.PI / 2); ctx.drawImage(video, 0, 0, canvas.height, canvas.width); ctx.setTransform(1, 0, 0, 1, 0, 0); }
      const pic = ctx.getImageData(0, 0, canvas.width, canvas.height);
      brighten(pic.data, canvas.width, canvas.height);
      ctx.putImageData(pic, 0, 0);
      try { read(hard.decodeFromCanvas(canvas).getText()); } catch { /* no code in this one */ }
    }, 450);
    return () => { clearInterval(second); controls.stop(); off(); };
  } catch (e) { off(); throw e; }
}
