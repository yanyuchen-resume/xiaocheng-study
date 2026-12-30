# 小城 Study 设计系统

入口为 [main.ts](src/main.ts)。依次加载 [design.css](src/design.css) 的原版色板与布局、[layout.css](src/layout.css) 的通用排版、[system.css](src/system.css) 的控件与动效。新界面优先组合现有类和语义变量。不要复制学科页的颜色到其他页面。

## 参数

|用途|变量与取值|规则|
|---|---|---|
|品牌|paper #f0f3ee、ink #223328、sage #9bb3a1、clay #c97e61|沿用原 SVG 与色板|
|主题|bg、surface-1/2/3、surface-dock、primary、primary-container、on-primary、on-primary-container|四种强调色共享浅深模式。墨绿浅色主色 #3b6948，深色 #9fc9a8|
|文字|text-primary、text-secondary、body 1rem、caption .875rem、heading 1.125rem、strong 650|正文保留系统中文字体，辅助信息可以换行|
|状态|success、warning、danger、info 及对应背景|同时给文字，错误指出如何继续|
|间距|space-xs/sm/md/lg/xl 为 4/8/12/16/24px|同组紧凑，跨组留白|
|圆角|radius-xs/sm/md/lg/xl 为 10/14/20/24/28px，pill 为胶囊|卡片用 lg，移动面板用 xl|
|图标与触控|glyph 22px、touch 44px|复用 art.ts 线性图标。44px 为常用按钮最小高度，密集课表另测|
|层次|shadow-dock、导航 z-index 40、原生 dialog 顶层|卡片依靠底色分层。键盘焦点可见|
|时间|press、release、travel、expand、theme、reward|见 [动效说明](MOTION_DESIGN.md)|

## 组件选用

|任务|实现|注意事项|
|---|---|---|
|提交或次要操作|btn-primary、btn-tonal、chip、text-btn|等待时禁用重复请求。不可用时给原因|
|输入、选择、日期|input、textarea、select、原生 date/time|保留系统键盘、日历和键盘选择。强制色模式还原原生箭头|
|导入和恢复|FilePicker.vue|真实文件输入覆盖可见标签，每次读取后清空选择值，允许重试同名文件|
|分段与折叠|segment、button aria-pressed、details/summary|键盘可切换，摘要箭头表示展开|
|卡片与空状态|panel、stack、line、action-row、empty-box|操作行使用真实按钮，首页不填假任务|
|弹窗与底部面板|Modal.vue|679px 及以下底部对齐，阅读器全屏，宽屏居中。protect 用于表单，dirty 用于笔记|
|导航与快捷按钮|App.vue 的 nav-capsule、nav-track、quick-fab|当前位置由 aria-current 表达，快捷操作随页面变化|
|反馈与加载|role=status、role=alert、aria-busy、saved、feedback|保留可回看的行内提示。尚无通用 Toast 队列或骨架屏组件|

## 复查

改动后核对 320、360、390、1280px，深浅主题、125% 字号、键盘返回和减少动态效果。双重边框、正文横向溢出、错误只靠颜色表达都需要修正。视觉基线在 e2e 下的 snapshots 目录。先查看差异，再更新对应页面。
