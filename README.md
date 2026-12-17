# 日语刷题（japan）

给朋友个人使用的日语单词刷题 PWA：**日中互译**、按分类刷题（选择/填空）、两层错题本、AI 记忆小贴士（预生成缓存）。iPhone 优先，电脑端可用键盘操作调试。纯前端、无后端，数据都存在设备本地（IndexedDB）。

## 当前状态（2026-12-18）

- 第一版功能已完成并通过测试，**已部署公网**：**https://handvve.github.io/japan-quiz/**（GitHub Pages，公开仓库 `HandVve/japan-quiz`）。仓库结构（2026-12-18 起）：`main` = 源码，`gh-pages` = 构建产物，Pages 从 `gh-pages` 分支根目录发布。本机预览 `http://127.0.0.1:4173/`（`pnpm preview`）。
- 2026-12-18 线上验证：index / sw.js / manifest / JS 均 200 且为最新构建；用 `APP_URL=https://handvve.github.io/japan-quiz/` 对线上跑完整 `smoke.mjs`（含 SW 接管、离线重载、已牢记/单条移出/选项注解等）通过。
- 2026-12-18 追加：已牢记（全局，可跳过/可恢复）、错题单条移出与撤销提示、词库按分类的「学习中 / 已牢记」子页签、答题前「听发音」（日→中）、错误选项对应词注解与折叠展开。31 个单测 + 扩展冒烟通过。
- 2026-12-18 动效版：界面转场、换题入场与选项错峰、答对卡片弹动/进度条回弹、底部导航跳动、结算分数滚动与全对纸屑；原创 SVG 暹罗猫小助手（首页/答题卡/结算，idle/happy/gentle）；设置里新增「界面动效」开关并尊重系统「减弱动态效果」。`smoke.mjs` 与 `smoke-perfect.mjs` 均通过。
- 吉祥物没直接用用户发来的蓝发鲸鱼娘图片（可能是他人作品/版权不明），改为原创暹罗猫 SVG；如果用户想要鲸鱼娘，需要她自己提供有使用权的素材或接受做一只通用小鲸鱼。
- 词库：示例数据是 **20 条日常问候语**（`src/data/pack.json`，标注“示例”，不是教材词库）；20 条都带了手写示例 tips（正式教材词库再用 DeepSeek 批量生成）。
- 真实词库等用户提供《新版中日交流标准日本语》初级上册「生词表」照片后替换。
- AI 总结目前是占位卡片（临时错题本 / 总错题本各一处）；tips 生成脚本已就绪。DeepSeek key 已由用户放入 `japan/.secrets/deepseek_key.txt`（35 字节、sk- 开头，不进 git/前端），并已用 `/models` 接口验证可用（200，返回 `deepseek-flash`、`deepseek-v4-pro`）；等真实词库到位再正式批量生成。

## 功能与已定规则

