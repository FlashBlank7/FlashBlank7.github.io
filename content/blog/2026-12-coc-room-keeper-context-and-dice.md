---
slug: 2026-12-coc-room-keeper-context-and-dice
date: 2026-12-10
title_zh: 怎么管住 AI 主持人的大嘴巴和假骰子：CoC Room 的剧本切片与检定账本
title_en: Stopping an AI Game Master from Blabbing Spoilers and Faking Dice Rolls
summary_zh: 把整本跑团模组直接塞进长上下文，除了每局烧掉八美金，还会收获一个开场五分钟就把幕后黑手顺嘴秃噜出来的 AI。记一下后来怎么拆剧本、隔房间、锁骰子的。
summary_en: Dumping a whole RPG campaign book into a long context window burned $8 a session and produced an AI Keeper that casually spoiled its own plot twists. Here is how I put blinders and a dice ledger on it.
tags: [CoC Room, AI Agent, LangGraph, Context Engineering]
---
<!-- lang:zh -->

刚开始给 `CoC Room` 写 AI 主持人（KP）和 AI 调查员队友的时候，我干过一件特别省事但也特别蠢的事：仗着现在大模型上下文窗口动不动十几万，我直接把整本跑团模组和厚厚一摞规则摘要全塞进了系统提示词里，心想模型读完全书总能主持明白了吧。

跑了两把我就老实了，简直是灾难现场：

第一是肉疼。跑团一局下来随随便便上百次发言和检定，每次调用都把整本模组重新喂一遍，按主流 API 价格折算一局能烧掉 **8.6 美金**左右。

第二是管不住嘴。大模型一旦开了全知上帝视角，根本分不清“背景设定里写的真相”和“玩家眼下才走到哪一步”——调查员刚在客厅坐下喝口茶，AI 主持人描着描着环境，顺嘴就把二楼锁着的抽屉里有本日记、甚至幕后黑手的名字当修辞给秃噜出来了。

第三是骰子全乱套。有时候玩家在聊天框里敲一句“我侦查投出了 1（大成功）！”，模型居然真信了；有时候模型兴致来了，一句话里连着追讨三次同一种检定，或者干脆自己脑补一个点数替玩家判成功。

后来折腾了好几周，基本都在干同一件事：**把不该让模型看见的东西死死捂住，把不该让模型做主的算术收归代码管。**

![CoC Room 桌面端跑团画面](/assets/projects/coc-room-gallery.png)

## 第一刀：先把乱七八糟的 Word 和 PDF 模组拆碎验伤

网上能找到的跑团模组排版千奇百怪，规整一点的是 `.docx`，糙一点的是排得密密麻麻的 PDF，甚至还有纯扫图版本。直接拿原文做粗糙的固定字数切块（RAG 最常见的那种切法）在跑团里很难用，因为一条线索的触发条件和它指向的 NPC 往往隔着好几页，硬切一刀就把逻辑切断了。

现在的导入管线分两步走：`inputs.py` 先把 Word 的标题层级、段落、表格扒出来，碰到 PDF 则按文字密度区分电子版、低文本页和扫描页（扫图页可以先渲染成图片留给人工核对）；接着交给一套 LangGraph 流程（`workflow.py` 和 `v2_pipeline.py`）抽成结构化的场景、人物、线索和连接关系。

因为吃够了模型在抽取阶段“自由发挥编剧情”的亏，我在校验层加了个死硬的卡口：**抽出来的每条关键证据都必须附上它在原文里的 `UTF-16` 字符起止坐标**。校验脚本拿坐标回原文一比对，跨度越界或者指向了不存在的实体 ID，整行直接丢进隔离区等人工修，绝不让脏数据混进正式开局的图谱里。

## 第二刀：每回合只喂“眼前的两幕戏”，但把全局死线钉死

图谱干净了，开局以后每回合喂多少内容就成了个平衡活。

玩家在绝大多数回合里，其实只跟当前所在的房间、眼前的两三个物件打交道。于是我在 `keeper-scene-context.ts` 里做了一个很克制的筛选器：每回合只根据当前位置、最近几句玩家意图以及实体连线，挑出 **2 个最核心的活跃场景** 打包进 `keeper-prompt-context.ts`，还没解锁的远期房间和关底实体干脆不进提示词。

但刚开始切得太猛，又切出了新毛病——克苏鲁模组里经常有全局倒计时，比如“午夜十二点邪教仪式自动完成”，或者满足某个全局条件直接触发撤离结局。如果只看眼前这间卧室，主持人跑着跑着就把半夜十二点要炸房子的事忘干净了。

解决办法也不复杂：把**全局死线（deadlines）、复活/退场规则、结局触发条件**单独抽出来当常驻薄片，不管切到哪个房间都一直钉在主持人的上下文顶上。拿 4 段历史跑局做离线回放对比的时候，光靠“两幕活跃场景 + 常驻全局条件”这一刀，喂给主持人的上下文 JSON 字节数就直接缩水了 **42.7%–51.6%**。

