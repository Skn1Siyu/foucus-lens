# Focus Lens · Deadlock 复盘工具

聚焦你的队友。导入一场 Deadlock 录像，在战术地图上回看走位、团战和经济变化。录像在浏览器本地解析，无需安装软件。

**[打开 Focus Lens 网页版][web]** · 电脑端 Chrome / Edge · **[Windows 桌面版下载][releases]**

欢迎加入 **Deadlock 游戏 QQ 群 1062198581**，找队友、聊出装、一起复盘。

![Focus Lens 复盘界面：上方显示双方阵容，中间是战术地图，左侧是英雄档案，右侧是团战列表](.github/media/review.png)

*截图使用匿名工程，玩家昵称已替换。*

## 0.9.0 · 圣诞装备

支持[经纪商的 67 件圣诞装备](https://steamcommunity.com/games/1422450/announcements/detail/675140507765047884?l=schinese)及 2 个衍生状态。点击英雄头像或展开「全员详情」，青色分隔线右侧为节日装备。悬停可查看中文暂译、英文原名和阶级。修复部分圣诞录像遇到新实体时解析中断的问题。

已保存装备 ID 的工程可直接显示新图标。此前解析失败，或旧工程缺少装备快照时，请重新导入原始 `.dem`。先备份旧工程，笔记不会自动迁移。

## 使用方法

1. 在 Deadlock 的对局历史里下载录像，或在网页版点「获取录像直链」，输入数字对局 ID 后点「查询直链」。从 Valve 下载后先解压得到 `.dem`。已有 Focus Lens 桌面版导出的 `.dlreview` 工程也可以直接打开。
2. 打开[网页版][web]，点击「导入 .dem / .dlreview」，选择文件并等待解析。
3. 拖动时间轴、点击关键事件，或从「交火与团战」选择片段，跳到想复盘的时刻。

## 可以看什么

- **走位与资源**：点击「专注地图」收起侧栏，滚轮缩放、拖动平移，用画板标记站位。按 Esc 恢复布局。
- **团战与经济**：查看参战玩家的伤害、承伤和治疗，按经济差变化排序，优先复盘影响大的片段。
- **阵容与状态**：点击顶部头像查看英雄档案。点「全员详情」在地图上方展开两队的装备、技能冷却和充能，拖动时间轴即可比较不同时刻。点「收起阵容」或按 Esc 返回单排。
- **游戏内聊天**：在「聊天」按频道或队伍筛选消息，搜索内容或发言人，点击消息跳到对应时刻。旧工程需要重新导入原始 `.dem` 才能补充聊天记录。

在「笔记」中添加书签，点击右上角「导出工程」即可保存对局和笔记。下次可导入 `.dlreview` 继续复盘。分享时可在「质量」标签页选择「匿名工程」，导出时会清除玩家标识、笔记文本和游戏内聊天。

## 在网页查询 Valve 录像直链

点击「查询直链」时，浏览器只向社区接口 `deadlock-api.com` 提交公开对局 ID。链接通过校验后，可复制地址或通过浏览器直接从 Valve 下载。本站服务器不代理下载，查询不需要 Steam 登录，录像和工程也不上传。

Valve 下载地址使用 HTTP。浏览器如提示「不安全下载」，可选择保留。`.dem.bz2` 多为 Zstandard 或 bzip2 压缩，Windows 可用 7-Zip 或 NanaZip，macOS 可用 Keka，或用 `zstd -d` 解压 Zstandard 文件。解压出 `.dem` 后点击「导入录像」。

## 用 Windows 桌面版下载 Demo

需要自动下载和解压，或使用 Steam 直连时，可到 [GitHub Releases][releases] 下载 Windows x64 的 `setup.exe`，或下载免安装 ZIP 并**完整解压**后运行 `Deadlock Review.exe`。

1. 在桌面版点「下载录像」，输入数字对局 ID，选「社区 API」→「下载并解析」。此方式无需 Steam 登录，先向社区服务查询地址，再从 Valve 录像服务器取文件。
2. 若社区没有收录地址，可切换「Steam 直连（实验）」。先退出正在运行的 Steam 游戏，用有 Deadlock 权限的账号在 Steam 手机端扫码确认，等到「已连接 Deadlock GC」再下载。应用不接收密码；断开或退出后需重新授权。
3. 下载完成后桌面版会在本机解压并打开对局。原始 `.dem` 在本机应用数据的 `matches/downloads` 中；也可以点「导出工程」，把 `.dlreview` 导入网页版继续复盘。

Valve 已删除的录像无法恢复。刚结束的对局可以稍后重试，已有本地录像可直接导入。

## 游戏更新后，地图、图标或解析数据不对怎么办？

**玩家：** 在「质量」和对局标题核对解析器版本、游戏 Build。若只有新版本录像出现图标缺失、位置错位或解析失败，请在 [Issues][issues] 写明游戏 Build、出错功能、复现时刻和现象，无需公开录像或登录资料。保留原始 `.dem`，先导出含笔记的 `.dlreview` 备份。解析器修复上线后刷新网页，再导入原始 `.dem`；旧工程保存的是原解析结果，重新打开不会补算缺失字段，旧笔记也不会自动迁移。

**维护者：** 先用更新前、后各一场录像区分素材过期与协议变化：

| 现象 | 优先检查 | 修复后怎么验 |
| --- | --- | --- |
| 新英雄、装备或技能缺图，资源类型错误 | `assets/heroes.json`、`assets/abilities/`、`assets/items/`、`assets/tactical/`。按游戏内部 ID 更新映射和图片，一并更新来源、SHA256 和素材说明。 | 对比同一回放时刻的阵容、装备和图标；未知 ID 应能回退显示。 |
| 地形、商店、路线与走位对不上 | `assets/cursed-apple-*`、`assets/map-source.json`、`assets/tactical/map-features.json` 与 `core/map.mjs` 的坐标范围。底图和坐标应来自同一版本。 | 用双方基地、商店和路线分别校准；同时检查旧 Build，避免给历史录像套错底图。 |
| `.dem` 解析失败，或 CD、事件、经济等字段异常 | 对照对应游戏 Build 和上游 [demofile-net](https://github.com/saul/demofile-net)，检查 `vendor/demofile-net` 的 Deadlock 协议、实体和解码器，再看 `parser/browser/ReplayParser.cs` 的字段读取、`core/analysis.mjs` 的统计。保留本项目已有的解码修正。 | 对新旧录像核对玩家数、帧/事件数、解码错误和几个已知时刻；解析结果语义变化时更新 `parserVersion`，并在发行说明标明适用 Build 与是否需要重导。 |

纯素材变更：`npm ci` → `npm test` → `npm run build`。如修改了 C# 或协议，先安装 .NET 10 SDK 与 `wasm-tools`，在 `npm ci` 后运行 `npm run build:parser`，再测试和构建；将**重新生成的 `public/parser/`** 与修改一起提交。Pages 直接使用这份运行时，不会因为改了 C# 自动重编。部署前在桌面 Chrome / Edge 中实际导入新旧录像，并检查导出再导入工程能否正常回放。

自托管时，如果服务器另发 `Content-Security-Policy` 响应头，请同步在该响应头的 `connect-src` 中加入 `https://api.deadlock-api.com`，使查询符合网页和服务器的两层策略。

## 本地验证与发布

使用 Node.js 22.16 或更新版本。运行 `npm ci`、`npm test`、`npm run build` 后，执行 `npm run preview` 在本机预览。另开终端设置 `REVIEW_FILE` 指向本机录像后运行 `npm run test:browser`。如需验证满装备栏，可同时设置 `HOLIDAY_SEEK` 为一名玩家持有 12 件常规装备和 4 件节日装备时的录像秒数。测试输出保存在忽略的 `reports/` 目录。

主分支通过测试和公开文件检查后自动部署到 Pages。提交前检查 `git diff --cached`，勿提交录像、真实对局样本、个人目录、凭据或测试截图。Windows 安装包和校验文件单独发布至 Releases。

## 反馈与许可

欢迎在 [GitHub Issues][issues] 反馈。请隐藏玩家信息、聊天、录像直链和本机路径。

项目代码采用 [MIT 许可](LICENSE)，第三方组件和游戏素材见[第三方说明](THIRD_PARTY_NOTICES.md)。

[web]: https://skn1siyu.github.io/foucus-lens/
[issues]: https://github.com/Skn1Siyu/foucus-lens/issues
[releases]: https://github.com/Skn1Siyu/foucus-lens/releases
