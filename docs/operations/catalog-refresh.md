# Hero Catalog 更新操作手册

stg 用于日常更新。完整发布另有审阅与提升步骤，prd 只开放 Web 读取。版本菜单与默认入口见[版本可见性](../specs/entity-versions.md#版本可见性)。

## 运行合同

先核对[命令入口](../../package.json)、目标库和候选 ID。一次操作涉及以下两组入口，选库规则不同。

| 操作                                                                   | 实际目标                                                                                                                    |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 刷新、导入 Catalog、查看差异、导入英雄技能／单位／物品图片             | [stg 入口](../../src/workers/stg-data.ts)按[工作台配置](../../src/development/stg.ts)选择数据库，优先使用活动快照绑定的实例 |
| `data:review:catalog`、`data:promote:catalog`、`data:rollback:catalog` | 固定为 `development` / `sandbox` 和 `.medota2/environments/development`                                                     |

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

## Green、Yellow 与 Red

按[三级门禁](../specs/hero-catalog-v2.md#114-三级发布门禁)处理。Red 先修复来源或转换器。Green 跳过人工 Review。对于待审 Yellow，核对来源提交、selector 变化、删除、ID 与关系变化、本地化和资产。取得明确决定并核对上表目标后，选用一条命令记录批准或拒绝及原因。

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
