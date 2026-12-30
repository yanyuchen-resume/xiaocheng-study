# 小城 Study 动效

参考 [Material 3 Motion](https://m3.material.io/styles/motion/overview) 和 [Apple HIG Motion](https://developer.apple.com/design/human-interface-guidelines/motion)。以下数字是本项目取值。涉及设备感受的判断仍需真机验证。

|交互|标准 / 简洁，毫秒|实现|
|---|---|---|
|按压 / 恢复|100 / 100，280 / 130|按钮缩到 .98，大卡 .988，禁用时无缩放|
|导航|400 / 160|固定四列，同一轨道按索引改变 translateX，浏览器从当前位置改向|
|页面|400 / 160 入，150 / 100 出|Vue Transition 同时进出。方向取自页序与学科深度，位移 12 / 4px，缩放 .995。退出项 inert 且不参与布局|
|对话框|400 / 160 入，150 / 100 取消|原生顶层，遮罩透明度过渡。窄屏位移三倍 step，阅读器微缩。确认成功直接卸载|
|折叠|430 / 160|支持 ::details-content 时过渡透明度，原生开合兜底|
|主题|320 / 120|主要容器颜色变化，原版页面底色沿用 dur-med|
|反馈|460 / 160|笔记保存和真实结果卡，避免在每个流式字符上动画|

soft 为 cubic-bezier(.2,.8,.2,1)，glide 为 (.22,1,.36,1)，settle 为 (.34,1.18,.45,1)。轻微回弹只用于反馈。标准进入透明度起点为 .6。简洁模式将 settle 换成 soft。

## 中断和降级

- 导航保持挂载。go 立即提交视图，nextTick 恢复一级页滚动。快点无需排队。离开旧页面时卸载请求组件，考试和跨窗口锁直接替换整个交互树。
- 对话框通过 showModal 管理焦点与背景。取消时等待自身 CSS transition 完成或取消。不会等待子元素的循环动画。不支持 @starting-style 的环境直接打开，缺少 getAnimations 时直接关闭。未实现拖拽跟手及退出途中反向拖回。
- 阅读器采用标题连续、原生对话框微缩和正文淡入。没有共享元素快照或动画库。流式跟随按帧合并，仅在最近对话区域滚动。
- motion.ts 在本机记录标准、简洁或减少。系统 prefers-reduced-motion 始终优先，关闭非必要过渡和按压缩放。减弱动效不会改变请求或答题时间。

## 采样方法

运行 npm run build 后执行 npm run e2e -- motion.spec.ts。测试用真实 Chromium 页面和脚本点击，取两次目标变化前后的坐标、连续帧时间戳、长任务和点击到下一次帧回调的间隔。原始数组见 evidence/ux/regression.log。帧间隔超过 33.34ms 只说明回调有间隔，不能推导屏幕丢帧数、触摸延迟或 Android GPU 性能。
