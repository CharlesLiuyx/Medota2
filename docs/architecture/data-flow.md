# 数据流与权威存储

术语由 [CONTEXT](../../CONTEXT.md) 定义；本文维护跨模块的数据流、写入者和版本关系，字段细节由各专项 Spec 维护。

## 从来源到页面

```mermaid
flowchart TD
    V[锁定 VPK commit 与文件哈希] --> I[来源适配与校验]
    I --> C[PostgreSQL 不可变 Hero Catalog]
    C --> H[按数据库身份确定可见版本和默认选择]
    A -. 同版英雄与技能图片 .-> H
    H --> R[所选 Release]
    R --> W[显式版本只读查询与语义展示]
    V --> U[绑定 Catalog 来源的单位与物品只读模型]
    R -. 选择匹配来源 .-> U
    U --> W
    C --> T[同版属性与对象引用索引]
    U --> T
    E[固定提交机制文本与审阅公式] --> T
    T --> W
    C --> PR[两端目录差异与技能依赖]
    U --> PR
    PN[固定公告与逐条结论] --> PR
    PR --> PI[逐版核验技能作用索引]
    PI --> W
    PI --> PG[完整发布检查]
    N[按固定commit审阅的名称与证据] --> U
    N --> W
    P[核验后的图片来源] --> A[独立 Asset Dataset 与 head]
    C -. Catalog 绑定 .-> A
    A --> W
    P --> MI[英雄小地图图标对象与内容寻址清单]
    C -. 显式Catalog及source commit绑定 .-> MI
    MI --> W
    M[固定公开来源或原生地图资源] --> D[不可变地图文件包]
    D --> S[地图集合与显式版本选择]
    S -. 同补丁唯一地图 .-> R
    W --> B[页面及浏览器派生缓存]
    QA[dotaconstants 参考快照] --> Q[隔离 QA 对比结果]
    C --> Q
```

