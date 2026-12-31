import { wordPages } from './word';

self.onmessage = async ({ data }: MessageEvent<{ file: Blob; legacy: boolean }>) => {
  try {
    const pages = wordPages(new Uint8Array(await data.file.arrayBuffer()), data.legacy);
    self.postMessage({ pages });
  } catch (err) {
    self.postMessage({ error: err instanceof Error && err.message === 'limit' ? 'limit' : 'invalid' });
  }
};
