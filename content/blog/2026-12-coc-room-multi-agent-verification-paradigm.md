---
slug: 2026-12-coc-room-multi-agent-verification-paradigm
date: 2026-12-25
title_zh: 2500 个绿灯单测依然满屏 Bug？我们在全栈 TRPG 引擎里实测出的多智能体工程与除错范式
title_en: "2,500 Green Unit Tests and Still Broken: A Multi-Agent Verification Paradigm from Building a Full-Stack TRPG Engine"
summary_zh: 当大模型写代码的速度提升十倍后，软件工程真正的瓶颈变成了「闭门造车的产品假想」与「跨模块接缝处的静默断裂」。本文复盘我们在跨 Python、Rust、TypeScript 与 React 的联机跑团工具 CoC Room 中，通过真实对照实验打磨出的一套高信噪比工程范式。
summary_en: When LLMs write code ten times faster, the real bottleneck shifts to hallucinated product ergonomics and silent seam failures across untouched neighbors. Here is the five-stage multi-agent engineering workflow we distilled while building CoC Room.
tags: [CoC Room, Multi-Agent, Software Architecture, Testing, UX Design]
---
<!-- lang:zh -->

用多智能体（Multi-Agent）做中型以上的全栈项目时，很多开发者都会经历一个极其割裂的时刻：

> 终端里 **2,500+ 项单元测试、类型检查、跨语言 Schema 校验全部绿灯通过**，甚至自动化无头浏览器跑完主流程也是 `0 console errors`；但只要真人一打开界面、拖进一份真实的 32 页繁体 PDF 剧本开始试玩，**不到十分钟就能骂出十七八个致命体验和接缝 Bug**。

为什么「红蓝对抗做了、自动化测试写了、独立盲审（Blind Critic）也跑了」，产出的东西依然像闭门造车？

在开发联机克苏鲁跑团工具 **CoC Room**（技术栈横跨 Python 模组解析管线 + PyInstaller 冻结 Sidecar + Rust Tauri 桌面容器 + TypeScript Zod 共享协议 + WebRTC/WebSocket 权威状态机 + React 双端界面）的过程中，我们专门停下纯功能堆砌，拿两次真实大型重构做了一场对照实验，最终收敛出一套真正能大幅降低错误率、同时让产品回归“人味”的五段式范式：

1. **事前三明治（Pre-Code Sandwich）**：`Round 1 技术红蓝对抗` → `人类 /grill-me 决策树拷问` → `Round 2 架构冻结红蓝`
2. **事后双臂巡检（Post-Landing Dual-Arm Sweep）**：`一跳未改邻居波及审计（1-Hop Ripple Audit）` + `实弹跨页连环画看图挑刺（Visual UX Critique）`
3. **收敛熔断机制（Blind-Critic Circuit Breaker）**：识别无状态盲审的「三段收益衰减曲线」，在黄金拐点果断截断，拒绝无限死磕。

---

## 一、第一组问题：`/grill-me` 和「红蓝对抗」到底谁先谁后？各自擅长什么？

很多人习惯一上来先跟 AI 做交互式访谈（`/grill-me`），聊完直接派 Agent 写代码；或者反过来，完全不跟人对齐，直接让 Red Team 和 Blue Team 两个高推理模型互搏出方案就开干。

我们在项目里把这两种手段拆开做了严格对比，发现它们的**能力象限几乎完全正交**：

