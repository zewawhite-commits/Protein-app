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
    const controls = await new BrowserMultiFormatReader(hints as never, { delayBetweenScanAttempts: 120 }).decodeFromStream(stream, video, (r) => { if (r) read(r.getText()); });
    // Short US codes have their own reader, which looks at the middle of the picture a few times a second.
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
    const short = setInterval(() => {
      const { videoWidth: w, videoHeight: h } = video;
      if (!ctx || !w || !h) return;
      const k = Math.min(1, 1280 / Math.max(w, h));
      canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const c = readShortBarcode(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
      if (c) read(c);
    }, 450);
    return () => { clearInterval(short); controls.stop(); off(); };
  } catch (e) { off(); throw e; }
}
