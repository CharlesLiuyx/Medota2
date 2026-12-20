# Catalog 与资产导入

先按[更新手册](catalog-refresh.md#运行合同)核对 stg 目标库。导入按[Catalog 合同](../specs/hero-catalog-v2.md#112-工作流)提交目录和英雄、技能图片，页面按[版本可见性](../specs/entity-versions.md#版本可见性)选择可读版本。

## 锁定上游数据

推荐从远端发现并锁定精确 commit：

```bash
pnpm data:source:discover:vpk
pnpm data:source:lock:vpk --commit <40-character-sha>
pnpm data:import:catalog --lock <lock-file>
```

也可以在 `.env` 中把 `DOTA_VPK_UPDATES_PATH` 指向已有的只读 checkout，再运行：

```bash
pnpm data:import:catalog
```

记录导入返回的 `runId`、`catalogVersionId` 和 `sourceCommit`，通过导入记录核对[转换代码指纹](../specs/hero-catalog-v2.md#103-版本与幂等)。为指定提交补图时，把该 ID 传给下方各图片导入命令的 `--catalog-version` 参数。省略参数会选择 stg 默认版本。日常跟随上游并一起准备图片时使用[手动刷新](catalog-refresh.md#手动刷新)。

受管来源缓存按固定commit浅获取，工作树仅展开NPC、版本文件及中英本地化；固定Git对象仍可读取完整该版文件树。首次获取需要网络，已缓存提交的再次准备可离线完成。旧缓存有未提交修改时拒绝收缩；先保存并核对，不自动覆盖。现有用户配置的外部来源仓库保持只读。

更新英雄数值规则前，设置 `DOTA_VPK_UPDATES_PATH` 指向固定提交的只读 checkout，运行 `pnpm data:audit:catalog --value-effects`。比较前后两版的 `sourceCommit`、`valueEffects.rulesSha256`、分类计数、`review` 候选和 `unsupportedModifiers`。候选包含名称相似的参数，须回看来源定义和同版本地化。复核装备唯一组、状态等级、升级与天赋覆盖后补充 `tests/unit/value-effects.test.ts`，在 `supportsValueEffects` 登记已核对的提交。新版本默认关闭未核对的投影。

## 英雄与技能图标

如果本机有 Dota 2 VPK 和 [Source 2 Viewer CLI](https://github.com/ValveResourceFormat/ValveResourceFormat/blob/master/docs/guides/command-line.md)，配置只读输入与新的版本化输出目录：

```dotenv
DOTA_VPK_PATH=/absolute/path/to/game/dota/pak01_dir.vpk
SOURCE2VIEWER_CLI_PATH=/absolute/path/to/Source2Viewer-CLI
DOTA_VALVE_ASSET_PATH=.medota2/cache/valve-assets/<client-version>
DOTA_VALVE_ASSET_CLIENT_VERSION=<client-version>
```

```bash
pnpm data:extract:assets:vpk
pnpm data:import:assets
pnpm data:audit:assets
```

本机没有完整 VPK 资产时，可在导入阶段显式下载 Valve Steam static 资源：

```bash
pnpm data:import:assets --download-missing
pnpm data:audit:assets
```

网页运行时不访问 CDN。解析优先级为“VPK 精确资源 → Steam 官方精确资源 → VPK alias → Steam 官方 alias → generated fallback”。普通离线开发允许可审计 fallback；正式资产验收默认要求 `generated_fallbacks = 0`。

提取器不会覆盖已有输出目录，先在同一父目录原子 staging，并通过 manifest 固化 VPK/CLI/ClientVersion 指纹。完整设计与发布门禁见 [ADR 0002](../adr/0002-valve-local-asset-provider.md) 和 [ADR 0004](../adr/0004-database-icon-asset-datasets.md)。

## 单位头像

```bash
pnpm data:import:unit-assets
# 可选，额外从固定 ReDota 提交导入模型截图
pnpm data:import:unit-assets --portrait-commit f51e568e6ef45e32e1a7d21def805bdd7604568b
```

默认下载 Valve Steam CDN 单位头像；`--portrait-commit` 启用可选 ReDota 模型截图，必须给出完整 Git commit。`--reuse-portraits` 保留同一 Catalog 和补充来源提交已有的独立／共用头像，只重新处理其余条目；不加此参数会重新下载。下载失败不切换资产 head；所有单位都有独立头像、共用头像、关联技能图标或缺图的明确记录。页面 `/valve-assets/unit/[key]?v=...&width=64` 只读取数据库。图片版本与 Catalog 绑定，但 CDN / 社区截图的游戏构建号未经确认。原始图片保存在本机数据库，不写入仓库；外部发布前仍需审查 Valve 资产许可。详细来源见 [ReDota 审阅](../repositories/redota.md)。

`--catalog-version <UUID>` 可为指定历史或待审候选准备单位头像；Red／rejected 候选拒绝处理。准备图片不会批准或提升 Catalog。

## 物品图标

```bash
# 默认当前版本，历史版本可指定 --catalog-version <UUID>
pnpm data:import:item-assets
```

只读核对全部可见版本可运行 `pnpm exec tsx --conditions=react-server scripts/analysis/audit-item-coverage.ts`。逐版查看定义、编号、附加文本、配装候选、档位、名称和参数缺项、未解析说明、配方引用，以及具有原图与全部三个缩略尺寸的实际图片绑定。输出还含来源文件摘要。新版本导入返回 `itemCoverage`，物品补图返回 `coverage` 和 `missing`。核对缺名字段与新机制后再按[物品合同](../specs/item-catalog.md#参数名称补充)增加对应提交的审阅记录。

原生资源使用上方的 VPK 提取配置和新目录。提取器读取 VPK 旁的 `steam.inf`，检查 ClientVersion，记录 SourceRevision，结束时核对版本文件和 VPK 索引未变化。新增过滤目录 `panorama/images/items/`。同版物品图导入自动尝试该目录，旧版清单或不同客户端跳过原生图片，同构建但修订不符会报错。Windows 操作见[交接记录](../work/7.42a-update.md#windows-物品交接)。

从固定 Catalog 来源读取完整物品身份，缺少原生资源时下载 Valve Steam static 图片；图纸共用原生recipe图标。导入前下载与解码，只有完整批次能更新正式图片指针。stg 可以使用部分图片，缺失原图的物品明确显示缺图。解码或 LoD 校验失败仍中止导入。相同内容重复导入幂等。图片页面路径为 `/valve-assets/item/[key]?v=...&width=64`，运行时只读数据库。CDN构建号未知，不能视作历史客户端原图认证。许可与英雄资产相同；不得因此自动对外发布。

对 6993 和 7028，若 Valve CDN 返回 404，导入器会尝试[已核对的物品图片](../specs/item-catalog.md#图片资产)。原图来自 [Sloppy 固定目录](https://github.com/sikleq/Sloppy/tree/65130868bb4ce54d9403c5adcbab7e25219db271/icons/items)。新增图标须独立核查文件、物品身份和出处。[纹理索引](../repositories/game-tracking-dota2.md#7028-资源核对)只能核对游戏文件路径与 CRC，无法提供像素。若图片不全，修复来源后对原候选重试 `pnpm data:import:item-assets --catalog-version <candidate-id>`，启用前确认完整性及四档图片。已批准的同一候选可重试图片导入，批准记录不替代完整性检查。

遇到旧快照与当前 schema 不匹配，按[同步运行手册](../development-data-sync-runbook.md)核对迁移兼容性与恢复路径。

## 完整版本收录

按[完整发布条件](../specs/entity-versions.md#存储导入与同步)核对候选。补图时始终指定同一 Catalog，保留原有肖像来源参数，另行准备[同补丁地图集合](../specs/map-explorer.md#建立可选择的版本集合)。

每次导入后查看 `abilityPurposes`。依照[逐条复核技能作用](catalog-refresh.md#逐条复核技能作用)处理新技能、重做、升级与全局机制。目录已经写入但作用复核未通过时，直接使用原候选 ID 修正和复验。

```bash
pnpm data:import:unit-assets --catalog-version <dataset-version-id> --reuse-portraits
pnpm data:import:item-assets --catalog-version <dataset-version-id>
```

记录缺项、审核结果和图片批次。审阅、提升及目标库选择见[更新手册](catalog-refresh.md#运行合同)。

## 英雄小地图图标

地图来源标记使用官方Steam static的`dota_react/heroes/icons/<hero>.png`，区别于图鉴横版头像。为明确的Catalog集合导入：

```bash
pnpm data:import:hero-minimap-assets:local --catalog-versions ff83d8f6-f828-4a50-a2d4-42f59624e671,3afd349f-9081-4c11-9c0d-8be765137ec9
```

开发sandbox使用`pnpm data:import:hero-minimap-assets`并传相同参数格式、该环境实际Catalog UUID。命令拒绝未知／Red／rejected Catalog，先下载完整英雄集合并验证图片与四级LoD，再事务追加现有图片对象，最后原子生成`src/data/map/hero-minimap-icons.v1.json`。清单以内容hash为版本，保留Catalog/source commit、URL及原图hash；图片metadata记录导入时间、转换器、schema及未知客户端构建。重复导入相同字节复用对象，不修改Catalog或现有资产head；失败不得留下部分清单。原生图标可能为32×31等非正方形，保留原始尺寸和透明度。

没有新增migration。导入增加本机业务数据，应在`pnpm data:status`中视作本地修改；已授权交接时由完整业务快照携带数据库对象，代码只携带清单。此命令不授权上传、推送或发布Valve图片。

## 地图资产包与单位缺图补充

从[独立资产包交接](../development-data-sync-runbook.md#独立资产包交接)取得v3 ZIP，核对SHA-256并解压到新的忽略目录。导入器只接受已审阅manifest摘要，并逐项验证707文件，不执行包内脚本。

```sh
pnpm data:import:map-icons:local --package output/map-assets-20261009-v3
```

开发sandbox使用`pnpm data:import:map-icons`，参数相同。先准备350图片及四级LoD，再核对本机6944 Catalog和已有单位资产版本所记录的npc_units源hash，事务内追加图片对象并补齐原先unavailable的明确匹配单位。既有单位资产版本必须存在，缺失时先按本页单位头像流程导入；不改Catalog head。事务提交后原子写`src/data/map/package-icons.v1.json`；中断可用同一包重跑，对象与单位补充幂等，既有图片不降级。

清单、实现与完整业务快照须一起交接；本地导入后数据与原lock存在差异是预期状态，不能声称已经跨机器发布。按授权的`pnpm push`流程交接前，运行范围检查、图片HTTP／地图及单位真实浏览；接收环境通过`pnpm sync`消费发布后的完整快照。用户未要求发布时保持本地待审阅。
