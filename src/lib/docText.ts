/**
 * Plain text from recipe documents, read on the device (nothing extra to download):
 *   .txt .md .csv  → as written
 *   .docx          → paragraphs and list items from word/document.xml
 *   .xlsx          → each row of the first sheet as a tab-separated line
 * PDFs are sent as they are (the reader handles text and scanned pages); old .doc/.xls are not supported.
 */

/** Files inside a zip (docx/xlsx are zips), unpacked with the browser's own DecompressionStream. */
async function unzip(buf: ArrayBuffer, want: (name: string) => boolean): Promise<Record<string, string>> {
  const v = new DataView(buf);
  const bytes = new Uint8Array(buf);
  // End of central directory: the last 0x06054b50 signature.
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('That file doesn’t look like a Word or Excel document.');
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const out: Record<string, string> = {};
  const dec = new TextDecoder();
  for (let n = 0; n < count && p + 46 <= bytes.length; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true);
    const size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true), extraLen = v.getUint16(p + 30, true), commentLen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (!want(name)) continue;
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + size);
    if (method === 0) { out[name] = dec.decode(data); continue; }
    if (method !== 8 || typeof DecompressionStream === 'undefined') throw new Error('This browser can’t open that document. Copy the recipe text and paste it instead.');
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    out[name] = await new Response(stream).text();
  }
  return out;
}

const unescapeXml = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d))).replace(/&amp;/g, '&');

/** Word: one line per paragraph (list items and headings included), tabs and breaks kept. */
export function docxText(xml: string): string {
  return xml
    .split(/<\/w:p>/)
    // Text runs, tabs and line breaks become marked pieces (\0…\0); everything between them is markup.
    .map((para) => unescapeXml(para.replace(/<w:tab\/>/g, '\u0000\t\u0000').replace(/<w:br\/>/g, '\u0000\n\u0000').replace(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g, '\u0000$1\u0000').split('\u0000').filter((_, i) => i % 2 === 1).join('')))
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n');
}

/** Excel: every row of the first sheet as "cell<TAB>cell…" (shared strings resolved). */
export function xlsxText(sheet: string, shared: string): string {
  const strings = [...shared.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => unescapeXml([...m[1].matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((t) => t[1]).join('')));
  return [...sheet.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)]
    .map((row) => [...row[1].matchAll(/<c([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map((c) => {
      const attrs = c[1] ?? '', body = c[2] ?? '';
      const val = /<v>([^<]*)<\/v>/.exec(body)?.[1] ?? /<t[^>]*>([^<]*)<\/t>/.exec(body)?.[1] ?? '';
      return /t="s"/.test(attrs) ? strings[Number(val)] ?? '' : unescapeXml(val);
    }).join('\t').trim())
    .filter(Boolean)
    .join('\n');
}

export type DocKind = 'pdf' | 'text' | 'docx' | 'xlsx' | 'unsupported';

export function docKind(file: File): DocKind {
  const n = file.name.toLowerCase();
  if (file.type === 'application/pdf' || n.endsWith('.pdf')) return 'pdf';
  if (n.endsWith('.docx')) return 'docx';
  if (n.endsWith('.xlsx')) return 'xlsx';
  if (/\.(txt|md|csv|tsv|text)$/.test(n) || file.type.startsWith('text/')) return 'text';
  return 'unsupported';
}

/** The recipe text in a document (not PDFs: those are read as they are). */
export async function documentText(file: File): Promise<string> {
  const kind = docKind(file);
  if (kind === 'text') return (await file.text()).slice(0, 15000);
  if (kind === 'docx') {
    const files = await unzip(await file.arrayBuffer(), (n) => n === 'word/document.xml');
    if (!files['word/document.xml']) throw new Error('Couldn’t find any text in that Word document.');
    return docxText(files['word/document.xml']).slice(0, 15000);
  }
  if (kind === 'xlsx') {
    const files = await unzip(await file.arrayBuffer(), (n) => n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet1\.xml$/.test(n));
    const sheet = files['xl/worksheets/sheet1.xml'];
    if (!sheet) throw new Error('Couldn’t find a sheet in that Excel file.');
    return xlsxText(sheet, files['xl/sharedStrings.xml'] ?? '').slice(0, 15000);
  }
  throw new Error('That file type isn’t supported. Use PDF, Word (.docx), Excel (.xlsx), CSV or a text file — or paste the recipe.');
}
