import { analysis } from './papers';
import { z } from 'zod';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
const n = z.int().nonnegative(),
  id = z.uuid();
export const book = z.strictObject({
  id,
  subject: id,
  title: z.string(),
  kind: z.enum(['教材', '课件', '题库', '考试范围']),
  size: n,
  status: z.enum(['已存储', '无法解析', '未识别文字', '已解析', '已索引']),
  pos: n,
  analysis: analysis.optional(),
  chapters: z.string().array(),
  notes: z.strictObject({ id, page: n, quote: z.string(), text: z.string() }).array(),
});
export type Book = z.infer<typeof book>;
export const indexKey = (id: string) => id + '.text';
export async function openPdf(data: Blob, textOnly = false) {
  const pdf = await import('pdfjs-dist');
  pdf.GlobalWorkerOptions.workerSrc = worker;
  return pdf.getDocument({
    data: new Uint8Array(await data.arrayBuffer()),
    useWorkerFetch: false,
    disableFontFace: textOnly,
  });
}
export async function extract(title: string, data: Blob) {
  if (/\.pdf$/i.test(title)) {
    const task = await openPdf(data, true);
    try {
      const doc = await task.promise,
        pages: string[] = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        pages.push(
          content.items.map((x) => ('str' in x ? x.str + (x.hasEOL ? '\n' : '') : '')).join(' '),
        );
        page.cleanup();
      }
      return pages;
    } finally {
      await task.destroy();
    }
  }
  if (!/\.(txt|md|markdown)$/i.test(title)) throw Error();
  const text = new TextDecoder('utf-8', { fatal: true }).decode(await data.arrayBuffer());
  return text
    .split(/(?=^(?:#{1,6} |第.{1,10}[章节]))/m)
    .flatMap((p) => p.match(/[\s\S]{1,2400}/gu) || []);
}