| 维度 | 纯 AI 红蓝对抗（Red / Blue Consensus） | 人类交互式拷问（`/grill-me` + 领域调研） |
| :--- | :--- | :--- |
| **核心视角** | **代码与状态机视角**（防御性、完备性、不变量） | **真实人类心智与心流视角**（做减法、直觉、场景感） |
| **最擅长抓什么** | 跨语言契约断层、并发竞态、数据丢失、物理文件暗礁 | 伪需求、反人类交互复杂度、把内部数据结构直接糊到 UI 上 |
| **真实抓获的高光案例** | ① 发现真实《死去的房客》PDF 第 21–31 页是无数字文本的扫描角色卡、第 8 页双栏混排，纯文本标题过滤必崩；② 抓出 SQLite 与浏览器 IndexedDB 双向镜像会导致版本分裂，必须走单一权威 CAS 事务；③ 抓出私发线索若原地扩权为公开会破坏断线重连的事件回放确定性。 | ① 砍掉把「跑团辅助 / 主持参考」拆成两个入口的伪概念，保留 100% 底层管线而合并门面；② 指出《死去的房客》「准备开始」是给主持人看的规则教学而非第一幕调查场景，确立独立 Session-0 入场仪式；③ 借鉴 CCFOLIA 实战模型，把被“当前幕”锁死的人物和线索解放为「全局持久牌堆 + 当前地点软置顶」。 |
| **致命盲区** | **缺乏人类模态体感**：不会质疑“为什么要让用户填这么多框”，甚至为了防守边界把交互越加越重。 | **看不见底层暗礁**：人类在拍板“直接渲染原版 PDF”时，不会预知现有资产表 `CHECK` 约束只允许图片和音频、也不知 `WeakMap` 跨进程会丢蓝图。 |

### 实测最佳顺序：为什么是「`/grill-me` 定心流 → 红蓝炸暗礁」的三明治结构？

如果**只做 `/grill-me` 不做红蓝冻结**，拍板出来的漂亮产品方案一进并行开发，就会撞上「原 PDF 写不进资产表」「多人同时抢同一张预设角色卡把别人的秘密动机全套出来」这种底层架构雷，导致写到一半返工改协议。

反过来，如果**先做红蓝对抗再直接写代码、跳过人类 `/grill-me`**，AI 会把一个本身方向就别扭的设计实现得“无比严密但极其难用”——比如用最严谨的状态机把线索死死锁在“第一幕”里，导致跑团时玩家提前去了书店，主持人却发不出书店的线索。

**最优工程流**：

```text
[1. 真实痛点与翻车现场采样]
          │
          ▼
[2. /grill-me 决策树 + 领域标杆调研]  ──► 做减法，锁定人的真实使用心流
          │
          ▼
[3. 红蓝架构冻结审查 (Red xhigh + Blue high)]  ──► 拿真实语料与源码排爆 P0 暗礁 + 划分独占文件域
          │
          ▼
[4. 无交集文件域并行编码 (Disjoint File-Ownership Tracks)]
```

> **实战技巧：怎么把 `/grill-me` 用出十倍效果？**
>
> 不要拿 `/grill-me` 让 AI 凭空脑补 UI。最有效的用法是：**先喂入真实使用翻车现场（哪怕是碎碎念的吐槽），要求主模型先查清源码根因、再去调研成熟竞品（如跑团领域的 CCFOLIA / Quest Portal）的真实工作流，最后沿着决策树一次只问一个有推荐首选项的单选题**。

---

## 二、第二组问题：为什么 2,505 个单测全绿，用户一打开还是满屏 Bug？

在初版重构合并时，3 条并行实施轨跑出了 **Python 1,437 项 + 协议 590 项 + 桌面 478 项 = 2,505 项测试全绿，0 编译错误**。按传统 CI 标准，这已经可以打包发布了。

但在提交前，我们没有直接收工，而是实验了两条全新的**落地后检查臂**——结果当场抓出了 **19 个单测完全失明的真实缺陷**！

### 失明根因 1：单元测试只测“改过的文件”，不测“一跳之外没改的邻居”

当你重构了模块 `A`（比如给模组阅读器增加了零偏移原文切片能力 `sourceText`），实施 Agent 会把 `A` 自己的单测写得滴水不漏。但仓库里**距离 `A` 一跳（1-Hop）但本次没被修改的邻居组件 `B` 和 `C`**：

- 有的在中间层组件转发 props 时**漏传了 `sourceText`**，导致深层子组件依然回退显示丑陋的 `src-c457...` 机器 ID；
- 有的远端角色入口绕过了新加的权威读取函数，直接读了本机未校验的旧缓存；
- 有的协议层明明把字节上限放宽到了 `6,000,000` UTF-8 字节，隔壁发送函数却还留着旧的 `4,000,000` 字符截断，导致 4.5MB 的纯英文原文被无故丢弃。

