# Medota2 项目上下文

## 产品与边界

本地 Dota 2 数据与图鉴平台，资料保留版本和来源。已有简体中文／英语界面、Release浏览与Diff、Hero Catalog v2、英雄／技能／单位／物品／属性图鉴、独立图片资产、地图、静态寻路与近似地面视野、对局片段推演和观测核对、浏览器缓存、共享工作台及业务快照同步。比赛、玩家、实时对局、replay和远程production尚未落地。

单位与物品仍是匹配Catalog固定Git来源的只读模型；地图使用独立文件包。[数据流](docs/architecture/data-flow.md)维护版本与存储关系，活动状态见[current](docs/current.md)，专项合同按[导航](docs/README.md#按任务读取)。

[项目图谱](docs/architecture/project-atlas.html)展示概念关系、流程与现状。

## 稳定概念

- **Source Snapshot**　实际读取的来源、commit／URL、文件及 checksum、客户端版本；保留未知字段
- **Entity Name Supplement**　按实体身份与固定来源提交审阅的名称补充；保留证据及用途名标记，只补名称，不能提供当前玩法数值
- **Hero Catalog**　英雄、技能、命石、关系、本地化共享的不可变业务版本
- **Asset Dataset**　绑定 Catalog 的独立图片版本；英雄／技能、单位和物品资产分别选择 head
- **Release**　URL 中固定的只读版本，组合当前环境可用的 Catalog 和同补丁地图，客户端构建独立记录
- **App locale**　界面语言独立于Release；URL／偏好选择，注册表映射资料语言；应用文案随代码发布，游戏术语优先官方VPK
- **Current head**　Catalog 发布指针。环境怎样选择默认版本见[版本可见性](docs/specs/entity-versions.md#版本可见性)。
- **Attribute**　独立属性身份及同版对象引用；通用语义有审阅别名，专属参数按对象隔离，数值／枚举／组合标记及机制证据固定来源提交
- **Unit snapshot**　绑定 Catalog source commit 的单位只读模型；缓存不等于持久 Dataset
- **Map Dataset / Collection**　每版地图的底图、实体、地形、来源包；集合负责版本入口和默认选择
- **Development snapshot**　跨工作区交接的完整业务快照，由选定代码提交中的 lock 指定。各工作区分别验证活动数据与数据库身份。
- **Environment / Data class**　stg、prd 是应用阶段。数据库用途和数据类别由[环境合同](docs/architecture/environment-contract-details.md#runtime-environment)校验。
- **Workspace / Environment ID**　工作区对应一份 checkout 和本机运行状态。workspace ID 标识实例，环境标签用于登记机器能力，数据库有独立身份。
- **Run / Session**　一次执行证据与一次协作任务；两者都不代替代码／数据版本
- **Hero Build Preview**　同英雄、同 Catalog 下的等级、技能、天赋、装备和状态组合。按已建模效果投影数值，保留来源与缺项，详见[配装](docs/specs/hero-inventory.md)。
- **局面**　某一时刻的已知条件与未知项。推演还需保留已发生和待发生的事件。参与者只依据自己能看到的信息行动
- **本机候选**　已生成、尚未提升的 Catalog。审阅决定、stg 可见性和发布指针是三个独立状态。
- **研究记录**　保存所用版本、共同起点、各分支选择、规则、预测与观测。判断游戏结算以同构建同条件的运行时证据为准
- **计算任务**　输入、参数、实现版本和输出；样例使用真实实现，旧结果不能覆盖新结果

版本资源是经身份及来源核验的可丢弃派生数据；按固定资源键共享加载、预算淘汰，缓存不能替代版本校验或业务存储。

## 模块入口

| 范围               | 代码入口                                                                                                                                   | 合同入口                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Catalog 导入／查询 | `src/importers/dota-vpk/`、`src/server/repositories/`                                                                                      | [Catalog](docs/specs/hero-catalog-v2.md)                                                   |
| 图鉴 UI／缓存      | `src/app/heroes/`、`src/app/abilities/`、`src/components/`、`src/domain/hero-build.ts`、`src/domain/hero-stats.ts`、`src/server/services/` | [语义 UI](docs/specs/semantic-game-ui.md)、[缓存](docs/specs/browser-catalog-cache.md)     |
| 对局研究           | `src/domain/research/`、`src/app/research/`                                                                                                | [对局研究](docs/specs/strategy-research.md)                                                |
| 全局国际化         | `src/i18n/`、`src/proxy.ts`                                                                                                                | [国际化](docs/specs/global-i18n.md)                                                        |
| 单位与资产         | `src/domain/units.ts`、`src/server/repositories/units.ts`、`src/importers/valve-assets/`                                                   | [单位](docs/specs/unit-catalog.md)                                                         |
| 物品图鉴           | `src/domain/items.ts`、`src/server/repositories/items.ts`、`src/app/items/`                                                                | [物品](docs/specs/item-catalog.md)                                                         |
| 属性图鉴           | `src/domain/attributes.ts`、`src/domain/attribute-mechanics.ts`、`src/server/repositories/attributes.ts`、`src/app/attributes/`            | [属性](docs/specs/attribute-catalog.md)                                                    |
| 地图与计算         | `src/domain/map/`、`src/importers/dota-map/`、`src/server/map/`、`src/components/map/`                                                     | [地图](docs/specs/map-explorer.md)                                                         |
| 数据库身份与迁移   | `src/server/environment/`、`src/server/db/`、`drizzle/`                                                                                    | [环境合同](docs/architecture/environment-contract-details.md)                              |
| 开发／同步／检查   | `src/development/`、`src/development/data-sync/`、`scripts/development/`、`src/workers/`                                                   | [工作台](docs/specs/development-workbench.md)、[同步](docs/specs/development-data-sync.md) |
| 验证               | `tests/unit/`、`tests/journeys/`、`tests/integration/`、`tests/e2e/`、`src/testing/`                                                       | [开发操作](docs/operations/development.md)                                                 |

实体版本、跨版本身份、覆盖与Diff边界见[实体版本合同](docs/specs/entity-versions.md)。机制仅覆盖已解析规则，地图区域身份及独立Unit Dataset仍待扩展。

## 工程方向

Next.js Web、TypeScript Worker、PostgreSQL 与独立来源适配已落地。保留本地共享工作台、按需检查与可复用测试环境；语言、调度或远程部署扩展按[技术选型](docs/architecture/technology-selection.md)及 ADR 处理。

命令与依赖以 [package.json](package.json) 和锁文件为准；实际启动见 [README](README.md)。环境能力由[登记册](docs/development-environments.md)维护，历史过程不进入本文件。
