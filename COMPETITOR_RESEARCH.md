# 备考教学技术研究 · 2026-12-31

小城基线 2598293。核对 [DSH-Grind 固定快照](https://github.com/SenmuuuuW/dsh-Grind/tree/71d59cd4f028cd6d5f5974f71ebde62ca93f2bb8)，package.json 为 0.4.2，CHANGELOG 含未发布条目。README 的体验描述不能说明 npm 包已含所有主线能力。NOTICE 将 MIT 代码与插画、字体及第三方组件分开。只参考设计，未复制代码、素材或测试数据。

|文档入口或关注点|快照中实际机制|小城基线与取舍|
|---|---|---|
|速通、零基础诊断|src/model/course/{sprint,level,gauge}.ts 分别理解总时间、跳过未知背景、按分堆和依赖分组装入预算。marksOf 缺印刷分可回退估值|StudyStart 只收目标和单点。小城只认确认时间，缺分不补分，不改课表|
|节奏、反馈、考前页|gauge.ts 的 paced、askBack、nextBlock 和 course/notes.ts。tests/gauge.test.ts 覆盖推进和导出|复用 Tutor 与停止状态，快捷操作写本地事件，练习与计分分离|
|历年卷、教材|model/book/exam.ts 用题号和卷键归堆，host/book/exam.ts 补题并定位，model/book/find.ts 查原页|沿用本机 PDF 与段落索引，统计去重，允许人工纠正|
|换你讲|model/lecture/retell.ts 记录原话、标注、遗漏和未评语句。client/lecture/views/retell-state.ts 管理交互|复述只作辅助，保留小城冻结和延迟验证|
|结构、数学|model/lecture/{ask,check}.ts 校验答案和动作，client/ui/tex.ts 禁止信任公式命令|不执行模型代码，限制组件类型，计算走程序|
|模型与上下文|host/own-model.ts 选择模型、超时回退，host/tutor/{protocol,guard}.ts 分隔协议和工具失败次数|保留 BYOK 单次同意与 buildContext 预算，不引入自动重试、自动换模型|

[上游 CI](https://github.com/SenmuuuuW/dsh-Grind/actions/runs/52727841367) PASS。核对工作流与 evidence/harness2/upstream-ci.jsonl，Linux Node 22/24 执行全套单测，Windows/macOS 执行播放器和 PDF 子集。已查 tests/sprint.test.ts、gauge.test.ts 夹具，另有 tests/book/exam.test.ts、retell-flow.test.ts。未逐项复跑上游测试，不能推定所有路径通过。README 自述曾用真实 DeepSeek 验证部分长期课、交互和复述，教材与往年卷等主要依赖模拟。独立真实模型复验 NOT_RUN。

小城已有 harness.freeze/grade、level、recurring 和 context.strategy。答卷冻结、重复与延迟有程序保护，错因依赖标注，策略提示无法保证模型按要求换讲法。planning.free 会排除课程、已约日程和有效计划，考试日保留。新增速通应只调整复习建议，不能据空档推断可用时间。基线测试见 evidence/harness2/baseline.log。
