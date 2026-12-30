# 视觉尺度升级 · 对照与验收

基线 `18245af`，改动前后使用同一 Chromium（`chromium-1255`，Playwright 1.66）、同一时区
`Asia/Shanghai`、固定时间 2026-12-28 08:30、相同主题（深色）与视口（390×844、1280×844）。
截图由 `vite preview` 生产构建直接打开，跳过首次引导后切换四个主导航页，`animations:disabled`
未用于此处的手动截图；每页等待 600ms 后截取首屏。

## 文件

- `before/`：基线构建的首屏截图，8 张（390/1280 × 今日/课表/学习/设置）。
- `after/`：本次改版后的同条件截图，8 张。

## 验收记录

| 检查|结果|说明|
|---|---|---|
|生产构建|PASS|`npm run build`，service worker 重新生成|
|单元测试|PASS|`npm test` 54/54|
|横向溢出|PASS|320/360/390 宽四页及 125% 根字号下 `main.scrollWidth - clientWidth` 为 0|
|窄屏标题|PASS|320px 下封面标题 19px、页面副标题 14px，无单字换行|
|底部导航遮挡|PASS|页面底部留白 132px，根滚动 `scroll-padding-bottom` 132px；滚动后焦点可离开导航区|
|主题|PASS|沿用既有浅/深与四强调色 Token，无新增渐变、阴影或玻璃效果|
|课表可读性|PASS|课表格保持 20px 圆角与 12–13px 紧凑字号，不套用超大圆角|
|弹窗键盘|PASS（逻辑未改）|沿用 visualViewport 高度、原生 dialog 与未保存保护；只调整圆角、间距与字号|
|Playwright|见下|视觉基线已按预期更新；可安装性检查为基线既有环境失败|

Playwright 完整套件在本次环境中 41 项：40 项通过。`delivery.spec.ts` 的
`Chromium 安装条件和静态缓存` 返回 `in-incognito`，在独立基线工作树 `18245af` 上同样失败，
与本改动无关。`library.spec.ts` 的 PDF 阅读流接近 30 秒默认上限，补充根滚动留白后单独复跑
28.2 秒通过，全量复跑也通过；该测试耗时仍需在更慢设备上继续观察。
