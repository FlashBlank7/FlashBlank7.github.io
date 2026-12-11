---
slug: 2026-12-coc-room-webrtc-p2p-relay
date: 2026-12-08
title_zh: 联机跑团踩坑记：WebRTC 打洞失败以后，我为什么设了条 8 秒认怂线
title_en: Multiplayer TRPG Networking Notes: Why My WebRTC Layer Gives Up After 8 Seconds
summary_zh: 本机双开秒连的 P2P，一跨网就卡在握手界面干瞪眼。不想每个月掏 TURN 流量费，最后靠现成的 WebSocket 信令通道把断线和私密跑团日志兜住了。
summary_en: Direct WebRTC worked instantly between two windows on my laptop and stalled the moment networks got ugly. Here is how an 8-second fallback over Cloudflare Durable Objects saved me from running TURN servers.
tags: [CoC Room, WebRTC, Cloudflare, Networking]
---
<!-- lang:zh -->

最开始给 `CoC Room` 加多人联机的时候，我的算盘打得很响：跑团桌面端嘛，大家手里捏着的往往是自己花钱买的模组，或者熟人局里乱七八糟的黑历史，谁也不想把整局聊天和地图存到别人的中心服务器上；再加上我也穷，不想每个月为了维护云数据库和中转带宽掏冤枉钱，直接上 WebRTC DataChannel 点对点直连简直百利无一害。

当时在自己电脑上开两个窗口一试，毫秒级秒连，消息嗖嗖地过，我一度以为联机模块一个周末就能收工。

结果一脱离同局域网环境，现实就给我上了一课——最让人抓狂的情况就是两边明明已经连上了信令服务器、房间里都能看见对方头像亮着了，底下的 P2P 通道却一直卡在 `checking` 状态转圈，直到超时凉透。

## 信令明明通了，为什么直连还是死活握不上？

只要碰过跨运营商（比如移动连校园网）或者跨国线路，大概都领教过 UDP 打洞有多看脸。

我用的是很标准的 Cloudflare STUN 加 Trickle ICE（写在 `RoomTransport.ts` 里），先把两端的 SDP 和陆续探出来的候选地址通过 WebSocket 换过去，而且在远端 SDP 还没落稳之前，先把提前到达的 ICE candidate 攒在本地缓冲里，免得顺序颠倒白丢包。正常家用锥形 NAT 下这套流程挺稳的。

但一旦其中一方落到对称型 NAT（Symmetric NAT）后面，或者撞上某些网络对陌生跨境 UDP 流量的无情丢弃，STUN 问出来的那个“公网地址 + 端口”在面对另一个对端时立刻就作废了。两边拿着过期的门牌号在防火墙外头互相敲门，TCP/WebSocket 信令聊得热火朝天，底下的 UDP 包一个都进不去。

教科书上的标准解法是架一组 TURN 服务器兜底中转。可我算了笔账：为了几个朋友围一桌发文字、投骰子，偶尔传两张几兆的线索图，专门去租海外高带宽 VPS 跑 `coturn`、防滥用、盯流量账单，实在有点大炮打蚊子。

## 八秒连不上就认怂，直接借道 WebSocket

转念一想，既然两边交换 SDP 用的那根 WebSocket（挂在 Cloudflare Workers + Durable Objects 上）本来就是通的，跑团又不是 128 tick 的射击游戏，晚几十毫秒根本没人感知得到，何必死磕 UDP？

于是我在 `RoomTransport.ts` 里定了一条非常粗暴的规矩：

1. 连接启动时正常走 WebRTC，同时开两条通道：一条有序可靠的 `coc-room-events` 走剧情、检定和状态，另一条无序的 `coc-room-assets-v1` 专门塞图片分块，省得发大图的时候把聊天卡死。
2. 掐一块 **8 秒**的秒表。如果 8 秒内直连通道还没通，直接宣判打洞失败，不再傻等底层漫长的默认超时，当场切到那根现成的 WSS 连接上走应用层转发。

服务端那边（`apps/relay/src/room.ts`），每个房间对应一个 Durable Object，只把当前在线成员挂在内存里的 WebSocket 连接附件上，收到包看一眼目标座位就顺手转出去——**不写数据库、不落盘**。一局跑完大家关软件走人，内存释放干净，云端不留任何模组内容，也省掉了存储开销。

