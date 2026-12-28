# 本地回归环境

2026-12-28。Linux aarch64，Node 24.22.3，npm 11.19.1。浏览器使用本机缓存的 Chrome for Testing 159.0.8154.6 headless-shell（1255），中文字体 Noto Sans CJK SC。执行目录为仓库根。

~~~sh
export CHROMIUM=$(echo ~/.cache/ms-playwright/chromium_headless_shell-1255/*/chrome-headless-shell)
npm run build
npm test
npm run e2e -- --timeout 15000
npm audit --omit=dev --json
~~~

输出分别见 build.log、vitest.log、playwright.log 与 npm-audit-prod.json。生产依赖报告是运行时点快照。构建日志保留 Zod 纯注解被移除的警告。原始探测见 ../baseline；正式版 8 张截图为 e2e/ui.spec.ts-snapshots，基于已审阅的空状态固定时钟回放。两组截图分开管理，未对模拟内容与真实档案声称逐像素一致。所有浏览器测试使用新建的隔离本地档案；供应商接口为拦截响应。未在其他浏览器、Android 安装环境、真实模型服务或真实学校导出集上验证。
