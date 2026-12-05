import { useEffect, useRef, useState } from 'react';

/**
 * On a computer, the app is shown inside a life-size iPhone 17 Pro (402 × 874 points), front view.
 * The app itself runs in an iframe sized like the phone's screen, so it behaves exactly as on a
 * real phone (same width, same bottom bar, same sheets) — nothing is stretched to a desktop layout.
 */
const W = 402, H = 874, BEZEL = 12, STATUS = 54, HOME = 26;

function clock() {
  const d = new Date();
  return `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Light text on dark backgrounds and the other way round, so the status bar is always readable. */
function isDark(rgb: string) {
  const m = rgb.match(/\d+(\.\d+)?/g);
  if (!m || m.length < 3) return false;
  const [r, g, b] = m.map(Number);
  return 0.299 * r + 0.587 * g + 0.114 * b < 140;
}

export default function PhoneFrame() {
  const ref = useRef<HTMLIFrameElement>(null);
  const [src] = useState(() => location.pathname + location.search + location.hash);
  const [scale, setScale] = useState(1);
  const [bg, setBg] = useState('rgb(247, 246, 242)');
  const [time, setTime] = useState(clock);

  // Life size when it fits; on a short laptop screen the whole phone shrinks evenly to fit.
  useEffect(() => {
    const fit = () => setScale(Math.min(1, (window.innerHeight - 32) / (H + BEZEL * 2)));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  // The status bar takes the colour of the screen under it (light or dark theme, any page).
  useEffect(() => {
    const t = setInterval(() => {
      setTime(clock());
      try {
        const doc = ref.current?.contentDocument;
        if (!doc?.body) return;
        const c = getComputedStyle(doc.body).backgroundColor;
        if (c && c !== 'rgba(0, 0, 0, 0)') setBg(c);
      } catch { /* not readable yet */ }
    }, 700);
    return () => clearInterval(t);
  }, []);

  const dark = isDark(bg);
  const fg = dark ? '#fff' : '#111';
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-[#f4f5f2]" data-testid="phone-frame-page">
      <div aria-hidden className="pointer-events-none absolute -left-40 top-10 h-[420px] w-[420px] rounded-full bg-emerald-200/50 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -right-32 bottom-0 h-[460px] w-[460px] rounded-full bg-lime-200/50 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute right-1/4 top-0 h-[300px] w-[300px] rounded-full bg-sky-100/70 blur-3xl" />


      <div style={{ width: (W + BEZEL * 2) * scale, height: (H + BEZEL * 2) * scale }}>
        <div
          className="relative origin-top-left"
          style={{ width: W + BEZEL * 2, height: H + BEZEL * 2, transform: `scale(${scale})` }}
          data-testid="phone-frame"
        >
          {/* Side buttons: action button and volume on the left, side button on the right */}
          {[[118, 32], [178, 62], [254, 62]].map(([top, h]) => <span key={top} aria-hidden className="absolute -left-[3px] w-[4px] rounded-l-sm bg-[#2a2a2c]" style={{ top, height: h }} />)}
          <span aria-hidden className="absolute -right-[3px] w-[4px] rounded-r-sm bg-[#2a2a2c]" style={{ top: 210, height: 96 }} />

          {/* Titanium band and black bezel */}
          <div className="absolute inset-0 rounded-[68px] p-[3px]" style={{ background: 'linear-gradient(145deg,#8e8f93 0%,#3b3c3f 30%,#6f7074 55%,#2d2e31 80%,#7d7e82 100%)', boxShadow: '0 40px 80px -30px rgb(0 0 0 / .45), 0 18px 36px -18px rgb(0 0 0 / .35)' }}>
            <div className="h-full w-full rounded-[65px] bg-black p-[9px]">
              {/* Screen */}
              <div className="relative h-full w-full overflow-hidden rounded-[56px]" style={{ background: bg }}>
                {/* Status bar with the Dynamic Island */}
                <div className="relative flex items-center justify-between px-[34px] text-[16px] font-semibold" style={{ height: STATUS, color: fg }}>
                  <span className="num pl-2 pt-1">{time}</span>
                  <span aria-hidden className="absolute left-1/2 top-[11px] h-[37px] w-[124px] -translate-x-1/2 rounded-full bg-black" />
                  <span aria-hidden className="flex items-center gap-[6px] pt-1">
                    <svg width="18" height="12" viewBox="0 0 18 12" fill={fg}><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" /><rect x="10" y="3" width="3" height="9" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
                    <svg width="16" height="12" viewBox="0 0 16 12" fill={fg}><path d="M8 2.4c2.3 0 4.4.9 6 2.4l1.2-1.2A10.2 10.2 0 0 0 8 .7 10.2 10.2 0 0 0 .8 3.6L2 4.8a8.5 8.5 0 0 1 6-2.4Zm0 3.4c1.4 0 2.6.5 3.6 1.4l1.2-1.2A6.8 6.8 0 0 0 8 4.1a6.8 6.8 0 0 0-4.8 1.9l1.2 1.2c1-.9 2.2-1.4 3.6-1.4Zm0 3.4c-.5 0-1 .2-1.3.5L8 11l1.3-1.3A1.8 1.8 0 0 0 8 9.2Z" /></svg>
                    <svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.8" fill="none" stroke={fg} strokeOpacity=".4" /><rect x="2" y="2" width="20" height="9" rx="2.5" fill={fg} /><path d="M25 4.5v4c.8-.3 1.4-1.1 1.4-2s-.6-1.7-1.4-2Z" fill={fg} fillOpacity=".5" /></svg>
                  </span>
                </div>
                <iframe
                  ref={ref}
                  src={src}
                  title="Nutivili"
                  className="block border-0"
                  style={{ width: W, height: H - STATUS - HOME }}
                  allow="camera; microphone; clipboard-write; web-share; geolocation"
                  data-testid="phone-frame-app"
                />
                {/* Home indicator */}
                <div className="flex items-center justify-center" style={{ height: HOME }}>
                  <span aria-hidden className="h-[5px] w-[134px] rounded-full" style={{ background: fg, opacity: 0.85 }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
