import { strToU8, zipSync } from 'fflate';
import { utils, write } from 'cfb';

export function docxSample(body?: string, declaration = '') {
  const xml =
    declaration +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
    (body ??
      `
    <w:p><w:r><w:t>第一章 供求关系</w:t></w:r></w:p>
    <w:p><w:r><w:t>1.（5分）求市场</w:t></w:r><w:r><w:t>均衡价格。</w:t></w:r></w:p>
    <w:tbl><w:tr><w:tc><w:p><w:r><w:t>需求量</w:t></w:r></w:p></w:tc>
    <w:tc><w:p><w:r><w:t>30 − P</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>复习笔记</w:t><w:br/>
    <w:t>&lt;img src=x&gt; &amp; 补充</w:t></w:r><w:del><w:r><w:t>已删除</w:t></w:r></w:del>
    <w:r><w:rPr><w:vanish/></w:rPr><w:t>隐藏</w:t></w:r></w:p>`) +
    '</w:body></w:document>';
  return Buffer.from(
    zipSync({ 'word/document.xml': strToU8(xml), 'word/comments.xml': strToU8('私密批注') }),
  );
}

export function docSample(encrypted = false) {
  const file = utils.cfb_new();
  const word = Buffer.alloc(4096),
    table = Buffer.alloc(21);
  const text = '旧版课件\r供求关系\x13链接目标\x14显示文字\x15\r';
  word.writeUInt16LE(0xa5ec, 0);
  word.writeUInt16LE(0xc1, 2);
  word.writeUInt16LE(encrypted ? 0x300 : 0x200, 10);
  word.writeUInt32LE(1024, 24);
  word.writeUInt32LE(text.length, 76);
  word.writeUInt32LE(table.length, 422);
  word.write(text + '不在正文', 1024, 'utf16le');
  table[0] = 2;
  table.writeUInt32LE(16, 1);
  table.writeUInt32LE(text.length, 9);
  table.writeUInt32LE(1024, 15);
  utils.cfb_add(file, 'WordDocument', word);
  utils.cfb_add(file, '1Table', table);
  return Buffer.from(write(file, { type: 'buffer' }));
}
