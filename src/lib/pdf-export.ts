// Browser-only: build a downloadable PDF of a novel or comic.
import { supabase } from "@/integrations/supabase/client";
import { comicPages } from "@/lib/pdf-chapters";

type Ch = { chapter_number: number; title: string; content: string };

async function toDataUrl(url: string): Promise<{ data: string; w: number; h: number }> {
  const blob = await (await fetch(url)).blob();
  const data = await new Promise<string>((res) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.readAsDataURL(blob);
  });
  const img = new Image();
  img.src = data;
  await img.decode();
  return { data, w: img.naturalWidth, h: img.naturalHeight };
}

export async function downloadBookPdf(opts: {
  title: string;
  author: string;
  format: string;
  chapters: Ch[];
  onProgress?: (p: number) => void;
}) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a5" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 40;

  doc.setFont("times", "bold");
  doc.setFontSize(22);
  doc.text(doc.splitTextToSize(opts.title, W - M * 2), W / 2, H / 3, { align: "center" });
  doc.setFont("times", "normal");
  doc.setFontSize(12);
  doc.text(`by ${opts.author}`, W / 2, H / 3 + 50, { align: "center" });
  doc.setFontSize(8);
  doc.text("Downloaded from ReadX", W / 2, H - M, { align: "center" });

  for (let ci = 0; ci < opts.chapters.length; ci++) {
    const ch = opts.chapters[ci]!;
    if (opts.format === "comic") {
      const paths = comicPages(ch.content);
      const { data } = await supabase.storage.from("comic-pages").createSignedUrls(paths, 600);
      for (const s of data ?? []) {
        if (!s.signedUrl) continue;
        const img = await toDataUrl(s.signedUrl);
        doc.addPage();
        const scale = Math.min(W / img.w, H / img.h);
        const w = img.w * scale;
        const h = img.h * scale;
        doc.addImage(img.data, "JPEG", (W - w) / 2, (H - h) / 2, w, h);
      }
    } else {
      doc.addPage();
      let y = M + 10;
      doc.setFont("times", "bold");
      doc.setFontSize(15);
      const head = doc.splitTextToSize(`Chapter ${ch.chapter_number}${ch.title ? `: ${ch.title}` : ""}`, W - M * 2);
      doc.text(head, M, y);
      y += head.length * 18 + 10;
      doc.setFont("times", "normal");
      doc.setFontSize(11);
      for (const para of ch.content.split(/\n+/).filter((p) => p.trim())) {
        for (const line of doc.splitTextToSize(para.trim(), W - M * 2) as string[]) {
          if (y > H - M) {
            doc.addPage();
            y = M;
          }
          doc.text(line, M, y);
          y += 15;
        }
        y += 6;
      }
    }
    opts.onProgress?.((ci + 1) / opts.chapters.length);
  }
  doc.save(`${opts.title.replace(/[^\w\- ]+/g, "").trim() || "book"}.pdf`);
}
