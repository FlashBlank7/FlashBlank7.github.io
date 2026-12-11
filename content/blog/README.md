# 随记（Journal）写作说明

随记完全独立于任何项目卡片——今天一篇、明天一篇，直接往 `content/blog/` 丢一个 `.md` 文件即可，年份时间轴、标签胶囊、实时搜索、阅读时长和上下篇链接都会自动生成。

1. 在 `content/blog/` 下新增一个 UTF-8 的 `.md` 文件（例如 `2026-12-15-random-note.md`）。
2. 文件开头用两行 `---` 包住元数据：
   - **日常单语随手写**（最省事，只写中文也完全可以）：
     ```yaml
     ---
     slug: random-note
     date: 2026-12-15
     title: 今天把某个奇怪的 bug 摁住了
     summary: 一句话摘要（可省）
     tags: [随笔, Rust]
     ---
     直接写正文就行……
     ```
   - **双语文章**（可选）：用 `title_zh` / `title_en`、`summary_zh` / `summary_en`，正文用 `<!-- lang:zh -->` 和 `<!-- lang:en -->` 分段。
3. 需要配图或封面时把图片放进 `dist/assets/`，元数据可填 `cover: /assets/图片名`。
4. 在仓库根目录运行 `python scripts/build_blog.py` 生成静态页，再运行 `python scripts/validate-site.py` 校验全站链接。
5. 提交并推送到 `main` 后，GitHub Pages 工作流会自动构建并发布。