| 数据                       | 权威内容／选择                                                                              | 写入者与消费者                                        | 版本及验证                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------- |
| 原始定义与本地化           | 锁定 Git 对象及 source manifest                                                             | 来源适配器读取；来源仓库不由产品写回                  | 完整 commit、文件SHA、客户端／导入器／schema版本；不用工作树mtime |
| Hero Catalog               | PostgreSQL 不可变记录，按[版本可见性](../specs/entity-versions.md#版本可见性)选择           | 导入Worker生成候选，受门禁函数提升／回滚，Web只读查询 | Hero／Ability／Facet／关系／本地化使用同一Catalog版本             |
| 英雄／技能、单位与物品图片 | PostgreSQL 资产对象、LoD、绑定与各自的指针，见[物品补图](../specs/item-catalog.md#图片资产) | 资产导入器写入，图片路由读数据库                      | 独立资产版本绑定Catalog；来源、图片构建号、转换器分别记录         |
| 单位定义                   | 所选Catalog固定commit的Git文件                                                              | `readPinnedUnitSnapshot`构建进程内只读模型            | 核对steam.inf与文件checksum；未形成独立数据库Unit Dataset         |
| 属性与机制证据             | 同Catalog英雄／技能及固定来源单位／物品；代码中审阅过的证据摘录                             | attributes仓库构建最多两版内存索引，分页API及详情读取 | 无独立Dataset／head；文件hash与提交绑定，未知公式待同版引擎验证   |
| 物品定义                   | 所选 Catalog 的物品定义、编号、中立池、推荐表与双语文本                                     | `readPinnedItemSnapshot`构建只读模型                  | 校验steam.inf，保留文件hash与原文；未持久化独立Dataset            |
| 补充语义文本               | 与Catalog来源匹配且通过checksum核对的本地化文件                                             | 展示服务只读补充                                      | 不匹配时只显示可确认内容；完整持久化仍待实施                      |
| 名称研究补充               | 代码内审阅资源：实体身份、双语名称、证据URL／commit／文件SHA、用途名标记                    | 文本服务与单位／物品只读模型填补缺名，不写业务表      | 只适用声明的source commit；同版文本优先，历史来源不能提供当前玩法 |
| 地图                       | 所选Dataset文件及provenance；Collection声明版本与默认项                                     | 提取／导入Worker生成新目录，地图服务只读              | 每份底图、实体、地形和来源哈希核对；与Catalog版本独立             |
| 内存／IndexedDB            | 已验证业务版本的派生副本                                                                    | 服务端投影、浏览器同步与筛选                          | 按版本与摘要复用，损坏可重建，不能回写规范值                      |

### 技能作用与更新

[版本复核](../operations/catalog-refresh.md#逐条复核技能作用)读取前后目录、固定单位与物品和公告摘要。审阅者在[版本索引](../../src/data/ability-purposes/index.ts)登记增量，在[复核登记表](../../src/data/ability-purposes/reviews/index.ts)保存结论。展示只读取目录身份和完整摘要相符的标注。卡片、在线查询与缓存副本共享[作用与强度规则](../specs/ability-purpose.md)。原始公告和工作草稿留在本机。

## 固定来源读取

英雄和技能玩法以锁定的 VPK 定义为准。dotaconstants 仅用于核对和有证据的图片路径映射。地图、图片和游戏定义分别记录版本，缺少客户端证据时保留未知。

[来源查找](../../src/importers/dota-vpk/source-roots.ts)以所选 Catalog 的完整提交为键，依次尝试 `DOTA_VPK_WORKTREE_ROOT/<commit>`、`.medota2/cache/worktrees/<commit>`、`DOTA_VPK_UPDATES_PATH`，跳过重复路径。应用快照后，工作台会将活动来源目录提供给第一个入口。本机新导入的版本与另一台机器交接的快照可共存。

- [单位](../specs/unit-catalog.md#数据边界)、[物品](../specs/item-catalog.md#来源与版本)与[补丁识别](../../src/importers/dota-vpk/gameplay-version.ts)从固定 Git 对象读取。先核对该提交的 `steam.inf` 与数据库记录的 SHA-256，再读取对应定义或变更日志。
- [补充本地化](../specs/semantic-game-ui.md#本地化文件与版本)按记录校验文件原始字节。来源缺失或不匹配时保留缺项，不跨版本借用内容。
- 地图优先读取 Collection，兼容单包配置。视野、导航和覆盖结果按地图修订与算法派生，不能回写 Dataset。计算、缓存与回退见[地图合同](../specs/map-explorer.md#近似地面视野模拟)。
- 服务器核验环境、读取权限和来源后复用版本投影。[浏览器缓存](../specs/browser-catalog-cache.md)保存可重建的目录和资源，变更证据与地图场景按需加载。

## 从版本资料到对局研究

英雄详情把英雄内部名和 Release 交给研究页。服务端按 Catalog ID 取得英雄字段和导入身份，可选地标只读同客户端构建且校验通过的地图包。浏览器用图鉴公式算出每个方案的生命、护甲和移速。生命与护甲用于估算承伤，移速与路程决定事件时间。观察到的信号触发对手策略，改变目标的可用时间。

研究 JSON 由用户保存。复算时重新查证版本与原始字段，重新运行规则，再与有来源的观测逐项比较。原始定义、研究预测和手工观测各自保留。推演结果不参与目录发布、地图版本选择或业务快照同步。具体证据边界见[对局研究](../specs/strategy-research.md)。

## 跨工作区同步

同一数据锁上的节点通过[私有增量分支](../specs/development-data-sync.md#同一快照上的增量补充)交换模块清单与内容对象。工作台用本机固定来源构建地图和缺图预览，按原地图索引摘要与图片批次限制读取。完整快照单独核验。

```mermaid
flowchart LR
    L[已导入业务表及图片和完整来源及地图] --> E[一致性导出与哈希核验]
    E --> P[经授权发布的私有不可变快照]
    P --> K[代码 dev-data.lock 绑定目标]
    K --> F[另一工作区获取并验证]
    F --> R[复用未变数据库或恢复独立候选]
    R --> A[原子选择数据库与来源及地图]
    A --> W[本机 Web 和状态核验]
```

| 层           | 权威与责任                                                                                                     |
| ------------ | -------------------------------------------------------------------------------------------------------------- |
| 目标版本     | [dev-data.lock.json](../../dev-data.lock.json)在选定代码提交中固定数据commit、快照、manifest及schema／迁移摘要 |
| 交接内容     | 私有仓库中的不可变manifest及内容寻址对象；业务表、图片、来源和全部地图版本共同核验                             |
| 本机活动选择 | 受管active清单与applied manifest选择数据库lease和依赖；保留旧候选和切换恢复记录                                |
| 运行身份     | 本机receipt与数据库身份／权限合同联合验证；不从其他机器复制身份或凭据                                          |
| 一致性观察   | `pnpm data:status`在核验时间报告代码改动、目标／实际摘要和问题；报告不是其他机器的实时状态                     |

导出使用一致性只读事务；数据库有变化时在独立受管候选恢复，未变化时允许复用已验证数据库。地图或来源变化仍需验证和切换，不能被相同数据库摘要掩盖。切换受锁与写入保护约束，旧库和失败候选保留，内容不一致不能宣称同步完成。

快照选择与运行身份分开核验。发布、获取与恢复步骤见[同步运行手册](../development-data-sync-runbook.md)，内容一致性与本地副本回收由[同步合同](../specs/development-data-sync.md)维护。

## 代码入口与变更范围

| 任务              | 入口                                                                                                                        | 必须同时核对                                                                |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Catalog来源与入库 | `src/importers/dota-vpk/`、`src/workers/import-catalog.ts`、`src/server/repositories/`                                      | [Catalog合同](../specs/hero-catalog-v2.md)、来源版本、数据库门禁            |
| 单位及补充文本    | `src/server/repositories/units.ts`、`src/server/services/game-localization.ts`                                              | 同Catalog来源、来源缺失行为、[单位合同](../specs/unit-catalog.md)           |
| 属性实体          | `src/server/repositories/attributes.ts`、`src/server/services/attribute-catalog.ts`、`src/data/attributes/evidence.v1.json` | [属性合同](../specs/attribute-catalog.md)、字段别名、证据提交、分页版本绑定 |
| 地图包与寻路      | `src/importers/dota-map/`、`src/server/map/`、`src/domain/map/`                                                             | [地图合同](../specs/map-explorer.md)、Dataset版本、导航及碰撞估算边界       |
| 对局研究          | `src/domain/hero-stats.ts`、`src/domain/research/`、`src/app/research/`                                                     | [研究记录与实测](../specs/strategy-research.md)                             |
| 浏览器目录        | `src/server/services/catalog-replica.ts`、`src/domain/catalog-replica.ts`                                                   | [缓存协议](../specs/browser-catalog-cache.md)、版本原子性和回退             |
| 业务快照交接      | `src/development/data-sync/`、`src/config/data-sync-state.ts`                                                               | manifest／schema、依赖完整性、活动身份和恢复门禁                            |

数据流变动更新本文的相应节点及专项合同；具体快照数字留在lock、manifest或带时间的审计记录，不在总览多处手写。

## 统一版本与变化

[版本索引](../../src/server/services/releases.ts)按[实体版本合同](../specs/entity-versions.md#版本可见性)解析 Release。所选 Catalog、来源提交和资产各自固定，地图独立记录客户端构建。[端点比较](../../src/server/services/entity-version-diff.ts)从两个完整状态派生变化，保留来源、实现版本、未知结构和覆盖缺项。

## 地图用途资产

英雄小地图图标是用途独立的小型内容寻址清单：`hero-minimap-icons.v1.json`只保存Catalog/source commit及官方URL、原图和对象SHA-256；图片和四级LoD仍由`asset_objects`／`asset_blobs`／`asset_variants`保存。显式导入器下载并验证完整英雄集合后事务追加对象，成功后原子写清单；不更改原有头像head。地图只读接口按英雄身份、用途provider及对象hash读取，旧hash仍指向原对象，运行时离线。CDN来源的commit／客户端构建为空。完整业务快照自动包含这些现有表中的对象；新增清单必须和完整业务数据一起交接，只有代码没有图片时显示待补充。该补充不新增schema或数据库迁移。

地图英雄用途投影先按Catalog/source commit读取已有小地图图标引用，并逐文件验Catalog原始hash后解析英雄BoundsHullName，只有同客户端已审阅hull半径可用于占地；地图再引用这份英雄身份投影。来源／查询／覆盖通过验哈希GNV共享原生格原点，底图边界不再决定原生地图格偏移。原生 HUD 图集与单位用途映射按[地图资产合同](../specs/map-explorer.md#v3小地图资产)核对客户端、地图修订和对象哈希。地图展示层按[7.41f 模板](../specs/map-explorer.md#跨版本地图展示)为相同对象匹配可用图标和组合标题。营地卡合并同图经济与时间表，缺项提供邮件草稿入口。
