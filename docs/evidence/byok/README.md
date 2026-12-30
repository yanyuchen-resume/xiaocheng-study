# BYOK 本地验收

2026-12-30 在 Linux arm64 运行。开发前基线 21 个单测和 16 个浏览器用例。新增 14 个单测和 5 个浏览器用例，原有用例保留，增加跳过新手引导和选择自定义服务商的操作。原有图像期望值未改动。

- [构建输出](build.log) 包含 Zod 注释处理警告，构建器移除该注释。没有新增运行时依赖。
- [单元测试](vitest.log) 与 [Chromium 回放](playwright.log) 使用合成数据。连接测试使用模拟响应。生产离线和备份测试使用真实浏览器存储。
- [启动器测试](launcher.log) 运行真实本机 HTTP，HTTPS 上游为内存夹具。检查浏览器、固定上游路由、流式返回、异常分类、跨来源、未知路径、缺凭据与重定向。
- [无凭据预检](preflight.log) 对四个官方 chat/completions 地址发 OPTIONS，Origin 取本机启动地址，仅声明 POST、authorization 和 content-type。保存状态与访问控制头，不传 Authorization 值或学习数据。真实模型调用为 NOT_VERIFIED。
- [手机引导](../../../e2e/byok.spec.ts-snapshots/welcome-360-linux.png) 和 [桌面引导](../../../e2e/byok.spec.ts-snapshots/welcome-1280-linux.png) 是 Chromium 截图，不能代替真机操作。
- [离线试用包](package.log) 在项目根目录用 bash docs/evidence/package-smoke.sh /mnt/data/study-byok-app.zip 回放，输入是试用包的解压副本。测试先安装缓存再断网，验证本机 PDF 文本阅读。
- [本次文件清单](files.txt) 以 d89cf74 为比较基准，A 是新增，M 是修改。复现命令与未验证事项见 [接入报告](../../byok.md)。