## 第三刀：分头行动时，给 AI 队友戴上眼罩

跑团最有意思也最容易穿帮的时刻就是“分队”——张三去地下室撬锁，李四留在阁楼翻书。要是同桌带了 AI 调查员队友，全桌共用一份聊天记录就会变成大型开天眼现场。

我在 `qa/ai-knowledge-20261128` 里专门拉了 **12 组分队对照测试**：旧的共享整桌上下文做法里，另一间屋子拿到的完整证词在 **12/12** 的测试里全都原封不动进了不在场 AI 调查员的输入提示词——虽说模型受限于角色扮演指令、嘴上忍住没直接剧透出来，但看它接下来的行动倾向，明显已经在顺着隔壁屋的答案往回找补了。

后来在 `keeper-perception-delivery.ts` 里把所有叙事、线索和检定结果改成了按座位投递：谁在那个房间、谁在场听见了，才往谁的上下文里塞。重跑同样的 12 组测试，跨房间完整证词混入直接降到了 **0/12**。

顺手还在 `table-handoff.ts` 里治了一下 AI 队友爱抢话的毛病。以前每过一个事件所有 AI 都想插一嘴，吵得要命还白烧 Token；现在开启交棒校验后，只有主持人的原话里真点到了某个座位的名字，才轮到它接话。主动选择原地待命的 AI 会直接睡过去，除非撞上眼前危险、被人当面点名、自己刚投的骰子出了结果、换了地点，或者攒够了三个关键可见节点，否则绝不诈尸。

![CoC Room 跑团对话与右侧骰子入口](/assets/projects/coc-room-chat.png)

## 第四刀：骰子只认账本，不认嘴炮

最后一块硬骨头是检定。大模型天生不擅长老老实实等外部状态——你要是不拦着，玩家在输入框敲一句“我投了个大成功”，模型顺杆爬就开始播报开门动画了；或者一件事明明刚投失败过，玩家换个句式再问一遍，模型又让人重投一次。

为了彻底断掉这种念想，我写了 `keeper_check_ledger.py` 当铁面会计：

* 主持人要求做某项技能检定时，系统生成一条带请求 ID 的待决记录；
* 只有主机真正执行掷骰并落盘了 `dice.result` 事件，两边按请求 ID 和结算 ID 对上号，这笔账才算结清，点数才会写进下一轮提示词；
* 纯聊天文本里喊破喉咙的“我出了 1”，在账本里查无此单，模型根本收不到有效结算信号；已经挂着同场景同类检定的时候也会被门控拦住，防住死循环重投。

## 算总账：到底省了多少钱？

把上面这几刀（双场景切片、按需唤醒休眠队友、检定账本防重投）全合进去之后，我拿同一局游戏里的 **114 个决策时刻**（包含 60 次主持人决策和 54 次 AI 队友发言）做了新旧版本逐点对照：

* 按同样的公开 API 单价折算，整桌跑下来的估算费用从旧版的 **\$8.60** 掉到了 **\$1.81**，省掉了 **78.9%**；
* 如果保留这 60 次主持人决策的实测开销不变，只重跑预筛选后的 **38 次**真正有必要开口的队友回合，整桌估算费用能压到 **\$1.68**（省 **80.5%**）；
* 另外我还单独跑过一局完整端到端测试，在第 119 条事件提前结案退场，整局只花了 **\$1.07**（比旧版省 **87.5%**）——不过得老实注一笔，那局因为走上了提前撤离的分支、总回合数本来就短一截，不能全算成上下文瘦身的功劳。

折腾完最大的感受其实挺朴素的：想让多智能体在长局游戏里不发疯，靠写八百字“请你务必不要剧透、请你严格遵守规则”的咒语基本没用。代码能替它捂住眼睛的地方别考验它的自觉，账本能卡死的数字别留给它自由发挥，比调什么花哨提示词都管用。

<!-- lang:en -->

Early on while building the AI Keeper (game master) and AI investigator teammates for `CoC Room`, I took the laziest shortcut available: modern models boast massive context windows, so I shoved the entire campaign module and a fat stack of rule summaries straight into the prompt and hoped the model would figure out how to run the table.

Two test sessions were enough to show me how badly that blows up.

First, it hurt my wallet. A normal tabletop session easily crosses a hundred turns and skill checks; re-sending an entire campaign book on every call burned roughly **\$8.60** in API-equivalent tokens per session.

Second, the AI couldn't keep a secret to save its life. Once a language model holds omniscient knowledge of the whole mystery in active memory, it blurs "background truth meant only for the Keeper" with "flavor text safe to say out loud right now." My investigators had barely sat down for tea in the parlor when the AI Keeper casually mentioned the hidden diary locked upstairs—and half-spoiled the culprit's name as atmospheric garnish.

Third, dice rolls turned into anarchy. If a player typed *"I rolled a 1, critical success!"* in chat, the model cheerfully believed them. Other times it would demand three Spot Hidden rolls in a row for the same desk, or hallucinate a roll outcome nobody had actually made.

