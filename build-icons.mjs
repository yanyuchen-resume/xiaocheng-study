// Render the supplied SVG directly at each target size. No screenshots or external resources.
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const svg = await readFile('public/icon.svg', 'utf8');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
try {
  const page = await browser.newPage();
  const outputs = await page.evaluate(async (source) => {
    const results = {};
    const xml = new DOMParser().parseFromString(source, 'image/svg+xml');
    const symbol = xml.documentElement;
    const [paper, shapes] = symbol.children;
    if (paper?.localName !== 'rect' || shapes?.localName !== 'g' || shapes.children.length !== 4)
      throw Error('Check the SVG structure before exporting the monochrome icon');
    paper.remove();
    for (const shape of shapes.children) shape.setAttribute('fill', '#000');
    const mono = new XMLSerializer().serializeToString(symbol);
    for (const [filename, size, artwork] of [
      ['icon-192.png', 192, source],
      ['icon-512.png', 512, source],
      ['apple-touch-icon.png', 180, source],
      ['favicon-32.png', 32, source],
      ['icon-monochrome-512.png', 512, mono],
    ]) {
      const image = new Image();
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(artwork);
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      canvas.getContext('2d').drawImage(image, 0, 0, size, size);
      results[filename] = canvas.toDataURL('image/png').split(',')[1];
    }
    return results;
  }, svg);
  for (const [filename, data] of Object.entries(outputs))
    await writeFile('public/' + filename, Buffer.from(data, 'base64'));
} finally {
  await browser.close();
}
