# 小城 Study 设计系统

入口为 [main.ts](src/main.ts)。依次加载 [design.css](src/design.css) 的原版色板与布局、[layout.css](src/layout.css) 的通用排版、[system.css](src/system.css) 的控件与动效。新界面优先组合现有类和语义变量。不要复制学科页的颜色到其他页面。

## 参数

|用途|变量与取值|规则|
|---|---|---|
|品牌|paper #f0f3ee、ink #223328、sage #9bb3a1、clay #c97e61|沿用原 SVG 与色板|
|主题|bg、surface-1/2/3、surface-dock、primary、primary-container、on-primary、on-primary-container|四种强调色共享浅深模式。墨绿浅色主色 #3b6948，深色 #9fc9a8|
|文字|text-primary、text-secondary、body 1rem、caption .9375rem、heading 1.5rem、strong 650|正文保留系统中文字体，辅助信息可以换行|
|状态|success、warning、danger、info 及对应背景|同时给文字，错误指出如何继续|
|间距|space-xs/sm/md/lg/xl 为 4/8/16/20/28px|同组紧凑，跨组留白|
|圆角|radius-xs/sm/md/lg/xl 为 16/20/28/36/40px，pill 为胶囊|小型控件 xs，普通卡片 md，卡片 lg，弹窗 xl|
|图标与触控|glyph 24px、touch 48px、主按钮 56px|复用 art.ts 线性图标。独立图标按钮 48px，密集课表另测|
|层次|shadow-dock、导航 z-index 40、原生 dialog 顶层|卡片依靠底色分层。键盘焦点可见|
|时间|press、release、travel、expand、theme、reward|见 [动效说明](MOTION_DESIGN.md)|

## 视觉尺度（大卡片、大文字、大圆角）

移动端页面左右留白 20px（320px 宽 16px，平板 24px），卡片内部留白 24px（设置行 22/24px），卡片间距 16–20px。页面标题 34px、区域标题 24px、卡片标题 22px，正文 16px、辅助 15px。所有尺度优先从下列 Token 取值，页面不重复硬编码。

| Token|实际取值|用途|
|---|---|---|
|`--type-page`|2.125rem / 34px|页面主标题|
|`--type-section`|1.5rem / 24px|区域标题、弹窗标题|
|`--type-card`|1.375rem / 22px|学科封面标题、卡片标题|
|`--type-body`|1rem / 16px|正文、输入、按钮|
|`--type-caption`|0.9375rem / 15px|辅助文字、说明|
|`--page-pad`|20px|页面左右留白|
|`--card-pad`|24px|卡片内部留白|
|`--card-gap`|18px|卡片网格间距|
|`--btn-height`|56px|主要按钮最小高度|
|`--chip-height`|44px|分类标签最小高度|
|`--icon-size`|48px|独立图标按钮、设置图标底|
|`--radius-xs`|16px|小型控件、课表格|
|`--radius-sm`|20px|输入相关小按钮、封面内小件|
|`--radius-md`|28px|普通卡片、输入框、对话气泡|
|`--radius-lg`|36px|大型卡片、学科封面、设置卡片|
|`--radius-xl`|40px|底部弹窗、引导卡、阅读页|
|`--radius-pill`|9999px|按钮、分类标签、底部导航、搜索框|

形态层次：大容器用饱满圆角矩形，普通卡片柔和圆角，输入控件中大圆角，按钮/标签/导航为胶囊，独立图标按钮为圆形。靠底色与明度差分层，不新增渐变、玻璃、发光或厚阴影。移动端学科书架双列（≥600px 三列，≥900px 四列）；课表内容仍以清晰为先，课程格保持 20px 圆角与紧凑字号。底部固定导航高 72px、FAB 64px，页面预留 132px 底部空间，并给根滚动容器设置 `scroll-padding-bottom`，避免遮挡焦点与点击目标。

## 组件选用

|任务|实现|注意事项|
|---|---|---|
|提交或次要操作|btn-primary、btn-tonal、chip、text-btn|等待时禁用重复请求。不可用时给原因|
|输入、选择、日期|input、textarea、select、原生 date/time|保留系统键盘、日历和键盘选择。强制色模式还原原生箭头|
|导入和恢复|FilePicker.vue|真实文件输入覆盖可见标签，每次读取后清空选择值，允许重试同名文件|
|分段与折叠|segment、button aria-pressed、details/summary|键盘可切换，摘要箭头表示展开|
|卡片与空状态|panel、stack、line、action-row、empty-box、setup-guide|操作行使用真实按钮，首页不填假任务；无学期/无课程用 setup-guide 引导，不保留空课表|
|弹窗与底部面板|Modal.vue|679px 及以下底部对齐，阅读器全屏，宽屏居中。protect 用于表单，dirty 用于笔记|
|导航与快捷按钮|App.vue 的 nav-capsule、nav-track、quick-fab|当前位置由 aria-current 表达，快捷操作随页面变化|
|反馈与加载|role=status、role=alert、aria-busy、saved、feedback|保留可回看的行内提示。尚无通用 Toast 队列或骨架屏组件|

## 复查

改动后核对 320、360、390、1280px，深浅主题、125% 字号、键盘返回和减少动态效果。双重边框、正文横向溢出、错误只靠颜色表达都需要修正。视觉基线在 e2e 下的 snapshots 目录。先查看差异，再更新对应页面。

## 学科对话页 · 预览 7

[chat.css](src/chat.css) 沿用现有主题与品牌色。标题、消息、输入区各占一行，消息独立滚动。输入区最大宽 760px，标题最大宽 1040px。两侧留白按视口宽度的 5% 计算，最少 14px，最多 40px。输入栏圆角 40px，按钮触控区域通常 48px，极窄屏标题按钮至少 44px。正文沿用当前字号，欢迎语在 1.7rem 到 2.45rem 之间。浅色和深色预览见 [evidence/chat](evidence/chat)。
