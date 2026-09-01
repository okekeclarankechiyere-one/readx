// Browser-only helpers: extract text from a PDF and split it into chapters.

export type DraftChapter = { title: string; content: string };

export async function extractPdfText(file: File, onProgress?: (p: number) => void): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const buf = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: buf }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    let last = 0;
    const line: string[] = [];
    for (const item of content.items as Array<{ str?: string; transform?: number[] }>) {
      if (typeof item.str !== "string") continue;
      const y = item.transform?.[5] ?? 0;
      if (last && Math.abs(y - last) > 4) line.push("\n");
      line.push(item.str);
      last = y;
    }
    pages.push(line.join(" ").replace(/[ \t]+/g, " ").replace(/\n /g, "\n"));
    onProgress?.(i / doc.numPages);
  }
  return pages.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
}

const HEADING = /^\s*(chapter|chapitre|part|book|prologue|epilogue)\b[^\n]{0,80}$/i;
const NUMERIC_HEADING = /^\s*(\d{1,3}|[IVXLC]{1,7})\s*[.)-]?\s*$/;

/** Split raw manuscript text into chapters using headings, with a word-count fallback. */
export function splitIntoChapters(text: string, targetWords = 1800): DraftChapter[] {
  const lines = text.split("\n");
  const chunks: DraftChapter[] = [];
  let current: DraftChapter | null = null;

  for (const raw of lines) {
    const line = raw.trim();
    const isHeading = line.length > 0 && line.length < 90 && (HEADING.test(line) || NUMERIC_HEADING.test(line));
    if (isHeading) {
      if (current && current.content.trim()) chunks.push(current);
      current = { title: line.replace(/\s+/g, " ").slice(0, 120), content: "" };
      continue;
    }
    if (!current) current = { title: "", content: "" };
    current.content += (current.content ? "\n" : "") + raw;
  }
  if (current && current.content.trim()) chunks.push(current);

  const usable = chunks.filter((c) => c.content.trim().split(/\s+/).length > 40);
  if (usable.length >= 2) return usable.map(normalise);

  // Fallback: pack paragraphs into ~targetWords chapters.
  const paras = text.split(/\n{2,}/).filter((p) => p.trim());
  const out: DraftChapter[] = [];
  let buf: string[] = [];
  let words = 0;
  for (const p of paras) {
    buf.push(p.trim());
    words += p.trim().split(/\s+/).length;
    if (words >= targetWords) {
      out.push({ title: "", content: buf.join("\n\n") });
      buf = [];
      words = 0;
    }
  }
  if (buf.length) out.push({ title: "", content: buf.join("\n\n") });
  return out.map(normalise);
}

function normalise(c: DraftChapter): DraftChapter {
  return { title: c.title.trim(), content: c.content.trim() };
}

export function wordCount(s: string) {
  return s.trim() ? s.trim().split(/\s+/).length : 0;
}