这就是 **「一跳邻接波及审计（1-Hop Ripple Audit）」** 的威力：**强制要求审查 Agent 从本次 `git diff` 的文件出发，向外走一跳，专门检查所有读取、转发、消费这些变更但自身未被修改的邻居文件**。

### 失明根因 2：JSDOM 与脚本断言看不见“视觉挤压”与“工程黑话裸奔”

更震撼的是第二条检查臂——**主模型亲自读取真实多页语料在浏览器里跑出来的连环画截图（Visual UX Critique）**。看一眼真实像素图，5 秒钟就抓出了任何 DOM 文本断言都觉得“没毛病”的硬伤：

1. **规格代号直接当标题上线**：架构文档里的内部昵称 `纯净 KP 备团台` 和 `模组解析入库车间` 被原封不动写进了页面标题（单测甚至还专门写了 `getByText("纯净 KP 备团台")` 来证明自己“正确”！）；
2. **双栏挤压惨案**：`1440px` 宽屏还好，一旦扣掉左侧 `224px` 导航栏、打开右侧 `460px` 原文栏，在 `1024px` 窗口下左边卡片被挤成只有 `220px` 宽的一溜竖条——因为代码判断的是 `window.innerWidth` 而不是工作区容器的 `ResizeObserver` 实测宽度；
3. **跨页动线断层**：从备团台点「以此模组开团」建房进去，房主竟然还是“未分工”状态，导致顶部的“查看备团资料”按钮直接隐藏，还得自己多点一次选身份才能看到刚带进来的模组；
4. **大文件实弹性能坍塌**：测试夹具里只有 `1 场景 · 1 NPC` 的迷你 JSON，`<textarea>` 秒开；一换成真实解析出来的数 MB 剧本 JSON，受控大字符串直接卡死主线程白屏。

---

## 三、关键陷阱与破局：无状态盲审的「收益衰减曲线」与熔断机制

在实验无状态独立盲审（`ephemeral: true` 的 `blind-critic`，每次不带历史记忆、只对照 `SPEC` 挑刺）时，我们还观察到了一个非常有意思的工程现象——**如果不设熔断条件，无状态盲审永远不会给你签 `PASS`**！

我们统计了连续多轮盲审抓出的问题性质演变：

| 盲审轮次 | 有效信号占比 | 信号密度分布 | 抓获问题的典型性质 |
| :--- | :--- | :--- | :--- |
| **第 1 轮** | **95%** | `███████████████████░` | **黄金高收益区**：无证据消歧放行、UTF-8 字节与字符上限冲突、结局条件把内部 `v2_...` ID 漏到前端 |
| **第 2 轮** | **85%** | `█████████████████░░░` | **黄金高收益区**：`224px` 侧栏宽度挤压、一跳兄弟组件漏传字段、跨页状态残留 |
| **第 3 轮** | **55%** | `███████████░░░░░░░░░` | **契约加固区**：根视图统一清洗、并发切换基线版本号校验、摘录与偏移不一致时的防错定位保护 |
| **第 4 轮** | **20%** | `████░░░░░░░░░░░░░░░░` | **边际递减区**：极端罕见交互组合下的防御性兜底 |
| **第 5 轮+** | **5%** | `█░░░░░░░░░░░░░░░░░░░` | **对抗性合成幻觉区**：假想“万一用户手工在 JSON 里把一把刀起名叫 `v2_item_007`”或抠字面措辞差异判 `FAIL` |

当代码里已经找不到真实数据链路 Bug 时，为了履行“挑刺”职责，无状态盲审会开始**在脑中构造极端的人工毒化输入**——比如：“万一有人手工在 JSON 里把一把刀的公开名字就起名叫 `v2_item_007`，道具栏岂不是会显示 `v2_item_007`？”或者抓住提示词里一句概括性的转述与底层字段名的字面差异判 `FAIL`。

**工程启示（盲审熔断铁律）**：