- 方向：日 → 中、中 → 日。**日 → 中只做选择题**；**中 → 日可做选择或填空**。
- 填空判定：`jp`（汉字写法）和 `kana`（假名）**都算对**；只做无损规范化（NFKC、去空白、忽略英文大小写），**不做近似纠错**、罗马音不算对。日文在浏览器的罗马音只用于展示。
- 答对：绿色反馈 + 对勾/星点 + 连击 + 鼓励语 + 可选提示音；答错：柔和颜色，不扣分，直接展示正确答案（汉字、假名、罗马音、中文、tips）。
- **界面动效 & 暹罗猫小助手**：页面转入/换题入场/选项错峰/答对弹动/导航跳动/结算分数滚动/全对纸屑。猫是原创 SVG（`components/Mascot.tsx`，奶油身+深棕重点色+蓝眼+红项圈）：首页问候、答题卡左上角、结算页；情绪 `idle` 呼吸摇尾眨眼、`happy` 闭眼月牙笑+跳+快摇尾、`gentle` 歪头安慰。设置里「界面动效」开关可整体关闭，系统「减弱动态效果」时也自动关闭（`html[data-motion=off]` 统一压掉动画；结算计数/纸屑同时跳过）。iPhone Safari 网页没有震动 API，所以不做触感反馈。
- **已牢记（全局）**：`word.masteredAt`。标记后从所有分类的刷题（含干扰项）中排除，并从所有错题本清除；词仍在词库，可在「词库」选中分类 → 「已牢记」子页签查看，点开词条取消勾选即可恢复学习。
- **刷题时的已牢记**：答题前题面下方有「已牢记，跳过」——当前题记为 `skipped`（不算作答、不算错、不进错题本），自动进下一题；答完后反馈区也有「已牢记，以后不再练」。两者都带 5 秒「撤销」轻提示（恢复时把清掉的错题记录也放回去）。
- **发音**：答完后的答案区本来就有朗读按钮；日 → 中答题前再提供「听发音」（中 → 日答题前不放，避免直接泄露答案）。用系统 TTS（`speechSynthesis`，lang=ja-JP），免费、无音频资源。
- **错误选项对应词**：选择题答完后，只在你选错的选项下显示「对应：…」；另有「查看其他选项对应的词」折叠开关，展开后显示所有非正确选项对应的词（正确答案已有完整解析，不重复标）。
- 分类：一个词可属于多个分类。手动添加/批量导入的词**自动归入当天日期分类**（如 `12月18日`）；可以自建分类（如“动词”“易混词”）；内置课程分类（如以后“第1课”）只读。删除分类不删单词。
- 干扰项优先级：本类同词性 → 本类其他 → 全库同词性 → 全库其他；选项文字不重复；类内词不够时从全库补；只有一个词时选择题报错并提示改用填空。
- 一轮：默认 5/10/20/全部 可选；一轮结束可“再来一轮”或回首页。正确率按“已作答且未跳过”的题数算，结算显示已牢记跳过题数。
- 错题本：
  - **临时错题本**在分类内（`tempWrong[categoryId]`），收卷时把本轮错题记入并累计次数；答对不自动移出；可只刷本类临时错题、清空、或**单条移出**（只删本条，5 秒可撤销）。
  - **总错题本**在分类外（`bigWrong`），每次答错自动累计（包括刷临时/总错题本时再次答错）；可刷、可清空、或单条移出（只删总本这一条，不影响分类临时本）。
  - 每条错题还有「已牢记」：全局标记该词、清掉它在临时本和总本里的所有记录；也可撤销。
  - 刷“总错题本”答错只累计总错题本，不动分类临时本；刷“临时错题本”答错两边都累计。
  - 删除词条会清理它在所有错题本里的记录；已牢记词在错题本练习里即使有残留记录也会被过滤。
- 词条可手动增删改、搜索、按分类筛选（附「学习中 / 已牢记」子页签）、批量粘贴导入、整包备份导出/导入。编辑已有词条时可勾选/取消「已牢记」。内置词条也可改（标记 `edited`，词库更新不覆盖）或删（记入 `deletedPackIds`，词库更新不会复活）。

## 数据结构速览

- `src/data/pack.json`：内置词库。`version` 变化才会合并新词；已删除的内置词不会回来。`words[]` 字段：`id, jp, kana, pos, zh, categories[], tips?, edited?`（`masteredAt` 是用户状态，只在本地，不在 pack 里）。
- 本地状态（IndexedDB `japan-quiz` / store `kv` / key `state`）：`words（含 masteredAt）, categories, deletedPackIds, tempWrong, bigWrong, settings{sound, motion}, session, packVersion`。`AnswerRecord.skipped` 表示已牢记跳过。
- 备份 JSON 结构：`{ app: 'japan-quiz', exportedAt, state }`（导入也接受裸的 `state`）。

## 内置词库 vs 本地导入

