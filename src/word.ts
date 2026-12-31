// Run in the local worker. Only return text, never markup, relationships or embedded objects.
import { unzipSync } from 'fflate';
import { SaxesParser } from 'saxes';
import { find, read } from 'cfb';

const maxXml = 24 * 1024 * 1024;
const maxText = 4 * 1024 * 1024;
function check(ok: unknown): asserts ok {
  if (!ok) throw Error('invalid');
}
function limit(ok: unknown) {
  if (!ok) throw Error('limit');
}

function docx(data: Uint8Array) {
  const main = 'word/document.xml';
  let entries = 0,
    size = 0;
  const xml = unzipSync(data, {
    filter(entry) {
      limit(++entries <= 10000);
      if (entry.name !== main) return false;
      check(!size && entry.originalSize);
      size = entry.originalSize;
      limit(size <= maxXml && entry.size <= maxXml);
      return true;
    },
  })[main];
  check(xml && xml.length === size);
  const encoding = xml[0] === 255 ? 'utf-16le' : xml[0] === 254 ? 'utf-16be' : 'utf-8';
  const parser = new SaxesParser({ xmlns: true });
  const parts: string[] = [];
  let ns = '',
    depth = 0,
    body = false,
    found = false,
    skip = 0,
    inText = false;
  let length = 0,
    heading = false,
    line = '',
    runStart = 0;
  function append(text: string) {
    length += text.length;
    limit(length <= maxText);
    line += text;
  }
  parser.on('doctype', () => {
    throw Error('invalid');
  });
  parser.on('opentag', (tag) => {
    limit(++depth <= 256);
    if (depth === 1) {
      ns = tag.uri;
      check(
        tag.local === 'document' &&
          [
            'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
            'http://purl.oclc.org/ooxml/wordprocessingml/main',
          ].includes(ns),
      );
    }
    if (skip) return;
    if (tag.uri !== ns) {
      if (tag.local === 'AlternateContent') skip = depth;
      if (body && tag.local === 'oMath' && tag.uri.endsWith('/math')) {
        append('〔公式请看原件〕');
        skip = depth;
      }
      return;
    }
    const name = tag.local;
    if (depth === 2 && name === 'body') body = found = true;
    if (!body) return;
    if (['del', 'moveFrom', 'drawing', 'pict', 'object', 'txbxContent'].includes(name)) skip = depth;
    if (name === 'r') runStart = depth;
    if (name === 'vanish' && runStart) skip = runStart;
    if (name === 'pStyle') {
      const style = Object.values(tag.attributes).find((a) => a.uri === ns && a.local === 'val');
      heading = /^(heading|标题)\s*[1-6]$/i.test(style?.value || '');
    }
    if (name === 't') inText = true;
    if (name === 'tab') append('\t');
    if (name === 'br' || name === 'cr') append('\n');
  });
  const text = (value: string) => {
    if (inText && !skip) append(value);
  };
  parser.on('text', text);
  parser.on('cdata', text);
  parser.on('closetag', (tag) => {
    if (!skip && body && tag.uri === ns) {
      if (tag.local === 't') inText = false;
      if (tag.local === 'p') {
        if (heading && line.trim()) parts.push('\f');
        parts.push(line, '\n');
        heading = false;
        line = '';
      }
      if (tag.local === 'tc' && parts.at(-1) === '\n') parts[parts.length - 1] = '\t';
      if (tag.local === 'tr') parts.push('\n');
      if (tag.local === 'body') body = false;
    }
    if (skip === depth) skip = 0;
    if (runStart === depth) runStart = 0;
    depth--;
  });
  parser.write(new TextDecoder(encoding, { fatal: true }).decode(xml)).close();
  check(found);
  return parts.join('');
}

// MS-DOC §2.4.1. Follow the piece table for the main story only. Never scan
// unused bytes, comments or other embedded streams for plausible text.
function doc(data: Uint8Array) {
  limit(data.length <= 32 * 1024 * 1024);
  check([208, 207, 17, 224, 161, 177, 26, 225].every((b, i) => data[i] === b));
  const file = read(data, { type: 'array' });
  function stream(name: string) {
    const entry = find(file, '/' + name);
    check(entry?.content && entry.type === 2);
    const bytes = new Uint8Array(entry.content);
    return new DataView(bytes.buffer);
  }
  const word = stream('WordDocument');
  check(word.getUint16(0, true) === 0xa5ec && word.getUint16(2, true) >= 0xc1);
  const flags = word.getUint16(10, true);
  check(!(flags & 0x8100));
  const table = stream(flags & 0x200 ? '1Table' : '0Table');
  const count = word.getUint32(76, true);
  limit(count <= maxText);
  let offset = word.getUint32(418, true);
  const end = offset + word.getUint32(422, true);
  check(end <= table.byteLength);
  while (offset < end && table.getUint8(offset) === 1) offset += 3 + table.getUint16(offset + 1, true);
  check(offset < end && table.getUint8(offset) === 2);
  const length = table.getUint32(offset + 1, true);
  offset += 5;
  const n = (length - 4) / 12;
  check(offset + length === end && Number.isInteger(n) && n > 0 && table.getUint32(offset, true) === 0);
  limit(n <= 100000);
  const single = new TextDecoder('windows-1252');
  const wide = new TextDecoder('utf-16le', { fatal: true, ignoreBOM: true });
  const parts: string[] = [];
  let pos = 0;
  for (let i = 0; i < n && pos < count; i++) {
    const stop = Math.min(count, table.getUint32(offset + 4 * (i + 1), true));
    const raw = table.getUint32(offset + 4 * (n + 1) + 8 * i + 2, true);
    const compressed = !!(raw & 0x40000000);
    const start = (raw & 0x3fffffff) / (compressed ? 2 : 1);
    const bytes = (stop - pos) * (compressed ? 1 : 2);
    check(
      stop > pos &&
        Number.isInteger(start) &&
        start >= word.getUint32(24, true) &&
        start + bytes <= word.byteLength,
    );
    parts.push((compressed ? single : wide).decode(new Uint8Array(word.buffer, start, bytes)));
    pos = stop;
  }
  check(pos === count);
  // Keep field results, never field instructions (for example hyperlink targets).
  const fields: boolean[] = [];
  return parts
    .join('')
    .split(/([\x13-\x15])/)
    .map((chunk) => {
      if (chunk === '\x13') {
        limit(fields.length < 64);
        fields.push(true);
      } else if (chunk === '\x14') fields[fields.length - 1] = false;
      else if (chunk === '\x15') fields.pop();
      else if (!fields.includes(true)) return chunk;
      return '';
    })
    .join('')
    .replace(/[\r\x07\x0b]/g, '\n')
    .replace(/[\x00-\x08\x0e-\x1f]/g, '');
}

export function wordPages(data: Uint8Array, legacy: boolean) {
  const value = legacy ? doc(data) : docx(data);
  if (!value.replaceAll('〔公式请看原件〕', '').trim()) return [];
  const pages: string[] = [];
  for (const section of value.split(/\f|(?=^第.{1,10}[章节])/m)) {
    const text = section.trim();
    if (!text) continue;
    for (const page of text.match(/[\s\S]{1,2400}/gu) || []) {
      limit(pages.length < 10000);
      pages.push(page);
    }
  }
  return pages;
}