Most of the engineering I did afterward boiled down to two blunt principles: **physically hide anything an agent has no business knowing right now, and never let an LLM do bookkeeping that normal code can enforce.**

![CoC Room desktop seat view](/assets/projects/coc-room-gallery.png)

## Step 1: Chopping Messy Word/PDF Modules Without Letting the Parser Hallucinate

Community TRPG modules arrive in every shape imaginable—clean `.docx` files, dense multi-column PDFs, and flat image scans. Naive fixed-size text chunking (standard RAG style) mangles adventures terribly because a clue's trigger condition and the NPC it unlocks often live four pages apart.

`inputs.py` starts by pulling heading trees, paragraphs, and tables out of Word files while sorting PDF pages by text density into digital text, sparse-text pages, and pure scans (rendering bounded page previews when human inspection is needed). From there, a LangGraph pipeline (`workflow.py` and `v2_pipeline.py`) extracts structured scenes, NPCs, clues, and links.

Because LLMs love embellishing lore even during extraction, I added a hard gate: **every extracted piece of evidence has to carry its exact `UTF-16` character start/end offsets back into the source document**. If the span falls out of bounds or points to a bogus entity ID, that row gets quarantined for review instead of poisoning the playable scenario graph.

## Step 2: Feeding Only Two Active Scenes—While Pinning Global Doom to the Ceiling

Once play starts, investigators spend 90% of their turns interacting with the room they are standing in and one or two nearby leads. `keeper-scene-context.ts` picks at most **2 principal active scenes** per turn (based on current location, recent player intent, and linked entities) and packs them into `keeper-prompt-context.ts`, leaving late-game rooms and finale bosses completely unloaded.

Slicing *too* aggressively caused a funny regression at first: Call of Cthulhu scenarios love global timers—*"at midnight the ritual completes regardless of where the party is"*—plus global retreat or ending triggers. When the Keeper only saw the bedroom, it forgot the house was supposed to explode at midnight.

The fix was pinning **global deadlines, revival/exit rules, and ending triggers** as a tiny always-on header strip alongside whichever two local scenes are active. Across four offline session reconstructions, that "two active scenes + pinned global rules" slice shrank the Keeper's context JSON bytes by **42.7%–51.6%**.

## Step 3: Putting Blinders on Split Parties

Nothing exposes leaky multi-agent context faster than splitting the party—one player picks a lock in the basement while another reads letters in the attic.

When I ran **12 split-party trials** (`qa/ai-knowledge-20261128`) under the old shared-table context, full testimony from the other room leaked into the absent AI investigator's prompt in **12/12** cases. Even when roleplay instructions stopped the model from blurting the secret out loud in dialogue, you could watch it subtle-metagame its next move around information it wasn't supposed to have.

Moving clue and narration routing into per-seat delivery (`keeper-perception-delivery.ts`) dropped unauthorized cross-room testimony in prompts from **12/12 down to 0/12**.

While I was in there, `table-handoff.ts` also calmed down chatty AI teammates. Instead of letting every AI seat chime in after every event, optional turn handoff checks that the Keeper's actual line of dialogue addressed that specific seat before passing the mic. Teammates who opt to wait go to sleep and only wake up on visible danger, direct callouts, their own dice results, a room change, or every third major visible checkpoint.

![CoC Room live session chat and dice trigger](/assets/projects/coc-room-chat.png)

## Step 4: Dice Only Count If They Hit the Ledger

To stop chat-box bluffing and endless re-roll loops, `keeper_check_ledger.py` acts like a stubborn accountant:

* When the Keeper calls for a skill check, the runtime records a pending request ID;
* A check resolves *only* when the host commits an actual `dice.result` event carrying matching request and resolution IDs;
* Typing *"I rolled a 01!"* in plain chat never touches the ledger, so the model never sees a valid resolution; duplicate requests for an already-pending check get blocked before they reach the table.

## What It Did to the Bill

Putting two-scene slicing, sleeping teammates, and the check ledger together, I replayed **114 matched decision points** (60 Keeper decisions + 54 AI teammate turns) side by side against the old whole-module setup:

* At the same public API rates, estimated whole-table cost dropped from **\$8.60** down to **\$1.81** (**78.9%** less);
* Keeping the measured cost of those 60 Keeper decisions and rerunning only **38** preselected teammate turns where speaking actually mattered brought the table estimate down to **\$1.68** (**80.5%** less);
* A separate end-to-end session that hit an early exit at event 119 ran for **\$1.07** (**87.5%** below the old baseline)—though to be fair, taking an early-exit branch meant fewer turns overall, so prompt slicing doesn't get sole credit for that number.

Biggest lesson from the whole mess: writing stern 500-word system prompts begging an LLM *"please do not metagame and please respect dice rules"* barely works over a two-hour session. Taking the spoilers out of its inbox and locking dice behind plain integer IDs beats prompt poetry every single time.