- **内置**：`src/data/pack.json` 里的词随应用一起发布。重新部署后，朋友打开新版本就能看到，不需要她在手机上导入。
- **本地**：在网页「词库 → 添加 / 批量导入」录入，或在电脑的浏览器里导入的词，只存在那个浏览器/设备的 IndexedDB 里，**不会同步到另一台设备**（没有后端）。所以想“我这边导入、她那边就有”，应把词加进 `pack.json` 再部署，而不是在网页里导入。

## 目录

```
src/
  App.tsx               启动、IndexedDB 读写、页面切换
  context.tsx           useApp() 上下文
  pages/                Home / Quiz / Result / Words / WrongBook / Settings
  components/           BottomNav、WordAnswer、WordEditor、ImportModal、CategoryManager、InstallTip、Mascot、CountUpNumber、Confetti
  lib/
    types.ts            类型
    state.ts            pack 合并、日期分类、词条/分类增删改
    quiz.ts             出题、干扰项、判定、收卷记账
    importWords.ts      批量导入文本解析（日文|假名|词性|中文[|tips]）
    romaji.ts           假名→罗马音（简化 Hepburn）
    db.ts               IndexedDB
    sound.ts / speech.ts
  data/pack.json        内置词库
  styles.css
scripts/
  gen_tips.mjs          DeepSeek 批量生成 tips（写回 pack.json）
  make_icons.py         生成 PWA 图标（Pillow + Windows 字体）
  smoke.mjs             Playwright 冒烟测试（需要本机 Chrome）
  smoke-perfect.mjs     全对流程冒烟：开心猫 + 纸屑 + 分数滚动到 10/10
public/                 manifest、图标
tests/core.test.ts      31 个单元测试
```

## 本机命令

Node 不在系统 PATH，使用 DSH 运行时的 node：

```bash
cd /d/DS/workspace/default/japan
export PATH="/c/Users/q2912/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin:$PATH"
node node_modules/vite/bin/vite.js dev        # 开发：http://127.0.0.1:5173/
node node_modules/typescript/bin/tsc --noEmit # 类型检查
node node_modules/vitest/vitest.mjs run       # 单元测试
node node_modules/vite/bin/vite.js build      # 构建到 dist/（同时生成 dist/sw.js）
node node_modules/vite/bin/vite.js preview    # 生产预览：http://127.0.0.1:4173/
node scripts/smoke.mjs                        # 浏览器冒烟（需先起 preview）
node scripts/smoke-perfect.mjs                # 全对流程冒烟（需先起 preview）
```

Windows 上用 pnpm 时必须保持 `.npmrc` 里的 `node-linker=hoisted`（否则 Vite 8 / rolldown 的传递依赖在 Node 的 ESM 解析下找不到）；TypeScript 固定在 5.9（7 的 win32 原生包在此环境缺失）。不要随手升级/删掉 `.npmrc`。

## 词库录入流程（计划）

1. 用户拍教材「生词表」页面 → 我识别成 `日文|假名|词性|中文` 行。
2. 整理进 `src/data/pack.json`：每课一个分类 `lesson:1`…；示例问候语分类可整体移除；更新 `version`。
3. 生成英文? 不需要；罗马音由 `kana` 自动生成。
4. tips：写入 DeepSeek key 后运行 `node scripts/gen_tips.mjs --limit 20` 试量，再全量。key 放 `japan/.secrets/deepseek_key.txt`（已 gitignore，不进 `pack.json`，不打进前端）。
5. 重新构建 → 部署；朋友端升级即带新词库，**不需要她导入**。她本地手动加的词和错题不会丢。

tips 脚本要点：模型 `deepseek-flash`，`thinking: { type: 'disabled' }`（否则输出 token 大增），并发默认 3，每成功一条立即写回 `pack.json`，支持中断续跑；`--refresh` 重做全部，`--limit N` 限量。按官方价格（截至 2026-12）：空闲 输入 1 元/百万、输出 4 元/百万；高峰（工作日 9–12、14–18）翻倍；1400 词全量大约 ¥2 左右（空闲，非思考，250 token/条输出量级）。

