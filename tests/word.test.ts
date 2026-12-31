import { test, expect } from 'vitest';
import { wordPages } from '../src/word';
import { analyze } from '../src/papers';
import { docxSample, docSample } from './word-fixtures';
import { zipSync } from 'fflate';

test('Word 正文、表格、跨样式连续文字和试卷识别；排除批注及删除内容', async () => {
  const pages = wordPages(docxSample(), false);
  expect(pages).toEqual([
    '第一章 供求关系\n1.（5分）求市场均衡价格。\n需求量\t30 − P',
    '复习笔记\n<img src=x> & 补充',
  ]);
  expect((await analyze(pages)).questions[0]).toMatchObject({ topic: '市场均衡', points: 5, page: 0 });
});
test('旧版 Word 只取主文档，排除域指令和尾部残留', () => {
  expect(wordPages(docSample(), true)).toEqual(['旧版课件\n供求关系显示文字']);
  expect(() => wordPages(docSample(true), true)).toThrow();
});
test('拒收非 Word、声明外部实体、损坏 XML，无文本时不虚构内容', () => {
  for (const data of [
    docxSample('<w:p>'),
    docxSample('', '<!DOCTYPE doc SYSTEM "https://example.test/">'),
    zipSync({ 'other.xml': new Uint8Array(3) }),
    Buffer.from('invalid'),
  ]) {
    expect(() => wordPages(data, false)).toThrow();
  }
  expect(wordPages(docxSample('<w:p><w:r><w:drawing/></w:r></w:p>'), false)).toEqual([]);
  expect(() => wordPages(docxSample(), true)).toThrow();
});
test('限制正文大小与嵌套，长段按字符切分', () => {
  expect(() => wordPages(docxSample('<w:p>'.repeat(300) + '</w:p>'.repeat(300)), false)).toThrow(
    'limit',
  );
  const text = '🍎'.repeat(2401);
  const pages = wordPages(docxSample('<w:p><w:r><w:t>' + text + '</w:t></w:r></w:p>'), false);
  expect(pages.length).toBe(2);
  expect(pages.join('')).toBe(text);
});

test('只含公式不误报有可读正文，公式缺失处提示核对', () => {
  const math =
    '<m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><m:t>x</m:t></m:oMath>';
  expect(wordPages(docxSample('<w:p>' + math + '</w:p>'), false)).toEqual([]);
  expect(wordPages(docxSample('<w:p><w:r><w:t>求导</w:t></w:r>' + math + '</w:p>'), false)).toEqual([
    '求导〔公式请看原件〕',
  ]);
});
