# 当前工作

更新：2026-12-19。只维护活动状态；概念见[CONTEXT](../CONTEXT.md)，阅读入口见[文档导航](README.md)。

## 基线与接手

- 接手时用 `git rev-parse HEAD` 和 `git status --short --branch` 确认当前代码。跨工作区按[同步手册](development-data-sync-runbook.md#并行开发与接手)核对目标提交和该提交的[数据锁](../dev-data.lock.json)。Windows 已恢复四版快照并启用[四版地图增量](work/7.42a-update.md#地图与增量交接)。本机 7.42a 使用[7029 原生地图](repositories/local-dota-map.md#7029-独立核验)，图鉴保留 7028。2607 个点位、28 个营地和监视者规则均已复核。6918、6993、7028 仍缺各自的原生层，7.41e 缺营地组合与收益。
- 已有跨平台证据见[CI 验收](history/2026-10-20-ci-incremental.md)和[组合发布](history/2026-10-19-main-publication.md)。本地新增版本能否在另一台机器重现，需按目标提交重新验证。

## 待补图片

- **[stg 与 prd](operations/development.md#开发和线上环境)**　stg 默认 [7.42a／7028](work/7.42a-update.md)，可切到 7.42、7.41f 和 7.41e。[195 项变化](work/7.42a-review.md)已核对并获批准。7.42 和 7.42a 已接入配装。两版召回之石在 Windows 本地预览使用 7029 图标，[同版原图及引擎实测](work/7.42a-update.md#windows-物品交接)待补。完整快照仍缺这两份绑定和 7.42-v3 地图。完整发布指针仍为 7.41f，线上未部署。

## 待人工审阅

- **[全站交互与首屏速度](history/2026-12-19-interaction-latency.md)**　工作区已优化目录进入详情、快速切换、首屏图片与地图。请在共享工作台试用连续点英雄、返回、配装输入、切版和地图缩放。冷进程、已热目录与触屏模拟分别计时。

- **[对局研究](specs/strategy-research.md)**　从英雄详情进入，比较满血承伤与目标时限。可导入同条件手工观测。下一步用同构建客户端核对面板和移动时间，补充真实比赛的视角与时间对齐。

- **[前端审计落地](history/2026-12-12-frontend-audit.md)**　工作区已接入[跨图鉴搜索和英雄表格](specs/semantic-game-ui.md#实时多语搜索)、[配装基线](specs/hero-inventory.md#配装对比)和[版本变化对照](specs/entity-versions.md#玩家可读变化与官方说明)。[属性提示与双语文案](history/2026-12-12-frontend-audit.md#全站文案与属性提示复核)已精简，[技能快捷入口](specs/semantic-game-ui.md#英雄详情布局与等级)支持悬停预览、点击跳转和滚动高亮，窄屏自动露出当前图标，通用提示改在触发区右下角显示，待审阅导航、浮层和计算展开操作。闪烁限制与驱散机制覆盖仍需独立来源核验。
- **英雄等级、技能、天赋、物品与状态**：等级双向联动、六装备槽、中立物品及附魔、消费状态、来源分段与属性排名已实施并发布。已建模效果参与计算，其余保留缺项提示；7.41e／f各940条状态来源。发布门禁已重新验证历史导航；功能与计算边界见[英雄等级验收](history/2026-10-13-hero-detail-levels.md)、[物品验收](history/2026-10-15-hero-inventory.md)和[Spec](specs/hero-inventory.md)。下一步人工体验桌面与窄屏的组合配置、换档及联动。
- **Tab返回与图鉴表格**：首屏预热、缓存返回、角色二级列、冻结列、精度、列宽和重置已实施。首屏图片与普通浏览图片分配独立缓存预算。内存修复后返回英雄首帧32–92ms，9/10低于80ms；降速和内容就绪仍保留性能边界，见[切换验收](history/2026-10-13-tab-switch-latency.md)、[表格验收](history/2026-10-10-table-interactions.md)、[角色列验收](history/2026-10-10-hero-role-columns.md)和[后续性能工作](work/tab-cache-performance.md)。下一步人工体验连续切换、搜索、前进后退及表格操作。
- **地图、变化表格及实体浮层**：视野放置／多选／快捷键、路线选择、触控板平移缩放、营地信息、地图图标和岗哨标记已实施。4倍CPU缩放帧间隔P95从79.3ms降至18.1ms，实际手感仍待验收；地图仍是未校准引擎的近似模型。见[地图工具与性能](history/2026-10-09-map-tools-scenarios.md)、[英雄显示](history/2026-10-09-map-hero-interactions.md)、[岗哨标记](history/2026-10-12-sentry-marker.md)、[资产接入](history/2026-10-09-map-assets-integration.md)及[Web验收](history/2026-10-08-map-vision-web.md)。属性名称、物品参数和结算说明的低把握标记继续保留，机制核对见[Windows任务](work/attribute-engine-verification.md)。

## 环境与后续验证

- **在线搜索回退的偶发失败**：Linux曾在详情返回后点击清除未清空，重试通过；本机普通与4倍CPU降速各8次、随后完整Mac／Linux均通过，根因尚未确认。若再次出现，优先保留首次失败trace，核对点击事件与历史恢复顺序，见[CI验收](history/2026-10-20-ci-incremental.md#失败修复与验证边界)。
- **内存、空间与Docker生命周期**：[本机空间验收](history/2026-12-12-development-storage.md)已覆盖快速重启和嵌套测试附件。Mac长时访问、三类HMR、多终端共用及退出回收已有验证；连续多日内存、Windows／Linux原生终端行为待复验。详细边界见[长时内存](history/2026-10-19-development-memory-growth.md)、[生命周期](history/2026-10-19-docker-lifecycle.md)与[空间治理及恢复](history/2026-10-19-sync-storage-cleanup.md)。
- **Windows间歇退出及取消**：已有Node22单轮应用验收；后续工作台间歇退出、Node24原生异常及发布进程树取消仍待定位／复验。见[平台交接](work/windows-native-validation.md)、[本机验收](history/2026-10-09-windows-publication.md)与[发布取消交接](work/publication-retry-performance.md)。本轮Linux CI不能代替Windows原生验证。
- **实体版本与Diff**：已支持四版切换；实际更新后的多版本和跨机器验证见[实施任务](work/entity-version-diff.md)与[7.41f记录](work/7.41f-update.md)。

## 产品缺项

- 单位定义与补充本地化尚有运行时来源依赖，单位图片仍有缺项；持久化与补图边界见[单位Spec](specs/unit-catalog.md#后续计划)和[语义UI](specs/semantic-game-ui.md#本地化文件与版本)。
- 地图导航、碰撞、湍流角度和经济结算尚需同版本引擎抽样；智慧圣坛专用图仍缺。见[地图Spec](specs/map-explorer.md)与[视野交接](work/map-vision-occlusion.md)。
- 远程production、比赛／replay和云端平台验收仍为后续方向，见[技术选型](architecture/technology-selection.md#16-尚未决定)。
