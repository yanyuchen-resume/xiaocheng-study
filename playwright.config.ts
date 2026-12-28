export default {
  testDir: 'e2e',
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    timezoneId: 'Asia/Shanghai',
    launchOptions: { executablePath: process.env.CHROMIUM },
  },
  webServer: { command: 'npx vite preview --host 127.0.0.1 --strictPort', port: 4173 },
};
