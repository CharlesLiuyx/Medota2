# 文档导航与事实归属

本页维护文档职责、状态与读取入口。执行规则在 [AGENTS](../AGENTS.md)，稳定术语在 [CONTEXT](../CONTEXT.md)，活动工作在 [current](current.md)。每次任务按范围读取，不默认加载全部文档。

## 事实归属与更新流向

| 信息                   | 唯一维护位置                                                                                       | 更新触发                                       |
| ---------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Agent规则与范围声明    | [AGENTS](../AGENTS.md)                                                                             | 协作、授权、接手或验收流程变化                 |
| 跨机器交接的任务分流   | [交接 Skill](../.agents/skills/medota2-handoff/SKILL.md)                                           | 交接情形或排查顺序变化，命令转到手册           |
| 领域术语与模块地图     | [CONTEXT](../CONTEXT.md)                                                                           | 新增概念或职责变化                             |
| 跨模块关系的可视化     | [项目图谱](architecture/project-atlas.html)                                                        | 图中现状、流程、实体、版本或模块关系变化       |
| 数据流与权威存储       | [数据流](architecture/data-flow.md)                                                                | 来源、存储、消费者或版本关系变化               |
| 行为与不变量           | 下表对应现行Spec                                                                                   | 可见行为或数据合同变化                         |
| 决策理由与替代范围     | 对应ADR                                                                                            | 架构决定被接受、扩展或取代                     |
| 活动工作、阻塞、下一步 | [current](current.md)                                                                              | 任务状态变化，替换更新                         |
| 跨Session任务细节      | `work/`下对应任务                                                                                  | 任务需要跨轮次／机器接手；普通小改动无需建文件 |
| 机器能力与平台限制     | [环境登记](development-environments.md)                                                            | 资源、工具、验证能力或限制变化                 |
| 操作步骤和副作用       | 对应运行手册                                                                                       | 命令、参数或准备条件变化                       |
| 默认加载入口与检查范围 | [文档输入](../scripts/documentation/inputs.mjs)、[检查规划](../scripts/development/check-plan.mjs) | 客户端加载范围、文件依赖或模块职责变化         |
| 可执行命令与依赖版本   | [package](../package.json)、锁文件和脚本                                                           | 实现变更；文档引用，检查其存在性               |
| 目标业务快照           | [dev-data.lock](../dev-data.lock.json)                                                             | 经授权发布并核验新快照                         |
| 实际状态与检查结果     | 本机active／manifest、数据库身份合同及run记录                                                      | 执行核验；仓库只保存有基线的结论               |
| 历史过程及原始审阅     | `history/`、`reviews/`                                                                             | 完成任务／归档旧状态；不冒充当前规则           |

每条规则只在责任页定义，其他入口链接到具体章节。先核对现行 Spec、代码与测试，发现差异时区分预期行为、实现和已有证据，再修正偏差。ADR 保留决策当时的理由，在原页注明被替代范围。README 提供使用入口，图谱展示关系。任务状态变化才改 current，交接细节只写对应 work 页。