这里倒是真踩过一个挺阴险的时序坑：刚满 8 秒触发降级的那一瞬间，玩家可能已经点了几下操作、攒在本地待发队列里了；要是切通道的时候直接放开新消息发送，新点出来的指令就会插队跑到旧指令前面去。后来老老实实加了一步排空（drain）——降级完成时先把挂起队列按原顺序从 WSS 吐干净，再放行后面的新操作，世界才清静下来。

```text
启动房间连接
  ├─ WSS 信令握手 (SDP + 缓冲 Trickle ICE)
  ├─ 尝试 WebRTC 双通道直连 (events 有序 / assets 无序)
  │    ├─ 8 秒内连通 ──► 全程走 P2P，不占中继流量
  │    └─ 满 8 秒未通 ──► 停掉直连，先排空本地积压队列，无缝改走 DO 内存转发
```

## 掉线重连之后：我是谁？谁能看什么？

网络烂的时候，半路闪断重连是家常便饭。WebRTC 或 WebSocket 一重连，底层的临时连接 ID 全换了，如果直接拿连接 ID 当身份，玩家掉一次线回来座位就没了。

所以在会话层（`RoomSessionV2.ts`）我把“网络连接”和“桌边座位（`seatId`）”拆开了：进房和重连时走一轮 `HMAC-SHA-256` 挑战校验，只要手里的座位凭证对得上，换十次连接也能原封不动接回刚才的调查员座位。

比断线更麻烦的是跑团特有的“秘密视角”。比如主持人在后台暗投了一个心理学，或者两个玩家分头行动、一个人在地下室撞见了怪物，留在客厅的人绝对不能在自己客户端里抓包看到这段文字——图省事全桌广播完整事件再靠前端 UI 隐藏，在爱扒控制台的程序员朋友面前等于裸奔。

最后在 `event-log-v2.ts` 里是这么处理的：全桌的事件序号统一由房主机器按连续整数往上排，但发给每个座位的不是原始记录，而是按可见范围裁出来的“座位视图”。没权限看的内容发过去就是脱敏占位符；等后面剧情推进、线索公开了，房主再下发同一序号的完整视图把脱敏记录覆盖掉。代码里卡死了单向升级规则——**只准完整视图覆盖同序号的脱敏视图，绝不允许反过来把已经公开的线索洗回脱敏状态**。掉线重连补历史的时候，单页最多拉 500 条或者 4 MiB，防止一进老房间直接把管子撑爆。

## 传手绘地图和线索卡：24 KiB 小块慢慢搬

跑团免不了临时发几张高清地图或扫描讲义。`AssetTransferManager.ts` 把所有文件统一剁成 **24 KiB** 的小块，收一块确认一块，断了就拿同一个传输 ID 只补缺的块号，全收齐以后算一遍整文件 `SHA-256` 对上了才放进本地库。

顺手还加了道防偷看的卡口（`RoomAssetCoordinator.ts`）：以前想过按 `assetId` 直接拉文件，后来发现万一有人顺着编号瞎猜就能把没解锁的关底 Boss 立绘提前下走。现在改成房主发文件前先查账——请求下载的这个座位，手里必须真的已经收到了某条引用该文件的“完整可见事件”，否则就算报对了 ID 也直接拒掉。

---

这套“能直连就白嫖直连、8 秒连不上就走无状态 WSS”的土办法写完之后，总算不用再面对卡死在握手页的尴尬了。不过实话实说，目前绝大部分断线降级和重连测试都是在本地多进程和受控注入环境下跑通的，还没拉几十号人在晚高峰跨洋烂网上狠狠折磨过。等后面多开几桌跨国实测挨了新的毒打，再来补续集。

<!-- lang:en -->

When I first started adding multiplayer to `CoC Room`, my plan was blissfully simple. Tabletop RPG groups pass around paid campaign modules, private handouts, and embarrassing in-character banter that nobody wants sitting on a stranger's central database. Better yet, I didn't want a monthly cloud bill for storage and relay bandwidth. Peer-to-peer WebRTC DataChannels looked like a free lunch.

I opened two windows on my laptop, clicked connect, and watched messages snap across in milliseconds. I genuinely thought networking would be done by Sunday night.

Then I tried connecting across real networks—campus Wi-Fi to residential fiber, mobile hotspots, carrier-grade NATs—and got humbled fast. Both clients would show up in the room lobby over WebSocket, waving at each other, while the actual P2P connection sat frozen on `checking` until it died.

