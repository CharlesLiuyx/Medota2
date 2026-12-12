# 开发数据同步运行手册

[同步协议](specs/development-data-sync.md)规定一致性、快照与恢复边界。[执行规则](../AGENTS.md#并行开发与交接)约束协作与授权。用[交接 Skill](../.agents/skills/medota2-handoff/SKILL.md)选择路径。

## 并行开发与接手

先明确要跟进哪个分支，还是复现某次交接。每台机器独立保留分支、依赖和业务库。开发任务可以停留在不同基线，合并或复验时再对齐指定提交。

跟进当前分支的上游时，按本节执行。保留当前代码或复现历史提交时，使用[分步接入](#新环境接入)。已有工作区可跳过初始化。只做文档或静态检查时，直接按[任务范围](operations/development.md#检查测试与产物)验证。

**先确认本机脚本版本。** 首次使用计划或提交校验时，查看 [sync 入口](../scripts/development/sync.mjs)是否解析 `plan` 和 `expect`。旧脚本会忽略参数直接执行同步。在旧工作区只用 `git status --short --branch`、`git rev-parse HEAD` 与 `git rev-parse "@{upstream}"` 核对本地代码，用下方分步流程接入指定提交。

```sh
pnpm sync --plan
pnpm sync --plan --expect <40位代码提交SHA>
```

这两个计划只读本机 Git。若依赖尚未安装，确认入口支持计划参数后，可直接使用 `node scripts/development/sync.mjs --plan`。比较 `head`、`upstream`、`target`、`ahead`、`behind`、`dirty` 和 `blockers`。`currentLock`、`targetLock` 来自两个提交中的 lock。即使 `dirty` 为假，索引标记也可能隐藏本机 lock 改动。存在 `blockers` 时先核实原因。`remoteFresh: false` 表示上游缓存可能已经过期。输出计划成功时即使有阻塞也返回 0。业务库、目标文件和来源另用数据命令核验。

执行时二选一。跟进所配置的上游运行 `pnpm sync`。交接约定了代码 SHA 时运行 `pnpm sync --expect <40位代码提交SHA>`，刷新后上游顶端必须等于该 SHA。若要复现更早的提交，使用独立 checkout 和分步流程。未指定 SHA 时跟随分支配置，先确认上游确为所需分支。

1. 协调本工作区的写操作，保留未完成的本地工作。已有数据库回执时，确保原库可读。停机库可在原匹配代码下启动 `pnpm dev` 后再检查。有未发布业务数据，特别是即将跨 schema 时，先用原代码 `pnpm data:export` 并记录快照 ID。
2. 同步要求工作区干净、有分支和跟踪配置，且没有正在进行的合并、变基等 Git 操作。刷新后遇到本地领先、分叉、指定 SHA 不符或缺失目标快照身份时停止。核对上游引用后仅快进至确认的提交，安装冻结依赖。安装和应用前都复核分支、提交、工作树及实际 lock。安装失败时 HEAD 可能已前移。
3. 数据阶段获取并校验该提交的 lock，保存可导出的本地业务改动，按[恢复规则](specs/development-data-sync.md#应用流程)应用。备份保存在本机。代码变化时请求重启，数据切换时恢复服务。出现异常先查本机 HEAD、活动清单和切换记录，再从失败阶段恢复。
4. 两端都改过业务数据时，按[基线竞争](specs/development-data-sync.md#并行开发与基线竞争)处理。代码合并后重新核对数据锁、迁移和来源。避免直接拼接两个 lock 或数据目录。

## 新环境接入

先检查 [package.json](../package.json) 中的 engines 和 packageManager、Git、Git LFS、Docker Compose 及私有数据读取权限。Windows 使用原生 PowerShell，Docker 后端按[平台能力](development-environments.md)选择。云端需有同机受管数据库和合适的存储。完整游戏只在原生取证等任务需要。

先选定代码提交。在干净 checkout 中核对 HEAD，再执行以下步骤。将工作区名称替换为本机标签，`--profile` 可按实际情况选 `local`、`cloud-vm` 或 `ephemeral`。

```sh
git rev-parse HEAD
git lfs version
docker compose version
pnpm install --frozen-lockfile
pnpm data:workspace --name <本机标签> --profile local
pnpm data:fetch --repository https://github.com/CharlesLiuyx/Medota2-dev-data.git
pnpm data:apply --plan
```

`--repository` 也可通过本机 `.env` 中的 `MEDOTA2_DATA_REPOSITORY` 配置。凭据交给 Git 凭据管理器或 SSH agent。核对计划中的快照、当前库、表行数、地图及 `unsaved`。确认 HEAD 和 lock 仍与计划一致，已获准切换后执行 `pnpm data:apply`，然后在前台运行 `pnpm dev`。分步操作保留已选定的代码提交。

**同机多工作区。** 每份 checkout 初始化自己的 UUID 和依赖。首次登记可指定空闲的 `--port 4300` 等独立端口，自动选端口只反映当时占用。Web 端口与数据库隔离是两件事。默认持久库使用固定 Compose 项目和端口。第二份 checkout 要并行运行真实数据，先应用受管快照以建立独立候选库和租约，再启动工作台。没有隔离库时可共享原工作台或先做静态任务，避免两个目录争用默认栈。保留每个工作区自己的凭据、回执、卷和来源目录。

## 交接记录与验收

发送方在任务页或本次交付中提供以下信息。复用已有记录，只更新发生变化的项。

- 任务目标、负责的文件或接口、已完成与下一步。写明代码仓库、分支、完整提交 SHA 和尚未交付的改动。
- 涉及数据时写明该提交的 [lock](../dev-data.lock.json) 身份、实际数据库和地图摘要、所需 Catalog／来源版本。说明本地新增数据是否已进入可获取的业务快照。
- 记录环境标签、核验时间、复现命令、通过范围、首次失败和未核验项。使用可访问的证据链接与哈希。凭据、绝对路径及完整本机回执留在原工作区。

接收方保持开发终端运行，在另一终端执行 `pnpm data:status`。该命令读取本机数据并写入核验报告，首次运行可能初始化工作区。按[一致性合同](specs/development-data-sync.md#一致性的定义与版本清单)比较双方报告。确认双方 `state` 均为 `in-sync`、`codeCommit` 为约定 SHA、`target` 匹配代码锁、`current.databaseDigest` 与 `current.mapDigest` 一致、`problems` 为空。另核对上次应用的 `activeSnapshot`，若与当前目标不同，查明本地改动或发布过程。两端应有独立的 workspace、实例及数据库身份。最后用 `pnpm dev` 报告的 origin 浏览任务相关页面，重跑所需验证。

`in-sync` 只表示此次本机内容核验通过。它不会查询另一台机器或刷新远端。状态不一致时命令返回 2，查看 `state` 和 `problems`，区分未准备、缺少 lock 或文件、内容变化、来源缺失、代码修改。数据库不可达或命令失败时先恢复可读条件。浏览页 `/dev/database` 显示上一次核验时间。

下载器在受管 checkout 内配置 LFS 过滤器且跳过钩子安装，使用 `.git/disabled-hooks` 替代 Windows 上会被当作相对目录的 `/dev/null`，读取固定快照时禁用换行转换；不改全局 Git 配置。Windows已通过数据库恢复、重复应用／再导出、ACL与工作台切换；仍不能只凭下载结果宣称 `in-sync`。本机具体工具与限制见[环境登记](development-environments.md)。

## Windows 原生使用

项目通过Node直接执行pnpm入口、私有文件ACL检查、instance归属与进程树管理支持原生PowerShell；脚本环境变量由 `pnpm-workspace.yaml` 的 `shellEmulator` 处理。保持本机身份／权限核验，不复制其他机器的receipt。Docker容器后端按环境能力选择；WSL2不是项目终端的强制前提。

浏览器测试需要 `pnpm exec playwright install chromium`。已知平台异常、Node兼容条件和完成范围见[环境登记](development-environments.md)，专项复验见[Windows任务](work/windows-native-validation.md)。运行可用不能代替组合发布验收。

## 命令

候选数据库健康检查使用容器内TCP，避免把官方镜像初始化期间的临时Unix服务误判为可连接的最终数据库。初始化、角色隔离和完整回验完成后才切换工作台。

| 命令                                                    | 实际作用                                                                    |
| ------------------------------------------------------- | --------------------------------------------------------------------------- |
| `pnpm data:workspace --name <名称> --profile local`     | 首次建立工作区身份，重复相同参数不改变身份                                  |
| `pnpm data:fetch`                                       | 获取 lock 指定的 Git commit／LFS 对象并校验，不切换数据库                   |
| `pnpm data:apply --plan`                                | 只读检查已缓存目标；缓存缺失先运行 fetch                                    |
| `pnpm data:apply`                                       | 核验后按组件变化复用数据库或恢复独立候选，切换活动选择                      |
| `pnpm data:apply --prepare-only`                        | 仅创建并核验候选，当前工作台保持原选择                                      |
| `pnpm dev:sync`                                         | 保留当前 HEAD，备份业务改动、安装冻结依赖并应用 lock                        |
| `pnpm data:status`                                      | 重新读取完整业务数据和文件依赖，保存带时间的核验结果                        |
| `pnpm data:export`                                      | 将当前业务状态保存为本机不可变快照，输出内容ID与体积                        |
| `pnpm data:bundle --snapshot <ID>`                      | 准备精确发布目录，包含 manifest、表分块、对象与 LFS 规则                    |
| `pnpm data:lock --commit <完整Git提交> --snapshot <ID>` | 验证已发布数据及 LFS 全部可获取后写代码 lock                                |
| `pnpm data:publish`                                     | 导出当前完整数据，向私有数据仓库发布不可变分支，独立回取校验后更新本地 lock |
| `pnpm push`                                             | 固定候选、验证代码和数据、普通推送main并确认对应CI                          |
| `pnpm sync --plan`                                      | 仅查看本地代码、上游缓存与阻塞条件                                          |
| `pnpm sync [--expect <SHA>]`                            | 刷新上游、快进、安装依赖并应用数据，详见[接手流程](#并行开发与接手)         |

同步／应用的启动核验只在命令期间持有工作台；已有`pnpm dev`终端跨切换继续等待并接入新实例，没有开发终端时，命令结束自动清理容器、保留业务卷。需要持续预览时运行`pnpm dev`并保持终端打开。

离线使用 `data:apply --offline`，前提是数据 commit、全部对象与固定来源已经在缓存中。重复应用同一快照会重新核验并返回 `already-applied`。本地验收可用 `--root <导出目录> --snapshot <ID>`；它不创建远端 lock，也不代表另一机器已能获取。

`data:apply` 遇到未导出的业务改动会停止；先 `data:export` 保存，再选择目标。代码不会将不同快照的数据库记录自动合并。切换期间原有写连接被阻止继续写入或提交，必须重新打开当前选择的数据库；失败时保留旧库与候选，并依据 `.medota2/data-sync/switch.json` 恢复。下次 apply／sync 自动处理未完成切换。不要手工复制身份 receipt 或覆盖 active 文件。

旧栈与失败候选默认保留，磁盘清理由另外的明确操作完成。当前不支持跨 schema 自动转换；schema／迁移摘要不符会停止。升级需另行设计迁移与旧基线恢复流程。

0010活动快照切换至0011代码／快照已有只读兼容检查：先运行`pnpm data:apply --plan`确认无未保存业务改动，再运行`pnpm data:apply`恢复独立候选并启动工作台。旧schema、迁移账本与内容均需核验；旧库保持原样。其他旧schema及0010未导出的业务改动仍需使用匹配旧代码处理，不手工迁移旧活动库或修改active清单。

## 数据查看页与云端访问

`/dev/database` 提供37张业务表的行数／体积、列与主键、每页50条记录、按单列包含文本筛选、长文本／JSON展开和图片预览。API单页最多200条，长字段截到12,000字符。该页没有 SQL 执行器或写入操作。

仅开发工作台开启页面与 API；正式构建返回404。Host 与浏览器 Origin 必须精确匹配本机工作台。云端通过已有认证的 SSH 隧道访问；若本地转发端口不同，可在云端 `.env` 设置 `MEDOTA2_WORKBENCH_BROWSER_ORIGIN=http://localhost:4300` 后重启。不得直接开放公网或将数据库端口公开。

## 发布预览、验证与恢复

`pnpm push` 会捕获整个候选，包括新增、修改和删除的文件以及当前业务数据。先查 `git status --short --branch` 和下方计划，逐项核对授权。多个任务混在一起时只在已整合且范围明确的工作区发布。目标由 Git 的远端分支配置决定，核对 `remoteRef` 为 `refs/heads/main`。

```sh
pnpm push --plan       # 本地预览范围与检查计划；远端基线尚未刷新，不提交、不上传
pnpm push --status     # 最近10次发布的阶段、耗时、失败项与CI链接
pnpm push -m "说明"    # 获得发布授权后执行完整流程
pnpm push --resume     # 只回读已保存提交并续接CI确认，不提交、不重跑检查、不上传
```

发布使用已认证的 GitHub CLI `gh`。目标为 main，读取与推送远端须指向同一仓库。预览使用本地 upstream，正式发布先 fetch 并检查祖先关系。代码与快照均未变化时只核验已有提交、数据和 CI。只有业务数据变化时仍生成锁提交。代码有变化且快照相同时，在 `codex/publish/<完整基线SHA>/<收据ID>` 验证候选，成功后快进 main 并保留候选分支供查证。远端推进时重新整合和规划。

入口先按远端完整基线执行静态预检，通过后才保存候选提交、导出数据或创建候选CI。候选通过临时Git index计算完整tree，包含新增、修改、删除文件，捕获时不修改原暂存区。提交前核对分支、HEAD、暂存区和候选内容，保留既有Git hooks，并核对实际提交tree；生成的数据lock必须等于刚刚独立回取核验的结果。检查后、数据发布后和代码推送前再次核对候选及本地环境配置。准备时先导出完整快照并核对固定来源依赖，快照不变时复用本轮导出，但仍独立回取远端内容并重新核对实时数据库及地图摘要；快照变化时重新导出并要求内容ID等于已验证候选。后续编辑或业务变化不会悄悄并入发布。

如何判断候选、并行检查、CI 读取失败与证据复用见[发布合同](specs/development-data-sync.md#发布候选与执行证据)。任务范围、分片、失败和重试按[工作台检查合同](specs/development-workbench.md#按需验证与-ci)执行。冷构建与定向诊断见[开发手册](operations/development.md#检查测试与产物)。

依赖检查默认`verifyDepsBeforeRun: error`，脚本运行不隐式安装。发现依赖过期后，协调共享工作台，再显式`pnpm install --frozen-lockfile`。发布还检查`node_modules`、包链接与虚拟依赖目录（virtualStoreDir）归属。多个工作区可共用包缓存，每个工作区独立安装依赖；禁止把可写node_modules链接到另一个工作区。并行编辑时先用独立工作区准备候选、独立初始化环境和测试身份，按同步手册消费所需数据；不复制其他工作区的receipt。当前入口检测并阻止候选漂移，不自动搬迁工作区或复制未发布数据库。

阶段证据在本机`.medota2/publications/<id>/`，包含plan.json、run.json及检查日志。`--status`区分从入口开始的总历时elapsedMs和阶段累计executionMs；并行阶段会重叠，累计值不可当作端到端耗时。暂停后续接的等待包含在总历时中。数据层另记录导出、LFS上传、Git引用推送、回取及哈希核验日志。收据为本机证据，不随代码交接。

失败处理：按日志中的`pnpm check --retry-failed <检查收据run.json>`先定向复现和修复；本机旅程会同时复验fixture与真实数据。CI失败时从对应作业下载check收据，使用同一入口；用例已改名或范围变化时按当前文件重新规划。定向通过后再运行push，完整发布门禁保持不变。静态缓存仍可复用；数据已上传而代码未推送时，重跑会核对并复用同一快照。推送返回异常先回读远端，确认已接受后继续；最终提交在推送前写入收据，进程中断后可用resume查证。远端必须仍指向该提交，CI只接受该SHA的verify/push运行且结论为success；取消、跳过、失败或缺失都不算通过。CI失败后修代码需要重新push；只重新运行CI或等待中断时使用resume。

候选分支包含原main完整SHA，避免新分支缺少before而只检查最后一个提交。合入前再次核对main未推进及最终SHA未变；main工作流核对同仓库、同工作流、同SHA、同基线、push事件且success的候选结果，缺失则重新执行。main的最终工作流也必须通过。一侧失败时取消另一侧并等待清理；CI取消只作用于本轮精确候选，日志若显示取消未确认，先回读该运行。失败候选保留；修复后生成新候选，不能用`--resume`绕过未完成的本机门禁。常规增量目标为300秒以内；依赖冷启动、完整工具链变更、新数据快照及外部排队单独记录。

## 发布步骤与保留规则

失败时可能已经保存本地候选提交或上传私有快照。按[失败恢复](#发布预览验证与恢复)核对收据。接收方按[接手流程](#并行开发与接手)选择目标。

所有环境共享数据库记录、图片、地图集合及其默认版本、底图、导航、高度、来源和许可。快照只使用相对路径；工作区UUID、凭据、端口、进程启动和系统路径属于各机器的兼容层。应用快照会记录原本机地图选择，以共享集合替代该旧选择；以后显式配置一个新的不可变集合才表示新的本地数据编辑，页面与导出使用相同选择。无需手工清理旧.env地图路径。

数据使用私有仓库中的不可变快照分支。上传Git/LFS后从单独的远端验证缓存回取内容并核对，本地数据仍一致才更新代码lock；失败保留旧状态和候选。首次验证缓存为空时取回全部对象；后续复用此前远端获取且本次哈希复核通过的对象，只取新增／缺损内容。该缓存的LFS存储与出版缓存分离，不把本机上传材料当作远端回取证据。相同内容复用已有快照。当前自动发布支持私有GitHub仓库，使用Git凭据或GH_TOKEN／GITHUB_TOKEN验证私有性，不打印凭据。没有安装或修改Git hooks；普通git push只推代码，项目统一使用pnpm push交接两部分。原始安装、提取缓存、凭据和数据库卷不上传，发布的是带provenance的已导入业务包。

`pnpm data:publish --full-verification` 从全新独立LFS缓存回取全部内容，用于远端保留策略变化、权限变化或专项审计。普通增量验证不保证每次立刻发现远端删除了仍在本机验证缓存中的旧对象；改变远端保留策略时应执行全量审计。删除本机验证缓存后，下一次发布自动恢复全量回取。

文件获取先按manifest核对工作文件和共享LFS缓存，缓存命中不发起LFS下载；缺失内容经一份临时Git配置合并为一次fetch，最多16路并发，避免Windows命令行长度限制。损坏的不可变对象先移入`.medota2/data-sync/corrupt-cache/`保存，再补取；未跟踪文件、暂存改动或其他受管文件改动仍需保留后处理。各阶段日志使用`[sync]`并显示耗时、缓存命中数、请求数和请求字节；请求数不是网络实际传输计数。

出版过程复用`.medota2/data-sync/export/`、`publication-worktree/`与受管repository的LFS对象，避免每次生成全量bundle和下载旧版全部图片。远端验证缓存位于`verified-remote/`，独立全量审计仍位于`remote-verification/`。这些目录都不包含可跨机器复用的数据库身份或凭据；清理时核对data-sync锁和活动引用。

以下分步命令继续用于需要单独审阅数据的情况：

1. 在具备来源能力的环境完成导入、验证并 `data:export`。`data:bundle --snapshot <ID>` 得到 `.medota2/data-sync/bundles/<ID>`；核对报告和资源范围。
2. 获得针对具体仓库、快照与资源范围的发布批准。私有存储不代替第三方资源许可；凭据、控制表、staging、运行中导入、机器 receipt 和数据库卷都不进入 bundle。
3. 在获准的**私有**数据仓库中加入 bundle 文件，保留已有 snapshots、tables 与 objects；使用 `git lfs install --local` 和 bundle 的 `.gitattributes`，普通提交并非强制推送。首个数据仓库的创建同样属于批准范围。
4. 用新的、完整数据 commit 运行 `data:lock`，确认全部远端对象可取，再检查并提交／推送公开代码仓库中的实现、文档和 lock。公开仓库不加入数据文件。
5. 发布前重新 fetch 目标代码分支，确认它仍等于批准基线。远端已推进则重新核对数据祖先和 schema，不通过强制推送覆盖并发工作。

所有受支持代码版本引用的数据 commit 与 LFS 对象都需要保留。不要自动 force push、清空历史或删除旧对象。`data:export`／`data:bundle`仍只准备本机产物；只有显式 `data:publish`／`push` 执行上述发布动作，没有后台上传、自动合并或远端垃圾清理服务。

## 独立资产包交接

尚未入库的取证资产包可以在用户明确授权其资源范围后，作为既有私有数据仓库的独立Release附件交接；不写入公开代码仓库，也不冒充数据库快照或改变业务lock。`pnpm sync`只消费已入库的业务快照，不自动下载独立附件。接收方需要该私有仓库的读取权限和已认证的GitHub CLI。

当前[地图资产v3附件](https://github.com/CharlesLiuyx/Medota2-dev-data/releases/tag/map-assets-20261009-v3)包含原生6944资产、修正裁切和仅两张devilesk守卫补充；来源、许可及边界见[来源记录](repositories/local-dota-map.md#devilesk守卫补充2026-10-09)。完整ZIP大小10,751,203字节，SHA-256为`99cf5807c487283be97f9beeef654b7ac0093f190aaf4ea0f380dddbabfa1dca`。2026-10-09已独立回下载并逐一核对707个manifest文件。

在目标工作区下载：

```sh
gh release download map-assets-20261009-v3 -R CharlesLiuyx/Medota2-dev-data -p 'map-assets-20261009-v3.zip*' -D output
```

Windows用`Get-FileHash output/map-assets-20261009-v3.zip -Algorithm SHA256`核对；macOS用`shasum -a 256 output/map-assets-20261009-v3.zip`，Linux用`sha256sum output/map-assets-20261009-v3.zip`。摘要必须与上方及随附清单一致，再解压到新的目录。此下载不修改数据库、地图版本或页面；后续用途导入独立实施。新版本使用新tag和文件名，保留已交接版本，不覆盖现有附件。

## 本地副本清理与恢复

```bash
pnpm storage:clean --scope data-sync                   # 只预览重复载荷、闲置缓存与保留理由
pnpm storage:clean --scope data-sync --apply           # 持同步锁执行默认7天规则
pnpm storage:clean --scope data-sync --compact         # 预览立即压缩；其余保护保持
pnpm storage:clean --scope data-sync --compact --apply
pnpm storage:clean --restore-sync export               # 从本地归档离线恢复导出
```

恢复旧bundle时将export换为`bundles/<snapshot-id>`，旧发布导出使用`publication-exports/<id>`。正常CLI的bundle及显式root的fetch/apply/sync会先恢复受管输入；只读plan不恢复。显式导出、打包或恢复都会刷新使用收据并重新获得7天宽限期。被压缩的目录保留原manifest、Git历史和compacted.json；需要复制到其他机器的完整bundle必须先恢复并验证，不能只复制压缩后的目录。

默认7天及每份发布/验证缓存384 MiB阈值可通过`.medota2/storage-policy.json`的syncIdleDays和syncCacheMaxBytes调整。压缩只处理与repository逐字节身份一致的objects/tables，独有文件留原位；同一原始哈希只保存一份gzip，压缩完成会解压核对。payload-archive是持久历史数据，必须与compacted.json一起保留；原同步仓库切换版本后仍能离线恢复。损坏归档不覆盖、不删除原件。

闲置publication-worktree、verified-remote及remote-verification只有成功发布收据、精确HEAD、干净Git状态、无其他本地提交及活动引用时才回收，收据保存在storage-receipts。下次发布需重新构建缓存，远端验证从独立存储重新下载；不会发布、推送、删除远端数据或修改数据库。sources、maps、候选、应用记录和业务备份保持。受保护或无法识别的内容可以超过告警阈值，需按保留理由审阅。

## 对等增量补充

两端使用含下列命令的同版代码、Node、pnpm 和 Git LFS，先确认 `pnpm data:status` 为 in-sync 且目标一致。未提交的交接补丁会显示 code-modified 并返回 2，单独核对补丁、代码差异、目标清单和当前数据库与地图摘要，problems 必须为空。各自使用本机环境和凭据。任意一端都能发起。

1. 运行 `pnpm data:capabilities`、`pnpm data:coverage`、`pnpm data:missing` 与 `pnpm data:tasks`，区分全部缺项和当前节点可做的任务。配置游戏路径见[交接记录](work/7.42a-update.md#地图与增量交接)。
2. `pnpm data:collect --activate` 按固定来源采集并在本机预览。可用 `--client 7028` 限定版本，`--offline --cache <目录>` 读取保持来源相对路径的缓存。已生成的原生包用 `--client 7028 --native-map <目录>`。只采集可省去 `--activate`，再用 `pnpm data:preview` 启用。检查 failures 和 missing，按实际游戏安装与权限处理。核对地图页面和物品图标。
3. `pnpm data:publish --incremental --plan` 和 `pnpm sync --incremental --plan` 预览本地相对上次同步的变化。remoteFresh 为 false 表示没有查询远端。确认许可、目标私有仓库、模块和摘要，取得本次推送授权后才执行 `pnpm data:publish --incremental --expect <计划的to摘要>`。另一端用 `pnpm sync --incremental --activate` 获取并启用。双方核对 `pnpm data:coverage` 的 content、activeContent、activeIndex、activeView 和 activeCoverage，检查发布后的 head，根据需要再接收一次。接收方还有本地改动时保留 pending，须另行检查与授权发布。
4. 操作失败先核对快照与来源，检查本地修改及冲突，保留候选。无需重装或重启工作台，刷新页面即可。正式导入、发布与数据库变更沿用原流程。业务资源只进入已核准的私有仓库。游戏归档、凭据、数据库卷与工作区回执留在原机。
