import { test, expect } from '@playwright/test';

test('图标离线可用，品牌色、裁切安全区与单色透明层正确', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  const icons = await page.evaluate(async () => {
    const manifest = await (
      await fetch(document.querySelector<HTMLLinkElement>('link[rel=manifest]')!.href)
    ).json();
    const sources = [
      ...manifest.icons,
      ...Array.from(
        document.querySelectorAll<HTMLLinkElement>('link[rel=icon],link[rel=apple-touch-icon]'),
        (l) => ({ src: l.href, sizes: l.sizes.value }),
      ),
    ];
    return Promise.all(
      sources.map(async ({ src, sizes, purpose }) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const canvas = document.createElement('canvas');
        const w = (canvas.width = img.naturalWidth);
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, w, canvas.height).data;
        const pixel = (x: number, y: number) => {
          const j = 4 * (Math.floor(w * y) * w + Math.floor(w * x));
          return Array.from(data.slice(j, j + 4));
        };
        let safe = true;
        if (purpose?.includes('maskable')) {
          for (let i = 0; i < w * w; i++) {
            if (data[i * 4 + 3] !== 255) safe = false;
            if (
              Math.hypot((i % w) + 0.5 - w / 2, Math.floor(i / w) + 0.5 - w / 2) > w * 0.4 &&
              (data[i * 4] !== 240 || data[i * 4 + 1] !== 243 || data[i * 4 + 2] !== 238)
            )
              safe = false;
          }
        }
        return {
          name: new URL(img.src).pathname.split('/').pop(),
          sizes,
          actual: w + 'x' + canvas.height,
          purpose,
          safe,
          colors: [
            pixel(0, 0),
            pixel(0.38, 0.38),
            pixel(0.62, 0.38),
            pixel(0.38, 0.65),
            pixel(0.62, 0.65),
          ],
        };
      }),
    );
  });
  expect(icons.map((i) => i.name).sort()).toEqual([
    'apple-touch-icon.png',
    'favicon-32.png',
    'icon-192.png',
    'icon-512.png',
    'icon-monochrome-512.png',
    'icon.svg',
  ]);
  for (const i of icons) {
    expect(i.actual).toBe(i.sizes === 'any' ? '512x512' : i.sizes);
    if (i.name === 'icon-192.png' || i.name === 'icon-512.png') expect(i.purpose).toBe('any maskable');
    expect(i.safe).toBe(true);
    const dark = [34, 51, 40, 255];
    const black = [0, 0, 0, 255];
    expect(i.colors).toEqual(
      i.purpose === 'monochrome'
        ? [[0, 0, 0, 0], black, black, black, black]
        : [[240, 243, 238, 255], dark, [201, 126, 97, 255], [155, 179, 161, 255], dark],
    );
  }
});