## Why Signaling Works While Direct UDP Dies

If you have ever debugged P2P across strict ISPs or cross-border routes, you already know the culprit.

`RoomTransport.ts` starts off by the book: Cloudflare STUN plus trickled ICE candidates sent over WebSocket, with a small local buffer so candidates arriving before `setRemoteDescription` finishes don't get dropped on the floor. On friendly home routers, that works fine.

The moment one player sits behind a symmetric NAT—or an ISP that quietly drops unfamiliar cross-border UDP packets—the public address/port discovered via STUN becomes useless for talking to the other peer. Both sides end up knocking on dead ports while their WebSocket signaling channel stays wide open.

The textbook answer is running `coturn` on high-bandwidth VPS instances around the world. Doing the math killed that idea pretty quickly: paying for overseas relay traffic and babysitting TURN abuse just so four people can exchange text narration, dice rolls, and a few map images felt ridiculous.

## The 8-Second Surrender Timer

At some point I stared at the open WebSocket we were already using for SDP exchange (backed by Cloudflare Workers and Durable Objects) and asked myself why I was fighting so hard for UDP. Tabletop RPGs are turn-based; nobody notices an extra 40 ms on a skill check.

So `RoomTransport.ts` follows a blunt rule:

1. Start WebRTC normally with two channels—an ordered `coc-room-events` channel for game state and dialogue, plus an unordered `coc-room-assets-v1` channel so large map transfers don't head-of-line block chat.
2. Start an **8-second** stopwatch. If direct DataChannels haven't opened when the timer hits zero, stop waiting on ICE timeouts, tear down the direct attempt, and route traffic over the already-open WSS connection.

On the Cloudflare side (`apps/relay/src/room.ts`), each room maps to one Durable Object that holds live member sockets in memory and forwards packets without writing a single byte of campaign data to disk. When everyone closes the app, the room evaporates.

One nasty bug did bite me right at the 8-second mark: if a player clicked a couple of actions while ICE was still trying, those packets sat queued locally. On my first try, flipping the transport switch let brand-new clicks slip onto WSS ahead of the queued ones. Draining the pending queue in strict order before accepting fresh sends fixed the race.

```text
Join Room
  ├─ WSS signaling handshake (SDP + buffered Trickle ICE)
  ├─ Try dual WebRTC DataChannels (ordered events / unordered assets)
  │    ├─ Open within 8s ──► Stay P2P (zero relay bandwidth)
  │    └─ Still stuck at 8s ► Abort ICE, drain queued commands, forward via DO WSS
```

## Surviving Reconnects Without Leaking Secrets

Flaky networks drop connections mid-session, and every reconnect scrambles transient peer IDs. To keep players from getting locked out of their own investigator sheet every time Wi-Fi hiccups, `RoomSessionV2.ts` separates transport peers from table seats (`seatId`) using an `HMAC-SHA-256` challenge handshake.

Secret information was trickier. In Call of Cthulhu, if one investigator creeps into the cellar while everyone else stays upstairs, the upstairs clients shouldn't receive the cellar narration in plaintext and merely hide it in React—anyone opening DevTools would spoil the module.

In `event-log-v2.ts`, the host assigns contiguous sequence numbers to every table event and emits per-seat views: either the full payload or a redacted placeholder. If a secret clue gets shared with the table twenty minutes later, the host sends the full view for that same sequence number to upgrade the placeholder. The rule is strictly one-way—**a full view can replace a redacted view at the same sequence number, never the other way around**. Reconnect catch-up pulls at most 500 views or 4 MiB per page so late joiners don't choke the socket.

## Moving Maps in 24 KiB Pieces

Handouts and maps get sliced into **24 KiB** chunks by `AssetTransferManager.ts`. Missing chunks can be re-requested under the same transfer ID after a drop, and nothing enters local storage until the reassembled file matches its expected `SHA-256` hash.

`RoomAssetCoordinator.ts` also checks whether the requesting seat actually holds a visible, unredacted event referencing that asset before serving chunks—guessing an `assetId` before your character finds the handout gets you nothing.

---

This direct-first, 8-second-fallback setup finally killed the "stuck on connecting forever" headache without saddling me with TURN servers. Fair caveat, though: most of my fallback and reconnect torture tests so far have been local multi-process runs and injected disconnects rather than ugly Friday-night transoceanic Wi-Fi with eight real humans yelling at once. That round of bruising comes next.