三类容易混淆的选择分别由[实体版本](specs/entity-versions.md#版本可见性)决定页面可见内容，由[工作台](specs/development-workbench.md#页面数据与计算样例)决定本机读取哪个库，由[同步协议](specs/development-data-sync.md#一致性的定义与版本清单)决定跨机器比较哪些内容。数据库身份与角色权限由[环境合同](architecture/environment-contract-details.md)独立验证。

## 图谱维护约定

[项目现状与架构图谱](architecture/project-atlas.html)是现行可视化总览的唯一维护源，直接编辑此HTML；`output/`中的旧附件和生成器不再作为维护源。CONTEXT维护稳定术语与模块入口，图谱解释它们如何关联、运转以及当前能力边界；具体行为、字段和不变量仍由对应Spec、数据流文档及ADR负责。冲突必须在同一任务中核对实现与合同并修正，不能保留两套解释。

- **开始时**：配合CONTEXT按任务读取相关图：[资料与缓存](architecture/project-atlas.html#data)、[开发／门禁／交接](architecture/project-atlas.html#workflow)、[实体／版本／模块](architecture/project-atlas.html#entities)。涉及能力或平台状态时读[当前情况](architecture/project-atlas.html#now)及其依据，无需每次展开整份HTML。
- **变更时**：下层代码、数据模型、Spec、ADR、命令或环境结论改变了图中的能力边界、输入输出、权威存储、缓存、流程门禁、实体关系、版本语义、模块职责或实现入口，必须在同一任务中回写图谱。节点标题、定义、作用和图名只写在可见正文中，详情面板和目录直接读取。用 `data-detail` 补充实现边界，用 `data-files` 指向仓内依据。同步核对相关箭头、图例和正文。
- **交付时**：Session记录受影响图的ID与回写结果；判定无影响时写明理由。按图下依据核对语义，运行`pnpm docs:check`、`pnpm check`；修改HTML时另做格式、文件链接及相关交互检查。文档静态检查不自动证明图意与实现一致。受影响图未同步，任务不得标为完成。
- **证据与计划**：数量与验证结果标明时间、代码／数据基线及范围；计划链接任务，实施后同步图谱与状态。

## 按任务读取

国际化、界面文案与语言行为变更先读[全局国际化](specs/global-i18n.md)，游戏来源本地化仍读语义UI。

启动顺序见 [AGENTS](../AGENTS.md#开始任务与-context-范围)。下表只列任务需要的增量信息，跨模块时取并集。

| 任务                  | 追加读取                                                                                                                                                                      | 验证入口                                      |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| 图鉴UI                | [语义UI](specs/semantic-game-ui.md)、[设计系统](design-system.md)；涉及加载时读[列表](specs/infinite-lists.md)和[缓存](specs/browser-catalog-cache.md)                        | 对应组件及图鉴浏览流程                        |
| 技能作用和强度榜      | [技能作用](specs/ability-purpose.md)、[逐条复核](operations/catalog-refresh.md#逐条复核技能作用)                                                                              | 主色、效果、合法配置、排名、重做和更新复核    |
| 对局研究              | [推演与观测](specs/strategy-research.md)、[属性](specs/attribute-catalog.md)、[地图](specs/map-explorer.md)                                                                   | 推演已知答案、详情入口与观测复算              |
| 地图／寻路            | [地图](specs/map-explorer.md)、[本机来源](repositories/local-dota-map.md)或[公开来源](repositories/sloppy-map.md)                                                             | 已有地图算法、导入、组件用例；核对Dataset版本 |
| 属性图鉴              | [属性](specs/attribute-catalog.md)、[语义UI](specs/semantic-game-ui.md)、[实体版本](specs/entity-versions.md)；机制缺项见[Windows核验](work/attribute-engine-verification.md) | 属性映射、枚举、来源覆盖、公式与浏览流程      |
| 物品图鉴              | [物品](specs/item-catalog.md)、[英雄物品和状态](specs/hero-inventory.md)、[语义UI](specs/semantic-game-ui.md)、[实体版本](specs/entity-versions.md)                           | 物品适配器、固定来源与浏览流程                |
| 单位／资产            | [单位](specs/unit-catalog.md)、[资产ADR](adr/0004-database-icon-asset-datasets.md)、所用来源页                                                                                | 单位、资产及相关浏览／数据库检查              |
| Catalog导入／发布     | [Catalog](specs/hero-catalog-v2.md)、[来源](repositories/README.md)、[刷新门禁](adr/0003-catalog-refresh-gates.md)                                                            | 解析、差异、原子发布及数据库约束              |
| 同步／平台兼容        | [同步Spec](specs/development-data-sync.md)、[运行手册](development-data-sync-runbook.md)、[恢复ADR](adr/0008-development-snapshot-restore.md)、环境对应条目                   | 内容一致性、失败恢复及目标平台                |
| 数据库身份／迁移      | [环境合同](architecture/environment-contract-details.md)、[ADR0005](adr/0005-environment-contract.md)、[隔离验证](specs/environment-isolation-and-verification.md)            | 完整数据库合同检查                            |
| 检查／开发脚手架      | [按需验证与 CI](specs/development-workbench.md#按需验证与-ci)、[ADR0007](adr/0007-shared-development-workbench.md)、[开发手册](operations/development.md)                     | 检查选择、输入失效、对应组合验收              |
| 版本、Diff 与发布指针 | [实体版本](specs/entity-versions.md)、[ADR0009](adr/0009-entity-release-read-context.md)、[数据流](architecture/data-flow.md)                                                 | 两端版本、缺项、历史地址与默认选择            |
| 服务密钥              | [OpenDota 配置](specs/opendota-secret.md)                                                                                                                                     | 服务端配置与脱敏                              |
| 独立分支与跨机器接手  | [交接 Skill](../.agents/skills/medota2-handoff/SKILL.md)、[接手路径](development-data-sync-runbook.md#并行开发与接手)                                                         | 预检、代码与数据目标、各端验证                |
| 纯文档                | 本索引、该事实权威页及引用方                                                                                                                                                  | `pnpm docs:check`、格式检查；无需产品环境     |

## 文档清单

下表是文档状态的维护位置，`pnpm docs:check`核对覆盖。`active`为当前规则／操作／任务；`reference`为决策或固定证据，按适用范围读取；`historical`仅代表原基线。部分被取代的ADR仍保留有效条款，替代范围写在原页。

| 文档                                                                        | 状态       | 负责内容                                           |
| --------------------------------------------------------------------------- | ---------- | -------------------------------------------------- |
| [按需检查优化验收](history/2026-10-07-incremental-checks.md)                | reference  | 范围映射、单项重试、静态并行与耗时证据             |
| [环境验证归档](history/2026-10-20-environment-evidence.md)                  | historical | 10 月工具版本、工作区与平台验证证据                |
| [开发工具链升级验收](history/2026-12-12-toolchain.md)                       | reference  | 同输入编译器对照、独立运行和数据库回验             |
| [增量单测与范围验证](history/2026-12-12-incremental-tests.md)               | reference  | 用例精简、缓存命中、失败重跑与组合检查证据         |
| [工程入口与交接验证](history/2026-12-12-engineering-handoff.md)             | reference  | 默认读取量、图谱交互、临时 Git 同步与来源核验      |
| [开发目录与测试附件验收](history/2026-12-12-development-storage.md)         | reference  | 快速重启、测试附件、历史证据恢复与占用实测         |
| [前端搜索与配装验收](history/2026-12-12-frontend-audit.md)                  | reference  | 跨图鉴查询、版本对照、配装恢复与排序实测           |
| [全站交互与首屏速度](history/2026-12-19-interaction-latency.md)             | reference  | 全英雄和跨目录交互的计时、复测与冷启动边界         |
| [发布耗时分析与优化方案](work/publication-timing-plan-20261019.md)          | reference  | 原发布关键路径、收益估算与最终实测入口             |
| [CI准备与模块增量验收](history/2026-10-20-ci-incremental.md)                | reference  | 安装／准备／测试拆解、同范围对照与模块映射         |
| [发布检查优化验收](history/2026-10-20-publication-optimization.md)          | reference  | 读取恢复、取消回收、本机六轮对照与Linux发布实测    |
| [完整组合发布验收](history/2026-10-19-main-publication.md)                  | historical | 全部本地改动合入、跨平台门禁、失败修复与数据回验   |
| [同步副本与产物深度清理](history/2026-10-19-sync-storage-cleanup.md)        | historical | 同步载荷归档、离线恢复、闲置回收与第二轮空间验收   |
| [项目目录清理与增长治理](history/2026-10-19-storage-cleanup.md)             | historical | 容量盘点、来源缓存收缩、诊断归档与持续预算         |
| [Docker生命周期验收](history/2026-10-19-docker-lifecycle.md)                | historical | 最小运行集合、取消清理、保卷恢复与脚手架精简       |
| [开发内存与空间优化验收](history/2026-10-19-runtime-storage-performance.md) | historical | 堆预算、编译回收与存储治理                         |
| [开发内存增长定位](history/2026-10-19-development-memory-growth.md)         | historical | React调试保留链、真实压力对照与开发兼容            |
| [Tab与缓存实施](work/tab-cache-performance.md)                              | active     | 导航响应、版本资源复用与性能验收                   |
| [发布预检与失败恢复](work/publication-retry-performance.md)                 | reference  | 已发布流程、恢复入口与Windows原生取消复验          |
| [当前工作](current.md)                                                      | active     | 活动状态与接手                                     |
| [环境登记](development-environments.md)                                     | active     | 机器能力、限制与推荐                               |
| [同步运行手册](development-data-sync-runbook.md)                            | active     | 获取、发布、恢复操作                               |
| [设计系统](design-system.md)                                                | active     | 共用视觉规则                                       |
| [项目现状与架构图谱](architecture/project-atlas.html)                       | active     | 跨模块可视化总览、现状及实现入口                   |
| [数据流](architecture/data-flow.md)                                         | active     | 来源、存储与版本关系                               |
| [技术选型](architecture/technology-selection.md)                            | active     | 技术理由与演进条件                                 |
| [环境合同细节](architecture/environment-contract-details.md)                | active     | 身份、用途和权限概念                               |
| [环境合同历史审阅](architecture/environment-contract-review.md)             | historical | 2026-08-31审查基线                                 |
| [实体版本与Diff](specs/entity-versions.md)                                  | active     | 全局版本、实体身份、覆盖和端点比较                 |
| [ADR0009](adr/0009-entity-release-read-context.md)                          | reference  | 版本读上下文与完整端点Diff                         |
| [Catalog v2](specs/hero-catalog-v2.md)                                      | active     | Catalog、来源适配、关系、导入合同；UI见专项        |
| [英雄MVP](specs/hero-metadata-mvp.md)                                       | historical | 首版合同；兼容记录保留，现行Catalog见v2            |
| [全局国际化](specs/global-i18n.md)                                          | active     | 界面语言、请求上下文、文案与全工作流验收           |
| [i18n实施](work/global-i18n.md)                                             | active     | 国际化迁移范围、状态与验证                         |
| [i18n验证](history/2026-10-07-global-i18n.md)                               | historical | 双语实现、本机验证与复跑边界                       |
| [语义图鉴](specs/semantic-game-ui.md)                                       | active     | 玩家页面、搜索、游戏文本                           |
| [技能作用与分项强度](specs/ability-purpose.md)                              | active     | 主作用、条件标签、筛选与排名，逐版复核和准入       |
| [缺失名称补充验收](history/2026-10-07-name-enrichment.md)                   | reference  | 名称身份盘点、公开来源、用途名及固定版本验证       |
| [无限列表](specs/infinite-lists.md)                                         | active     | 连续加载与分块渲染                                 |
| [浏览器目录缓存](specs/browser-catalog-cache.md)                            | active     | 派生快照、同步与失效                               |
| [单位](specs/unit-catalog.md)                                               | active     | 单位模型、头像及缺项                               |
| [7.42a 字段覆盖](data/attribute-coverage-7.42a-7028.json)                   | reference  | 7028 的根级字段、枚举与物品参数                    |
| [属性字段覆盖审计](data/attribute-coverage-7.41e-7.41f.json)                | reference  | 两版根级数字字段、枚举字段与物品参数覆盖           |
| [对局研究](specs/strategy-research.md)                                      | active     | 局面、策略分支、时间推进与实测差异                 |
| [属性](specs/attribute-catalog.md)                                          | active     | 属性身份、同版引用、官方名称、机制与证据           |
| [属性机制Windows核验](work/attribute-engine-verification.md)                | active     | 同版客户端来源提取与实验交接                       |
| [物品](specs/item-catalog.md)                                               | active     | 物品定义、目录、配方与来源边界                     |
| [英雄物品和状态](specs/hero-inventory.md)                                   | active     | 装备、消费状态、A杖／魔晶、中立物品与附魔模拟      |
| [英雄物品和状态验收](history/2026-10-15-hero-inventory.md)                  | historical | 来源审计、组合验证、导航修复与交互采样             |
| [地图](specs/map-explorer.md)                                               | active     | 地图数据、操作、计算与估算边界                     |
| [视野模拟准备与后续接入](work/map-vision-occlusion.md)                      | active     | 近似算法、离线复现、Web接入与可选精度升级          |
| [视野算法准备验收](history/2026-10-08-map-vision-preparation.md)            | historical | 6944离线样例、算法检查与未覆盖范围                 |
| [视野Web接入验收](history/2026-10-08-map-vision-web.md)                     | historical | 连续放点、双阵营实时预览、检查与性能证据           |
| [工作台](specs/development-workbench.md)                                    | active     | 共享开发、反馈、检查与产物合同                     |
| [开发数据同步](specs/development-data-sync.md)                              | active     | 快照、切换、内容一致性协议                         |
| [隔离验证](specs/environment-isolation-and-verification.md)                 | active     | 显式isolated运行与数据库合同                       |
| [OpenDota配置](specs/opendota-secret.md)                                    | active     | 可选服务端秘密入口                                 |
| [开发操作](operations/development.md)                                       | active     | 启动、检查、构建、清理及排障命令                   |
| [Catalog与资产导入](operations/catalog-import.md)                           | active     | 首次来源、英雄／技能／单位图片导入                 |
| [Catalog刷新](operations/catalog-refresh.md)                                | active     | Review、发布、回滚与development调度                |
| [来源总览](repositories/README.md)                                          | active     | 各来源职责与选源                                   |
| [GameTracking](repositories/game-tracking-dota2.md)                         | reference  | 协议／引擎来源审阅                                 |
| [VPK定义来源](repositories/dota-vpk-updates.md)                             | reference  | 固定快照结构与适配边界                             |
| [dotaconstants](repositories/dotaconstants.md)                              | reference  | QA与图片路径参考                                   |
| [ReDota](repositories/redota.md)                                            | reference  | 单位截图来源和许可                                 |
| [Sloppy地图](repositories/sloppy-map.md)                                    | reference  | 固定公开地图版本与许可                             |
| [本机地图](repositories/local-dota-map.md)                                  | reference  | 6944取证、当前适配及引擎待验项                     |
| [ADR0001](adr/0001-hero-catalog-version-boundary.md)                        | reference  | Catalog原子版本                                    |
| [ADR0002](adr/0002-valve-local-asset-provider.md)                           | reference  | 只读来源／许可；供图方式被0004替代                 |
| [ADR0003](adr/0003-catalog-refresh-gates.md)                                | reference  | 刷新审阅门禁                                       |
| [ADR0004](adr/0004-database-icon-asset-datasets.md)                         | reference  | 数据库资产版本                                     |
| [ADR0005](adr/0005-environment-contract.md)                                 | reference  | 身份合同；开发连接复用由0007修订                   |
| [ADR0006](adr/0006-run-scoped-verification.md)                              | reference  | 显式隔离；日常共享规则由0007修订                   |
| [ADR0007](adr/0007-shared-development-workbench.md)                         | reference  | 共享工作台与按需验证                               |
| [ADR0008](adr/0008-development-snapshot-restore.md)                         | reference  | 开发快照与恢复                                     |
| [Windows开发启动记录](history/2026-10-07-windows-development-start.md)      | historical | 0010只读检查、独立恢复及本机运行对照               |
| [主图标记录](assets/medota2-icon.md)                                        | reference  | 图片来源、选择和导出参数                           |
| [固定Catalog审计](data/real-snapshot-audit-991daaf6.json)                   | reference  | 单次来源审计，不代表当前环境                       |
| [开发脚手架Review](reviews/development-scaffold-review-2026-10-06.html)     | historical | 0007的方案依据                                     |
| [早期完整工程方案](reviews/testing-to-delivery-refactor-2026-09-06.html)    | historical | 原候选方案；按需打开大HTML                         |
| [简版工程方案](reviews/testing-to-delivery-refactor-simple-2026-10-05.html) | historical | 原需求讨论与附录                                   |
| [空间审计](reviews/storage-audit-2026-10-06.md)                             | historical | 特定机器与时间的容量证据                           |
| [旧current完整快照](history/2026-10-06-current.md)                          | historical | 61个旧章节与原证据路径                             |
| [旧环境登记快照](history/2026-10-06-development-environments.md)            | historical | 环境观察历史                                       |
| [Context迁移与验收](history/2026-10-07-context-migration.md)                | reference  | 原章节去向、此次范围与验收                         |
| [全部变更发布验收](history/2026-10-07-main-publication.md)                  | reference  | main代码、完整快照、组合检查与平台边界             |
| [实体版本架构实施](history/2026-10-07-entity-version-foundation.md)         | historical | 第一阶段范围、基线、验证与下一次更新               |
| [属性参数命名审阅](history/2026-10-08-attribute-parameter-labels.md)        | historical | 两版逐项VPK查询、名称补充、未确认清单与验证        |
| [属性参数上下文命名](history/2026-10-08-attribute-context-names.md)         | historical | GPT-6-Luna逐项推定剩余双语名称与依据               |
| [属性原变量中文命名](history/2026-10-08-attribute-field-chinese-names.md)   | historical | GPT-6-Luna并行复核全部原变量中文标签与验证         |
| [四类图鉴表格视图](history/2026-10-10-catalog-table-views.md)               | historical | 属性列、全量排序、URL恢复与本机浏览验收            |
| [表格与菜单交互迭代](history/2026-10-10-table-interactions.md)              | historical | 全站冻结、列宽换行、共用菜单与按压反馈验收         |
| [英雄角色二级列](history/2026-10-10-hero-role-columns.md)                   | reference  | 八类角色补0、偏好兼容、分层表头与本机验收          |
| [Tab加载与缓存优化验收](history/2026-10-11-tab-cache-performance.md)        | reference  | 阶段0–3、版本缓存边界、1320次采样与剩余性能目标    |
| [Tab首屏图片预热](history/2026-10-13-tab-viewport-preload.md)               | reference  | 首屏图片解码、版本隔离与首帧交互验证               |
| [英雄详情布局与等级](history/2026-10-13-hero-detail-levels.md)              | reference  | 左右属性布局、简介提示、英雄与技能等级及验证       |
| [Tab切换等待优化](history/2026-10-13-tab-switch-latency.md)                 | historical | 单位占位延迟、首屏完整渲染及列表块复用             |
| [Fixture失败与架构修复](history/2026-10-10-fixture-repair.md)               | historical | 嵌套悬浮卡、视觉门禁、参数及验证收据               |
| [变化表格与影响排序](history/2026-10-08-changes-table.md)                   | historical | 紧凑分类、实体简述卡、语义方向与连续虚拟滚动验收   |
| [图鉴统计与即时搜索](history/2026-10-08-tab-search-tooltips.md)             | historical | 属性数量、变化实时搜索、页头说明提示与本机验证     |
| [属性完整术语匹配](history/2026-10-08-attribute-term-matching.md)           | historical | 两版中英全篇匹配、复合术语、枚举定位与验证         |
| [属性实体验收](history/2026-10-07-attribute-catalog.md)                     | historical | 属性、枚举、固定来源与验证边界                     |
| [物品实体验收](history/2026-10-07-item-catalog.md)                          | historical | 物品实施、专项验证与并行检查边界                   |
| [物品参数名称补全](history/2026-10-07-item-parameter-labels.md)             | reference  | 注释标签、字段释义、两版补名与验证边界             |
| [地图紧凑UI](history/2026-10-07-map-compact-ui.md)                          | historical | 本轮布局与验证                                     |
| [地图顶栏分组](history/2026-10-08-map-toolbar.md)                           | historical | 顶栏收窄、状态分组、工具轨与属性栏上移及本机验证   |
| [地图工具栏移左](history/2026-10-08-map-left-tools.md)                      | historical | 工具移左、顶部湍流开关、缩放数字复位与地图视区加高 |
| [地图默认配置与营地悬停](history/2026-10-08-map-camp-hover.md)              | historical | 默认开关、完整悬停、固定浮层与本机验证             |
| [地图资产包接入](history/2026-10-09-map-assets-integration.md)              | reference  | v3图片、逐点映射、单位缺图补充与本地验证           |
| [地图工具与情景显示](history/2026-10-09-map-tools-scenarios.md)             | historical | 工具字号／Esc、兵营状态与紧凑视野来源卡片          |
| [地图英雄显示与悬停](history/2026-10-09-map-hero-interactions.md)           | reference  | 英雄占格、选择、悬停放大、同版视野／移速及验证     |
| [2026-10-08全部本地变更发布](history/2026-10-08-main-publication.md)        | historical | 本轮组合检查、完整快照、精确提交CI及接手边界       |
| [2026-10-09全部本地变更发布](history/2026-10-09-main-publication.md)        | reference  | 地图组合检查、v3资产快照、精确提交CI及接手边界     |
| [2026-10-11全部本地变更发布](history/2026-10-11-main-publication.md)        | reference  | Tab缓存与角色列整合、初始化修复、CI与完整数据交接  |
| [2026-10-10全部本地变更发布](history/2026-10-10-main-publication.md)        | reference  | 图鉴表格、全站交互、Fixture发布修复与数据交接      |
| [地图Web与品牌发布](history/2026-10-08-map-web-publication.md)              | historical | 近似视野、营地、英雄图标、快照与语言旅程CI修复     |
| [反隐标记与选中态减轻](history/2026-10-12-sentry-marker.md)                 | reference  | 细环、选中框与徽标减轻，地图专项和实页核对         |
| [冷构建完整发布](history/2026-10-12-cold-publication.md)                    | reference  | 冷构建4分45.7秒、原断言保留及最终零重试            |
| [表头修复与发布](history/2026-10-12-header-menu.md)                         | reference  | 留白悬停修复、flaky阻断及4分15.3秒零重试发布       |
| [完整发布5分钟验收](history/2026-10-11-publication-full-gates.md)           | reference  | POST预热、核心并行及全量发布4分27.6秒              |
| [CI精简与完整发布实测](history/2026-10-11-ci-simplification.md)             | reference  | 共用准备、固定6片、增量4分56.2秒与广范围边界       |
| [发布失败恢复与5分钟验收](history/2026-10-11-publish-retry.md)              | reference  | 静态预检、定向复验、协同取消及4分48.6秒完整发布    |
| [推送合入提速实测](history/2026-10-11-publication-performance.md)           | reference  | 候选并行、CI分片、跨架构视觉与端到端耗时           |
| [发布流程优化](history/2026-10-07-publication-optimization.md)              | reference  | 候选门禁、fixture前置、阶段收据、CI续接与验证边界  |
| [数据库读取稳定性](history/2026-10-08-database-read-resilience.md)          | reference  | 变化页池等待超时、端点快照、连接恢复及本机测量     |
| [开发反馈修复](history/2026-10-07-development-feedback.md)                  | reference  | 扩展干扰、扫描边界、编译器与隐藏视口验收           |
| [Windows本机发布复验](history/2026-10-09-windows-publication.md)            | historical | Node22组合验收、路径与fixture隔离修复              |
| [Windows复验任务](work/windows-native-validation.md)                        | active     | 平台失败的接手步骤与解除条件                       |
| [实体版本与 Diff 优化](work/entity-version-diff.md)                         | active     | 第一阶段实施、后续范围及真实更新验收               |
| [7.42a 逐项审阅](work/7.42a-review.md)                                      | reference  | 195 项变化、处理与两版游戏原文                     |
| [7.42a 资料与核验](work/7.42a-update.md)                                    | active     | stg 版本、属性与图片覆盖                           |
| [7.41f 更新与 VPK Diff](work/7.41f-update.md)                               | active     | 收录、官方说明与真实Diff                           |
| [7.41e → 7.41f 字段差异](data/vpk-diff-7.41e-7.41f.json)                    | reference  | 固定字段差异及首发后核对                           |

## 维护与自动检查

新增、改名或改变职责时更新本表及入站引用；现行文档中的操作命令必须存在。文件级替代关系使用 `superseded-by` 注释，原文说明部分或完整替代范围，检查器验证目标与无环性。

默认上下文由 AGENTS 和 CONTEXT 组成，目标合计 20 KiB 以内。Claude 通过根导入文件读取两者，OpenCode 原生加载 AGENTS 并从配置补读 CONTEXT。历史材料和大型HTML按链接取证；本机附件缺失时注明未知并提供复现步骤。历史日期或“通过”不代表当前验收。

`pnpm docs:check`核对清单与现行 Spec 路由、Skill 入口、客户端引用、链接与锚点、命令和图谱文件。检查只读本地内容，命令参数、实际行为和自然语言仍需按任务核对。静态检查失败修复后再交付；语义一致性通过相关合同和接手场景人工核对。