## 引入 AI 总结时（待定）

- 目前占位卡片：`WrongBookPage` 的 `AiSummaryPlaceholder`、`SettingsPage` 的占位说明。
- DeepSeek 官方 API 已支持浏览器跨域（OPTIONS 实测返回 `Access-Control-Allow-Origin` 回显），以后可让用户在设置里填自己的 key，前端直接调；或加服务器代理隐藏 key。先不接。

## 部署

- 线上：**https://handvve.github.io/japan-quiz/**，公开仓库 `HandVve/japan-quiz`。
- 仓库分支（2026-12-18 起）：
  - `main` = 源码（不含 node_modules / dist / .secrets / .tools / .deploy）。
  - `gh-pages` = 构建产物（`dist/` 内容 + `.nojekyll`）；GitHub Pages 的 Source = **Deploy from a branch → gh-pages → / (root)**（legacy 发布，不是 Actions）。
  - `backup-dist-20261218` = 最初网页上传的 dist 历史（回滚用）。
  - **没有 `.github/workflows`**：gh 登录 token 的 scope 只有 `repo`、`read:org`、`gist`，没有 `workflow`；推 workflow 文件会被拒。若以后想切 GitHub Actions：先 `gh auth refresh -s workflow`，加回 workflow 并把 Pages Source 改为 GitHub Actions。
- 本机凭据（都在 gitignore 的 `.tools/` 里，不进仓库）：
  - 便携 gh：`japan/.tools/gh/bin/gh.exe`（v2.108.0）。默认 `C:\Users\q2912\AppData\Roaming\GitHub CLI` 写不进去，所有 gh 命令必须带 `GH_CONFIG_DIR=D:/DS/workspace/default/japan/.tools/gh-config`。
  - 系统凭据库里存的是会自动刷新的 expiring token；`gh auth status` 显示 scopes 为 repo/read:org/gist。
  - 仓库本地 `.git/config` 已配置 `credential.helper=!D:/DS/workspace/default/japan/.tools/git-credential-gh.sh`（脚本设置 GH_CONFIG_DIR 后调 `gh auth git-credential`），所以在这个仓库里 `git push/pull` 可直接用。
  - 部署产物独立仓库：`.deploy/gh-pages-repo`（gh-pages 内容，git 仓库，已 gitignore）；更新时把新 `dist/` 同步进去 → commit → `git push origin gh-pages --force`。
- 更新流程（以后改代码时）：
  1. 改 `src/` → `node node_modules/vite/bin/vite.js build`（或 `pnpm build`）
  2. 同步 `dist/` 内容到 `.deploy/gh-pages-repo`（保留 `.git`、补 `.nojekyll`）→ commit → push `gh-pages`
  3. 用 gh API 看 `repos/HandVve/japan-quiz/pages/builds/latest` 到 `built`，再验证线上
  4. 源码 commit 后推 `main`（不影响线上，因为 Pages 从 gh-pages 发布）
- 注意：GitHub Pages 对免费账号要求仓库公开；教材词库有版权顾虑，放真实词库前先和用户确认是否改私有方案（Cloudflare Pages 等）。
- 国内访问免费子域名可能不稳；目前用户自己的 iPhone 已能打开。
- iPhone 安装：Safari 打开 → 分享 → 添加到主屏幕；主屏 App 与 Safari 标签页数据可能不互通，先装好再从主屏进入。

## 待办

- 收到教材照片后制作真实词库替换示例数据。
- 再用 DeepSeek 生成真实词库的 tips（key 已就绪并验证可用；示例 20 条已有手写 tips）。
- 总结方式定了以后接入 AI 总结。
- 真机浏览器已打开并确认效果；完整的 iPhone PWA 安装/离线/发音音质还需用户在自己的手机上逐项确认。
