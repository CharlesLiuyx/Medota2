# Hero Catalog 更新操作手册

stg 用于日常更新。完整发布另有审阅与提升步骤，prd 只开放 Web 读取。版本菜单与默认入口见[版本可见性](../specs/entity-versions.md#版本可见性)。

## 运行合同

先核对[命令入口](../../package.json)、目标库和候选 ID。一次操作涉及以下两组入口，选库规则不同。

| 操作                                                                     | 实际目标                                                                                                                    |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| 刷新、导入 Catalog、查看差异、复核技能作用、导入英雄技能／单位／物品图片 | [stg 入口](../../src/workers/stg-data.ts)按[工作台配置](../../src/development/stg.ts)选择数据库，优先使用活动快照绑定的实例 |
| `data:review:catalog`、`data:promote:catalog`、`data:rollback:catalog`   | 固定为 `development` / `sandbox` 和 `.medota2/environments/development`                                                     |

只有候选、目标数据库身份和状态目录一致时才能串联两组命令。若候选在 `local-review` 或独立恢复的其他实例中，先保留候选 ID、来源提交和审阅记录，待具备匹配的管理入口再执行写入。不得复制回执或修改活动清单来切换目标。

[刷新流程](../../src/workers/refresh-catalog.ts)发现上游提交后，按[导入合同](../specs/hero-catalog-v2.md#112-工作流)锁定来源、提交目录并补图。锁记录 selector 版本、匹配文件及 SHA-256、ClientVersion 和 SourceRevision。锁和缓存目录可按下方配置调整。

## 配置

在工作台的 `.env` 中配置外部来源。刷新自动读取受管数据库身份回执。可用参数如下。

```dotenv
DOTA_VPK_REMOTE_URL=https://github.com/spirit-bear-productions/dota_vpk_updates.git
DOTA_VPK_MIRROR_PATH=.medota2/cache/dota-vpk.git
DOTA_VPK_WORKTREE_ROOT=.medota2/cache/worktrees
DOTA_VPK_LOCK_ROOT=.medota2/locks
CATALOG_NOTIFICATION_WEBHOOK_URL=
```

可选的 HTTPS Webhook 接收 `no_change`、`succeeded` 或 `failed`。`succeeded` 表示刷新流程执行完成，可能仍缺物品图或等待审阅。通知失败也会使命令返回失败，重试前核对实际导入结果。

## 手动刷新

日常更新运行 `pnpm data:refresh:catalog`。只想查看上游提交时运行 `pnpm data:source:discover:vpk`。要复现指定提交，按[锁定上游数据](catalog-import.md#锁定上游数据)导入。用导入结果中的 `catalogVersionId` 查看该版本的差异。

```bash
pnpm data:diff:catalog --candidate <dataset-version-id>
```

当前默认 Catalog 的来源提交未变，且已有单位和完整物品图片指针时，刷新返回 `no_change`。只有部分物品图时，刷新会复用原 Catalog 重试补图。单位导入失败仍尝试物品，最后汇报失败。导入后用[物品覆盖报告](catalog-import.md#物品图标)核对实际缺项。补图时[指定原 Catalog ID](catalog-import.md#物品图标)，避免在另一轮刷新后改到新版本。

## 逐条复核技能作用

每次更新都执行[技能作用合同](../specs/ability-purpose.md)。目录写入完成后，导入结果中的 `abilityPurposes` 给出状态、问题、命令和本机草稿位置。刷新会先尝试单位、物品和地图准备，再一并报告未完成项。相同提交也要重查登记。复核只读访问 stg 指向的数据库，原始公告和工作草稿保存在本机。

### 生成前后版差异

核对两个 Catalog ID、来源提交、构建、资产批次、单位及物品来源。基线默认是已登记的直接前版，新目录默认接最后一版。指定 `--base` 可查其他端点，正式登记要与增量顺序一致。同补丁内热修也使用新的目录身份。

```bash
pnpm data:review:ability-purposes --candidate <catalog-id>
pnpm data:review:ability-purposes --base <previous-id> --candidate <catalog-id> --sources <sources.json> --draft --out <draft.json>
```

首条命令检查登记，未登记时列出需处理的问题。第二条强制重建清单。默认路径为 `.medota2/ability-purposes/<catalog-id>/<digest>.json`。写入不同内容需指定新的输出位置，已填写的草稿受到保护。

来源清单 `sources.json` 使用相对于清单的路径。以下文件名供替换，示例是构建 7028 的固定中文公告。原始响应可为 JSON 或 gzip，SHA-256 计算解压后的原始字节。

```json
{
  "sources": [
    {
      "kind": "patch",
      "file": "7.42a.schinese.json.gz",
      "url": "https://www.dota2.com/datafeed/patchnotes?version=7.42a&language=schinese",
      "sha256": "991b9e47d27571b93f11265a1abe8ded721be419df16fd8a3507eb3a367c2ec1"
    }
  ],
  "links": []
}
```

- 公告登记每条 `note`、嵌套正文、定位和摘要。标题只作上下文。按实际语言及版本固定 URL。公告更正保留旧摘要，追加修订来源。补充说明使用 `kind=supplement`，内容含 `patch_number` 和 `entries` 数组，每项含 `subject` 和 `note`。独立修复、脚本及建筑、地图规则也走此入口。
- 确认没有公告时传 `sources: []` 和非空的 `noAnnouncement`，写明核查位置、时间和原因。缺文件、响应失败或未知格式须先补齐。命令不会自行发现互联网上的新公告。
- [依赖遍历](../../src/server/ability-purpose/dependencies.ts)同时读取旧端和新端的英雄、单位、天赋、命石、授予、前置与附属关系。编号歧义、无法直接归属的公告和全局变化单列。用 `links` 追加关联，每项写 `from`、`to`、`reason`。例如从草稿中的 `notice:<sha256>#/general_notes/0/notes/0` 指向 `rule:buildings`，说明建筑倍率变化。可指向实际的 `ability:<内部名>`、英雄、单位、命石、`scepter`、`shard` 或 `rule:all|facets|units|strength|buildings|lane|vision|economy` 中的一类。多目标逐条列出，无法界定就扩大到 `rule:all`。修改关联后重新生成清单。

### 登记标注和审阅结果

1. 用[版本索引](../../src/data/ability-purposes/index.ts)中已有版本作格式示例。新增该构建的 `PurposeChanges`，在 `PURPOSE_RELEASES` 登记目录 UUID、构建、提交和补丁。整行替换改动的标注。处理新增、退出、重做、改槽、合并、拆分和同名复出，逐条复核持有方式、条件、主作用、效果、战术路径与数值依据。兼顾附属操作和独立载体。不要根据残留定义或同号技能自动迁移。
2. 对比前后两个端点的合法配置。机制增删会触发整体反查。命石新启时登记每个生效选项、译名、互斥条件和被替换效果，退出时清除旧授予并逐段核查新来源。对照目标版本完整目录重新核验可达性。检查 `coverage` 中的来源缺口、解析器变化、未解释字段和外部地图规则。发现影响时补充关联和补充说明。核对[技能表默认列](../specs/ability-purpose.md#技能表默认列)是否仍能展示关键参数。对新增、重做和替换技能逐项检查字段、双语标题、单位、说明引用及作用条件。按需更新列顺序与参数映射，调整展示修订，并对照新旧版本验证数值和来源链接。

   逐项核查[综合分与输出效率](../specs/ability-purpose.md#综合分与输出效率)使用的原始值、等级上限、作用条件、伤害段、首跳时点、间隔和实际生效时长。冷却与回充影响再次施放的间隔，不能摊入每秒伤害。重做或替换后重新确认同一目标能否承受各段，区分升级、其他技能、召唤物和普攻。新旧版本分别重算整版同单位样本，核对各类覆盖、同分、缺值、满级与指定等级。只有符合已核实规则的目录才在[版本登记](../../src/data/ability-purposes/index.ts)中声明 `calculations: "base-v1"`。机制不兼容时保留历史规则，为新版本单独登记适用的计算方法。修改取值、样本范围或公式时更新 `PURPOSE_REVISION.calculations`，补充[已知答案单测](../../tests/unit/ability-ratings.test.ts)和跨版本页面验证。

   每条伤害相关变动均对照[输出计算](../specs/ability-purpose.md#输出综合分与三项伤害数值)。核实 `AbilityUnitDamageType`、攻击附伤、触发技能、反射来源和各段能否在本版同时命中。核对[减免规则](../../src/server/services/ability-scenarios/mitigation.ts)与[持续时间](../../src/server/services/ability-damage.ts)，保留被替换技能的历史规则。护甲或魔抗机制调整时重新检查全部受影响分段和后续失血量。用[每秒伤害单测](../../tests/unit/ability-dps.test.ts)复验瞬发 300、减免后 DPS 和四个系数相同时同分、混合类型、缺段和缺少时长。两套口径分别核对每秒伤害、减免后 DPS、输出综合分的整版分母与历史值，原始总量只用于解释和独立排序。

   对照[输出综合分的四个系数](../specs/ability-purpose.md#输出综合分的四个系数)，逐项复核[施放条件与耗蓝](../../src/server/services/ability-scenarios/output.ts)和[伤害范围与命中方式](../../src/server/services/ability-scenarios/output-delivery.ts)。每个基础或独立解锁的输出事件都应有对应记录。检查基础充能与条件充能、触发次数、关联动作、持续扣蓝和生命代价。按实际计伤段核对半径、宽度、附加伤害占比、目标上限、分摊、前摇、飞行、延迟、蓄力及引导。涉及共同机制变动时反查全部依赖技能，重做或同名替换时保留旧版判定，禁止套用另一构建的数值。缺参或冲突时核对缺项原因，禁止按零消耗或必定命中补分。

   运行[输出系数单测](../../tests/unit/ability-output.test.ts)，并复算新旧目录满级和 1 至 4 级的基准场景与仅固定值。对照三项伤害数值、各系数输入、同分处理、同 DPS 技能分化、有效分母及主要名次变化。记录新增、退出、缺项和重算原因。调整[参照值或权重](../../src/domain/ability-purpose/output.ts)时，复核排名敏感性、提升计算修订、同步计算说明与已知答案。版本参数正常变动沿用已登记的比较尺度。

   按[七类作用的折算](../specs/ability-purpose.md#七类作用的折算)核对每条涉及技能、关联技能、触发单位、天赋、命石、升级或通用机制的变动。对照[规则表](../../src/server/services/ability-scenarios/impact/index.ts)，以技能 ID 和作用为单位登记。替换技能分别核对新旧 ID。同 ID 重做按本版可核实的标签、字段、等级或明确场景版本选取规则，保留历史端点。普攻被动与主动施放、主目标与扩散目标分开核实。逐项记录收益单位、重叠与时长上限、施放和触发代价、受益者、可用次数以及缺失或为零的原因。

   运行[七类规则单测](../../tests/unit/ability-impact.test.ts)。用全部已登记目录的基础效果和必要解锁生成预期清单，核对新增、未登记、遗留规则和跨版去重数。按满级及 1 至 4 级、基准场景和仅固定值复算。核对各作用明细合计、系数乘积、同分、样本数、主作用分、单列一致性和名次大幅变化的实例。核实等级门槛、仅靠可选升级才生效的分支以及关联参数缺失。仅当比较模型改变时更新[折算参照](../../src/domain/ability-purpose/impact.ts)，同时复查权重敏感性、计算修订、已知答案和双语说明。

   登记 `benchmark` 前单独复核[基准场景](../specs/ability-purpose.md#计算口径)。按变更条目反查[输出公式](../../src/server/services/ability-scenarios/damage.ts)、[其余七类](../../src/server/services/ability-scenarios/effects.ts)、[引用来源](../../src/server/services/ability-scenarios/source.ts)和[公共条件](../../src/domain/ability-purpose/benchmark.ts)。将跨技能与召唤单位依赖补入 `links`，确认目标技能等级、授予、属性系数、英雄成长、触发次数、逐跳方式、上限和叠加规则。天赋、命石或解锁机制增删时，重新区分基础效果、独立解锁及可选升级。对歧义、仅单一样本和无法复现的数值记录缺项原因。原始数值变动也会影响全体同分项的百分位。

   仅对复核通过的精确目录启用对应场景版本。保留旧版差异，未核定时只提供已经核定的口径。调整场景或适用范围时同步计算修订、双语说明和[场景单测](../../tests/unit/ability-scenarios.test.ts)。标注变化还须记录证据、重核索引摘要、标注修订和副本协议。使用 `pnpm test:journeys -- --project=desktop-chromium --grep 'abilities: (benchmark|every role|compare effective|one-hit DPS|calculation columns)'` 检查实际目录的各类覆盖、必需解锁、口径切换、重载和移动端。确认目标 Catalog 参加了测试，分别抽查满级与 1 至 4 级的已知答案，比较两套口径及前版数据。

3. 含新标注和全部来源重新生成草稿。核对每个任务的 `evidence` 和 `decisions`，逐项填写 `action` 和具体 `reason`。动作有沿用、重算、重标、新增、退出、无关、暂缓。无关也要有理由。未能核定的定义可明确标成待核并说明排除依据。仍有暂缓、空结论、无效编号映射、缺失或重复条目均需先处理。按实际情况填写 `reviewer` 和 ISO 格式的 `reviewedAt`。
4. 用下列第一条命令逐项对照原始公告、索引、身份和字段差异。通过后将复核结果作为 `PurposeReview` 追加到[审阅登记](../../src/data/ability-purposes/reviews/index.ts)，只保留定位与摘要，不放入本机文件路径。第二条命令检查已登记结果。重放前版并执行[相关测试](../specs/ability-purpose.md#复核与修订)。发布时只接受项目内登记，通过技术检查后另按下节核对授权。

```bash
pnpm data:review:ability-purposes --candidate <catalog-id> --sources <sources.json> --check <reviewed.json>
pnpm data:review:ability-purposes --candidate <catalog-id> --sources <sources.json> --require-reviewed
```

初始四个目录的 839 组审阅按[冻结范围](../../src/data/ability-purposes/reviews/baseline.ts)重放，首版无需前版及公告。追加新版本统一走[完整清单](../../src/server/ability-purpose/queue.ts)。在已登记的历史版上显式使用 `--draft` 会以新流程另建演练清单，不能用它覆盖原有登记。

## Green、Yellow 与 Red

按[三级门禁](../specs/hero-catalog-v2.md#114-三级发布门禁)处理。Red 先修复来源或转换器。Green 跳过 Catalog 人工 Review。所有可用候选都要完成技能作用复核。对于待审 Yellow，核对来源提交、selector 变化、删除、ID 与关系变化、本地化和资产。取得明确决定并核对上表目标后，选用一条命令记录批准或拒绝及原因。

```bash
pnpm data:review:catalog --candidate <dataset-version-id> --decision approved --reason "<reason>"
# 或
pnpm data:review:catalog --candidate <dataset-version-id> --decision rejected --reason "<reason>"
```

批准只记录决定。对无需审阅或已批准的候选，按[导入手册](catalog-import.md#完整版本收录)准备同版资源。取得提升授权后，使用下列命令执行[完整发布检查](../specs/entity-versions.md#存储导入与同步)并在通过时切换发布指针。

```bash
pnpm data:promote:catalog --candidate <dataset-version-id>
```

若命令因跨 Catalog 的 exact/native 覆盖率下降而停止，先核对 VPK 提取来源和候选资产；只有确认接受 fallback 降级时，才在实际 promotion 命令追加 `--allow-fallback-downgrade`。此前为候选导入资产时使用过该开关，不会自动授权后续 Catalog head 切换。

若 selector 或 mapper 有误，修复后用新的导入器版本重建候选，保留原始记录。

## 回滚

按[目标库约束](#运行合同)核对授权与历史版本。回滚移动发布指针，保留新版本、差异和审计记录。

```bash
pnpm data:rollback:catalog --to <compatible-dataset-version-id> --reason "<reason>"
```

数据库函数要求调用事务依次持有 Catalog lock 和 Asset lock，验证目标版本存在、schema 兼容且已有完整匹配的 asset head，并在同一事务内记录操作者、from/to version、原因和时间。默认还会比较 current/target 的 exact/native Valve coverage 比例并拒绝下降；确认有意接受时才使用：

```bash
pnpm data:rollback:catalog --to <compatible-dataset-version-id> --reason "<reason>" --allow-fallback-downgrade
```

对尚无图片资产的旧版本，先运行 `pnpm data:import:assets --catalog-version <compatible-dataset-version-id>` 回填并提升资产；否则 rollback 会保持当前 head 并明确失败。旧二参数 rollback SQL interface 不再授予 Worker，手写 SQL 不能绕过该门禁。

## 计划任务

调度频率和时效目标见[Catalog 合同](../specs/hero-catalog-v2.md#116-调度与时效目标)。macOS 示例位于 `ops/launchd/ai.one2x.medota2.catalog-refresh.plist.example`：

1. 将 `__MEDOTA2_ROOT__` 替换为当前仓库绝对路径。
2. 确保调度环境能找到 `pnpm`，必要时把 `/usr/bin/env` 与 `pnpm` 替换为实际可执行文件绝对路径。
3. 创建 `.medota2/logs/`。
4. 把生成的 plist 安装到当前用户的 `~/Library/LaunchAgents/` 并用 `launchctl bootstrap` 启用。

计划任务示例仅调用 `pnpm data:refresh:catalog` 更新 stg。安装计划任务需要单独授权。

## 指标与 SLO

结合 `import_runs`、刷新日志和通知核对导入耗时、输入字节、实体及关系数量、数据库写入耗时和幂等命中。

每次运行至少检查：

- 远端发现、锁定、解析、数据库写入和 gate 各阶段耗时；
- accepted/excluded/warning/blocker 数量及与当前 head 的差异；
- source commit、ClientVersion、SourceRevision、manifest checksum；
- asset exact/alias/generated coverage、缺失实体、LoD 完整率和当前 asset head；
- stg 默认版本是否符合预期，发布指针是否仅在提升或回滚后改变。
- webhook 和调度进程退出码。

## 失败恢复

1. 查看 `import_runs` 的 `stage`、`issues`、`error_summary` 和日志，定位失败阶段。发现或锁定失败可能发生在创建导入记录之前。
2. 网络恢复后复用同一来源锁。摘要不符时先核对提交和本机缓存，在新的受管目录重建并重新验证。外部来源和已被其他任务引用的工作树保持只读。
3. 事务提交后若补图失败，按[导入手册](catalog-import.md)为同一 Catalog 重试。若通知失败，先复核已有批次与状态，避免重复写入。
4. 若缺少地图或完整物品资料，按[完整发布检查](../specs/entity-versions.md#存储导入与同步)核对缺项。若发布指针已错误切换，先确认目标与授权，再按[回滚](#回滚)处理。

## 同步准备地图

刷新也会从固定 steam.inf 与 change_log 确定补丁，按[地图图层锁](../../src/data/map/public-layers.v1.json)选择已核对的修订。新补丁先固定公开仓库 HEAD，再逐个尝试该补丁的修订。输出在 `.medota2/map-candidates/<Catalog提交>/<地图提交>/<修订>`。渲染、点位、索引及许可为基础输入，另尝试导航、高度、区域、变化表和营地规则，记录可选文件的 404。候选逐项验哈希，失败可重试。客户端来源未变也检查地图。将新版本设为共享补充前，核对地图 SHA-1、修订、渲染和授权，登记图层锁。缺少同补丁来源时保留缺项。