1. **严格区分「真实管线可达路径（Pipeline-Reachable）」与「人工毒化字面量注入」**；
2. **给盲审设定 2～3 轮收敛熔断预算**：前两轮修完一跳邻居和实测截图问题后，第三轮只收阻断级真实数据流缺陷，随后立即落盘锁定检查点，把算力投入下一阶段真实语料实测，绝不陷入“死磕过不了的盲审”的无限内耗。

---

## 四、总结：可直接复用的五步多智能体工程 SOP

如果你也在用多智能体开发交互密集的复杂软件，这套经过实战检验的 SOP 可以直接拿去用：

1. **真实痛点 + `/grill-me` 做减法**：先拿真实复杂语料（而不是 Hello World 样例）试玩，调研领域内最受用户喜爱的标杆工具，用一次一题的决策树把产品动线拍扁、做减法。
2. **编码前跑一轮高算力红蓝架构冻结**：在写代码前，让 Red / Blue 拿着真实文件（比如真实的双栏扫描 PDF 和真实 SQLite 库结构）排爆所有跨层 P0 暗礁，并划定**零交集的独占文件所有权（Disjoint `ownedFiles`）**。
3. **分波次无锁冲突并行实施**：主控上下文绝不亲自读几千行大源码消耗注意力，只看结构化回执与 `diffAudit.withinScope`；可并行的独立实验（如真实语料烘焙、多语言 A/B 实验）放进隔离沙盒与主线代码同步跑，榨干墙钟时间。
4. **落地后必跑「1-Hop 未改邻居巡检 + 真实大语料多模态看图挑刺」**：单测全绿只是起点，向外查一跳未改消费者，并用多模态眼睛亲自看真实长文本与大文件渲染出来的截图。
5. **2～3 轮盲审熔断收口**：吃掉前两轮 90% 的高价值信号，识别对抗性边际递减拐点，干净提交保存点。

<!-- lang:en -->

Anyone using multi-agent workflows on a medium-to-large full-stack codebase eventually hits a surreal disconnect:

> Your terminal reports **2,500+ green unit tests, clean TypeScript builds, and passing cross-language schema checks**, and even headless browser runs report `0 console errors`—yet the moment a real human opens the app and drops in a real 32-page Traditional Chinese campaign PDF, **they hit a dozen jarring UX and integration bugs inside ten minutes**.

Why does software still come out feeling brittle when you already ran adversarial Red/Blue reviews, automated test suites, and independent Blind Critics?

While building **CoC Room**—a multiplayer *Call of Cthulhu* virtual tabletop spanning a Python document-parsing pipeline, a frozen PyInstaller sidecar, a Rust/Tauri desktop shell, shared TypeScript/Zod protocols, a WebRTC/WebSocket authoritative room engine, and a React UI—we paused pure feature work and ran controlled comparisons across two major refactors. What emerged is a high-signal five-stage paradigm that cuts defect rates dramatically while keeping the product grounded in human ergonomics:

1. **The Pre-Code Sandwich**: `Human /grill-me Decision-Tree Interview` → `Adversarial Red/Blue Architecture Freeze`
2. **The Post-Landing Dual-Arm Sweep**: `1-Hop Untouched-Neighbor Ripple Audit` + `Real-Corpus Visual UX Critique`
3. **The Blind-Critic Circuit Breaker**: Recognizing the three-phase diminishing-returns curve of stateless blind verification and cutting off before synthetic nitpicking begins.

---

## 1. `/grill-me` vs. Adversarial Red/Blue Consensus: Who Goes First, and What Does Each Catch?

Developers often do one of two extremes: either interview the user (`/grill-me`) and immediately dispatch coding agents, or skip human alignment entirely and let Red Team and Blue Team high-reasoning models debate an architecture straight into code.

When we isolated and compared both techniques on the same codebase, we found their **capability quadrants are nearly orthogonal**:

| Dimension | Pure AI Red / Blue Consensus | Human Interactive Interview (`/grill-me` + Domain Research) |
| :--- | :--- | :--- |
| **Core Lens** | **State-machine & invariant lens** (defensiveness, completeness, determinism) | **Human mental-model & flow lens** (subtraction, intuition, theatrical feel) |
| **Best At Catching** | Cross-language contract drift, race conditions, data loss, physical file pitfalls | False requirements, over-engineered forms, leaking raw internal schemas onto the UI |
| **Real Catches in CoC Room** | ① Spotted that pages 21–31 of a real PDF were scanned character sheets with zero digital text and page 8 had two-column flow, breaking naive heading filters; ② Caught split-brain risk between SQLite and IndexedDB without a single CAS authority; ③ Proved that mutating a private clue into public in-place breaks deterministic reconnect replay. | ① Collapsed a confusing two-door module UI into one clean surface while preserving 100% of the two-mode backend pipeline; ② Recognized that a module's opening tutorial chapter is Keeper prep rather than Scene 1, creating a dedicated Session-0 lobby ritual; ③ Replaced rigid act-locked NPCs/clues with CCFOLIA-style global persistent decks plus soft location pinning. |
| **Fatal Blind Spot** | **Zero human sensory feel**: never asks "why force the user through all these boxes?" and often adds UI friction to defend edge cases. | **Invisible infrastructure reefs**: deciding "just render the original PDF" does not reveal that the SQLite asset `CHECK` constraint only permits images/audio or that `WeakMap` drops state across processes. |

### The Optimal Sequence: Why Lock Human Flow First, Then Detonate Technical Reefs

If you **only run `/grill-me` without a Red/Blue architecture freeze**, a clean product design slams into hidden database constraints and protocol race conditions halfway through parallel coding, forcing expensive schema rework.

Conversely, if you **run Red/Blue consensus straight into code without `/grill-me`**, agents build an airtight, mathematically sound implementation of an ergonomic mistake—like locking clues strictly inside linear act numbers so a Keeper cannot hand out a bookstore clue when players visit early.

```text
[1. Real Friction & Failure Sampling]
          │
          ▼
[2. /grill-me Decision Tree + Domain Benchmark Study]  ──► Subtract noise; lock human mental flow
          │
          ▼
[3. Red/Blue Architecture Freeze (Red xhigh + Blue high)]  ──► Detonate P0 reefs against real files + assign disjoint ownedFiles
          │
          ▼
[4. Parallel Implementation on Disjoint File-Ownership Tracks]
```

> **Practical Tip: Getting 10x Signal Out of `/grill-me`**
>
> Never use `/grill-me` to let an AI brainstorm UI in a vacuum. Feed real playtest failures first, have the lead model trace root causes in the code and study battle-tested domain tools (such as CCFOLIA or Quest Portal for TRPGs), and walk a decision tree **one multiple-choice question at a time with a recommended default**.

---

## 2. Why 2,505 Unit Tests Were Green While the App Was Still Broken

When our three parallel implementation tracks merged, **1,437 Python tests + 590 protocol tests + 478 desktop tests = 2,505 tests passed with zero build errors**. By traditional CI standards, it was ready to ship.

Instead of stopping there, we ran two post-landing sweeps—and immediately uncovered **19 real user-facing bugs that unit tests were completely blind to**.

### Root Cause 1: Unit Tests Check Modified Files, Not 1-Hop Untouched Neighbors

When an implementation agent refactors module `A` (say, adding zero-offset `sourceText` slicing to the module reader), it writes thorough unit tests for `A`. Meanwhile, **untouched 1-hop neighbors `B` and `C`** quietly break at the seam:

- An intermediate wrapper component forgot to forward `sourceText` in its props, causing leaf cards to fall back to raw internal IDs like `src-c457...`;
- A remote character loader bypassed the new authoritative getter and read stale unvalidated local cache;
- The shared protocol raised the payload cap to `6,000,000` UTF-8 bytes, while an untouched sibling sender kept an old `4,000,000`-character slice, silently truncating large English modules.

That is why a **1-Hop Ripple Audit** works so well: **start from `git diff`, step exactly one hop outward to every untouched caller, prop forwarder, and shared-store sibling, and audit every seam.**

### Root Cause 2: JSDOM Assertions Are Blind to Visual Crushing and Leaked Spec Jargon

Our second post-landing arm—**multimodal inspection of real browser screenshots loaded with a full multi-page campaign**—caught four classes of bugs in five seconds that every DOM assertion passed:

1. **Internal spec nicknames shipped as page headings**: architecture codenames from the design doc were pasted verbatim into `<h1>` tags—and unit tests proudly asserted `getByText(...)` on those exact internal nicknames;
2. **Two-pane layout crushing**: at `1024px` viewport width, subtracting a `224px` sidebar and a `460px` source drawer crushed the main cards into a `220px` vertical sliver because responsive breakpoints checked `window.innerWidth` instead of the workspace container's `ResizeObserver` width;
3. **Cross-page state gaps**: clicking "Start Room with This Module" from the prep reader dropped the host into an unassigned seat state that hid the prep drawer button until they clicked an extra role toggle;
4. **Real-payload main-thread stalls**: test fixtures used a tiny `1 scene, 1 NPC` JSON that opened instantly in a controlled `<textarea>`, whereas a real multi-megabyte parsed module froze the main thread on render.

---

## 3. The Stateless Blind-Critic Trap: Diminishing Returns and the Circuit Breaker

While running stateless independent verifiers (`ephemeral: true` `blind-critic` runs with zero memory of prior rounds, grading strictly against numbered `SPEC` clauses), we observed a striking pattern: **without a circuit breaker, a stateless Blind Critic will almost never sign `PASS` forever**.

Tracking defect quality across consecutive rounds revealed a clear three-phase decay curve:

| Critic Round | Actionable Signal | Signal Density | Typical Findings |
| :--- | :--- | :--- | :--- |
| **Round 1** | **95%** | `███████████████████░` | **Golden Zone**: unverified alias merges, UTF-8 byte vs. char cap mismatch, internal `v2_...` IDs leaking into UI conditions |
| **Round 2** | **85%** | `█████████████████░░░` | **Golden Zone**: `224px` sidebar squeeze, 1-hop sibling prop drops, cross-page transition residue |
| **Round 3** | **55%** | `███████████░░░░░░░░░` | **Hardening Zone**: root-view sanitization, CAS baseline revision checks, offset-mismatch fallback guards |
| **Round 4** | **20%** | `████░░░░░░░░░░░░░░░░` | **Diminishing Zone**: defensive guards for rare edge-case combinations |
| **Round 5+** | **5%** | `█░░░░░░░░░░░░░░░░░░░` | **Synthetic Hallucination Zone**: inventing poisoned inputs ("what if a user manually names a dagger `v2_item_007` in raw JSON?") |

Once real pipeline bugs are exhausted, a stateless critic tasked with finding flaws starts inventing **adversarial synthetic literals**—or flagging harmless wording paraphrases between prompt prose and internal field names.

**The Blind-Critic Circuit Breaker Rule**:

1. **Separate pipeline-reachable paths from manually poisoned literal injection**;
2. **Cap stateless blind review at 2–3 rounds**: harvest the 90%+ high-value defects in Rounds 1–2, accept only true data-flow blockers in Round 3, commit a clean checkpoint, and move compute into real-corpus human/live testing.

---

## 4. Summary: A Reusable Five-Step Multi-Agent Engineering SOP

If you are building interaction-heavy software with multi-agent orchestration, this five-step loop transfers directly:

1. **Real Friction + `/grill-me` Subtraction**: Playtest with ugly real-world files (never toy fixtures), study the best tools in your domain, and flatten user flows one multiple-choice decision at a time.
2. **Pre-Code Red/Blue Architecture Freeze**: Have Red and Blue reviewers inspect real files and schemas to clear cross-layer P0 reefs and lock **disjoint `ownedFiles`** before a single line of implementation is written.
3. **Lock-Free Parallel Wave Execution**: Keep multi-thousand-line files out of the coordinator's context window; rely on scoped receipts and `diffAudit.withinScope`, while running corpus benchmarks in isolated worktrees in parallel.
4. **Mandatory 1-Hop Neighbor Audit + Real-Corpus Visual Critique**: Treat green unit tests as the starting line—audit untouched 1-hop consumers and visually inspect real screenshots with real long-form data.
5. **2–3 Round Blind-Critic Circuit Breaker**: Capture the high-signal early rounds, cut off synthetic tail nitpicking, and ship verifiable checkpoints.
