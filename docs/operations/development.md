# 开发与验证运行手册

本页维护实际操作。行为合同见[共享工作台](../specs/development-workbench.md)，平台能力见[环境登记](../development-environments.md)。命令实现由[package.json](../../package.json)及对应脚本定义。

## 启动与配置

Node 采用 [.nvmrc](../../.nvmrc) 指定版本。用 nvm 时在仓库根执行 `nvm install` 和 `nvm use`。Windows 原生环境用对应的 Node 发行版。按 [package.json](../../package.json) 的 packageManager 安装该 Node 环境的 pnpm，可运行 `npm install -g "$(node -p 'require("./package.json").packageManager')"`。另需 Git、Docker，浏览测试需要项目锁定的 Playwright Chromium。同机已有另一份 checkout 或要恢复业务快照时，先按[接手流程](../development-data-sync-runbook.md#并行开发与接手)选工作区。

首次启动共享开发工作台：

```bash
pnpm install --frozen-lockfile
cp .env.example .env  # 已有 .env 时保留原文件
pnpm dev
```

打开命令报告的工作台地址。已有同步数据时，工作台、导入和刷新自动使用同一份数据库与来源目录。新工作区没有游戏数据时加载样例。

保存页面代码后自动热更新。页面右下角“共享开发”显示真实解析器的小样例、运行状态、耗时与错误；连续保存合并重算，旧结果不会覆盖新结果。页面数据与下方计算样例相互独立，计算使用的小 fixture 不替换页面的真实数据。冷启动与首次页面编译会慢一些。开发入口统一使用项目锁定的Turbopack，Tailwind扫描范围为`src/`；文档与测试保存不应引起全站CSS热更新。隐藏标签页暂停开发面板轮询，切回后立即同步。

开发浏览器应使用不注入页面内容的配置。若hydration报错显示`data-immersive-translate-page-theme`等服务端不存在的属性，在沉浸式翻译「基本设置 → 更多进阶设置 → 不使用插件的网址」中添加`http://127.0.0.1:3000/*`并保存，然后完整刷新（其他开发地址按实际origin配置）；也可使用无扩展的独立开发配置。不要用全局`suppressHydrationWarning`掩盖。依赖必须由本目录的`pnpm install --frozen-lockfile`建立，不复制其他工作树的`node_modules`或其链接；否则Turbopack可能无法在项目根内解析Next，临时工作树移除也会破坏开发环境。

`MEDOTA2_WORKBENCH_DATA=auto` 优先选择已有游戏数据。未应用同步快照时，也可配置 `game` 或 `sample`。修改后运行 `pnpm dev:restart`。

```bash
pnpm dev:restart             # 配置、迁移或脚手架变化后重新准备并恢复工作台
pnpm dev:stop                # 停止Web／样例，移除数据库容器及网络，保留业务卷
pnpm db:development:stop     # 单独移除开发数据库容器及网络，保留业务卷
pnpm dev:sample              # 在终端执行同一个小样例
```

日常使用结束关闭运行`pnpm dev`的终端或按Ctrl+C即可；多个开发终端共用服务，最后一个退出后自动停机清理。浏览器页面不持有服务。`pnpm dev:stop`仍可显式停止全部终端共用的工作台。重启时原有终端等待新实例，重启命令也保持前台运行。下次`pnpm dev`复用同一业务卷并重新创建所需容器。测试库仅在一批检查内共用，结束后自动回收；前台进程或其父进程意外退出由独立supervisor检测并清理；supervisor被强杀或主机断电的残留由下次启动、测试或`pnpm test:clean`按精确租约清理。启动与退出的Docker清理只处理当前工作区的受管资源，运行中的任务／持锁资源延后，业务卷和其他项目保留。自动附件保留沿用下方策略。

开发日志位于 `.medota2/development/server.log`。同一工作区的操作协调见 [AGENTS](../../AGENTS.md#并行开发与交接)。页面数据及同步快照的优先级见[工作台选库](../specs/development-workbench.md#页面数据与计算样例)。

共享Next服务默认使用4096 MiB JavaScript老生代预算，避免Next按整机一半内存分配预算；需要调整时在启动命令的`NODE_OPTIONS`显式设置`--max-old-space-size`，其他Node选项保留。Turbopack每次磁盘快照后主动释放可回收编译数据，继续复用磁盘缓存。此预算不包括原生编译器及Buffer，不能当作进程总内存上限。macOS诊断同时记录`vmmap -summary <Next服务PID>`的Physical footprint和峰值；RSS不包含已压缩／换出的全部内存。服务长期异常时用`pnpm dev:restart`，停用的工作树用其自身的`pnpm dev:stop`关闭。

开发服务器还应用两项内存兼容措施：React调试信息随请求返回，关闭等待浏览器连接的独立调试通道；仅在Next开发阶段，用Node同步模块加载钩子停止React Flight的可选异步祖先跟踪。该跟踪会通过`previous`／`awaited`保留长寿命任务的历史。热更新、当前错误栈、普通异步钩子和请求AsyncLocalStorage继续运行；开发工具中的深层异步调用历史不再采集。正式构建与正式启动不安装该钩子。

兼容入口为`scripts/development/react-debug-memory.mjs`，只匹配Next 16.5.1的四个已核对SHA256的开发AppPage runtime，在内存中替换单一调试钩子的激活，不写node_modules。使用 Node 26 的 `module.registerHooks`。升级Next时若版本／文件指纹不匹配，先核验上游修复，重复访问与热更新测试后移除或重新审阅兼容；不得只更新哈希绕过检查。回归入口：`pnpm test tests/unit/react-debug-memory.test.ts`，覆盖真实框架模块、长寿命异步任务、请求上下文、其他钩子及生产隔离。

遇到`ENV_CONNECT_FAILED`时先查开发日志中的`connectionFailure`：timeout包含连接池等待超时，unreachable表示连接中断或不可达，capacity表示数据库连接容量耗尽；不能仅凭错误标题判断数据库已停止。变化页可直接点击“重试”，导航及URL参数保留。连接池／环境合同代码修改后需`pnpm dev:restart`更新全局复用实例；不要通过增大等待超时掩盖重复读取。用 `pnpm data:status` 核对本机内容，结果写入本机核验报告。

跨工作区的数据获取、恢复和发布见[同步运行手册](../development-data-sync-runbook.md)，协议见[同步 Spec](../specs/development-data-sync.md)。已实现 Windows 原生启动、进程与 ACL 适配；平台验证状态、推荐环境及待解决异常以[环境登记册](../development-environments.md)为准。

Windows 使用系统 Node、项目指定 pnpm 和 Docker Compose；进程直接调用 pnpm 的 JavaScript 入口，`pnpm-workspace.yaml` 的 `shellEmulator` 支持脚本中的环境变量赋值，不要求 Git Bash。

## 环境自检与维护

`pnpm run help` 列出常用命令。首次安装前可用 `node scripts/development/doctor.mjs` 查看缺项。开发服务就绪后在另一终端运行 `pnpm run doctor`。显式写 run 可调用仓库脚本，省略时会进入包管理器自带命令。

- `pnpm run doctor --json` 核对本机版本、直接依赖、Docker 服务、Compose、无头 Chromium 启动、开发库身份及迁移。遇到缺项仅提示修复操作。
- `pnpm run doctor --deep --json` 增加业务内容、来源、地图与空间核验，适合接手及升级后运行。大快照需要读取整库。code-modified 说明内容核对通过且本地有代码改动。日常开发无需每次启动执行。
- `pnpm tools:versions` 查询 Node、pnpm、Next.js 和 PostgreSQL 的官方发布索引。每周一的[维护任务](../../.github/workflows/maintenance.yml)审计锁定依赖，每月首个周一和手动触发时检查版本。安全公告触发失败，版本差异显示提醒。升级时在目标平台复验，保留原始失败和重试记录。
- 数据库补丁在 [docker/postgres.yml](../../docker/postgres.yml) 统一指定。先核对本机状态与快照、隔离恢复和测试，再协调停机，保留可恢复的卷副本。查阅各补丁的迁移说明，按实际索引和扩展确定额外操作。重新启动后核对身份、迁移、业务和地图摘要。换大版本须另做迁移设计。
- 构建对照依次使用 `pnpm release --benchmark webpack` 和 `pnpm release --benchmark turbopack`。每种先设 `MEDOTA2_RELEASE_COLD=1` 冷跑，随后取消该变量再执行一次。核对产物 manifest 的 input 相同，比较 buildMs、进程树内存及 app 目录体积。两次都执行独立启动和资源边界检查。

开发与正式构建默认使用 Turbopack。对照数据、内存代价及首次失败见[工具链升级验收](../history/2026-12-12-toolchain.md)。

## 开发和线上环境

| 环境 | 启动                                                                   | 查看更新                                                                  |
| ---- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| stg  | `pnpm stg` 或 `pnpm dev`                                               | 保存代码自动更新。运行 `pnpm data:refresh:catalog` 后直接打开 `/heroes`。 |
| prd  | 在已配置线上身份的主机运行 `pnpm build`、`pnpm prd`（同 `pnpm start`） | 仅读取已发布数据，默认版本由线上数据库指定。                              |

两个环境共用页面和版本接口。带 `release` 的收藏地址固定版本。导入后从顶栏选择新版本，或打开无参数的图鉴。补充某个历史版本时使用[固定来源的导入命令](catalog-import.md)。

启动器固定 `MEDOTA2_STAGE`，数据库身份冲突时拒绝连接。prd 需要生产 Web 凭据、实例 UUID、数据库 UUID 和 PostgreSQL 系统标识，详见[环境隔离](../specs/environment-isolation-and-verification.md)。生产部署和数据发布需要单独授权。构建测试使用隔离样例。

## 检查、测试与产物

开发时先看增量单测，交付时用同一份任务清单跑 `check`。多人共用 checkout 时用 `--files` 限定任务。首次检查共享输入或工具链大改后，可能需要执行全部候选。

```bash
pnpm test --plan                              # units.run 待执行，units.reused 已通过
pnpm test                                     # 当前工作区相对 HEAD 的改动及新增文件
pnpm test --files src/server/services/catalog-cursor.ts
pnpm test:watch --files src/server/services/catalog-cursor.ts
pnpm test tests/unit/catalog-cursor.test.ts    # 指定单测文件，也可复用
pnpm test --force --files tests/unit/catalog-cursor.test.ts
pnpm test --base origin/main                  # 相对本机已有的基线
```

`--files` 接受仓库相对路径。指定代码文件时会选择相关测试。指定现存单测时直接选择该文件。用 `pnpm test:all tests/unit/catalog-cursor.test.ts -t "continuation"` 强制定位某条用例。单独传 Vitest 过滤参数也会直接执行。监听用 Ctrl+C 结束。详见[增量规则](../specs/development-workbench.md#增量单测)。

```bash
pnpm check --plan --files src/components/hero-card.tsx  # 本任务范围与准备需求
pnpm check --files src/components/hero-card.tsx         # 执行相同范围
pnpm check                   # 组合交付：检查全部未提交改动
pnpm check --base <git-ref>  # 检查指定 Git 状态之后的组合改动
pnpm check --extended --files src/components/hero-card.tsx  # 按需追加相关旅程和视觉诊断
pnpm check --publication --base <git-ref>  # 对选中旅程补同范围样例
pnpm check --base <git-ref> --lane static  # 发布前静态预检，无产品数据库
pnpm check --retry-failed <run.json>      # 当前代码上的失败用例／任务定向复验
pnpm check --watch           # 相关内容变化后重跑
pnpm test:journeys           # 在共享开发页面执行短流程，不重置开发数据
pnpm test:journeys --fixture # 在可复用测试库核对已知数据与页面
pnpm test:integration --testNamePattern 'enforces canonical'
pnpm test:e2e tests/e2e/heroes.spec.ts --grep 'overview'
pnpm test:e2e --project=desktop-chromium --project=mobile-chromium # 完整fixture
pnpm test:e2e tests/e2e/visual.spec.ts --project=desktop-chromium --project=mobile-chromium # 两端视觉
pnpm bench --iterations 5   # 真实解析器的小样例耗时与内存
pnpm bench --input <vpk-directory> --iterations 3
pnpm release                # 构建并启动检查 Web 产物，相同输入复用
MEDOTA2_RELEASE_COLD=1 pnpm release  # 清空生产编译缓存，不复用成品，重新验收
pnpm test:clean             # 清理本工具持有的测试栈及退役编译目录，保留诊断
```

冷构建测量可在既有完整发布计划前加`MEDOTA2_RELEASE_COLD=1`，例如`MEDOTA2_RELEASE_COLD=1 pnpm push -m "chore: validate cold publication"`。开关只控制计划中实际选中的构建，不扩大检查范围；测量前用`pnpm check --plan`核对包含build与全部所需门禁。生产目录`.next-release`在release锁内清空，开发工作台、依赖和业务数据保留。计时应从push启动至main确认，包含本机重新构建，日志须出现Cold Web build且无Reusing checked Web artifact。Windows PowerShell先设置`$env:MEDOTA2_RELEASE_COLD="1"`，完成后用`Remove-Item Env:MEDOTA2_RELEASE_COLD`恢复。

小任务在计划和执行时使用相同的 `--files`。默认选择见[分层规则](../specs/development-workbench.md#范围与依赖)。普通英雄卡片修改由开发者预览并交用户审阅。定位功能问题时，先运行单份测试或使用 `--extended`。只改说明不重复已完成的产品检查。

`check` 选中的浏览流程自动附带 `--retries=1`：首轮通过的用例保持结果，只重试失败项一次，HTML 报告与日志保留首次失败，flaky 仍会阻断检查。手工API request使用独立短连接，避免跨用例复用空闲TCP；不增加请求重试。直接执行 `pnpm test:journeys` 时仍默认不重试；可显式传 `--retries=1`。持续失败先看具体断言与trace；修复后重新规划受影响文件，避免无输入变化就反复整组重跑。产品检查通过后若只补文档，使用文档文件范围运行check。纯静态任务可直接运行，不排队等待其他任务的浏览检查；类型增量缓存仍由types锁保护。

`check` 按文件与功能选择少量 E2E、已有针对性单测、静态检查和必要构建。纯文档运行格式与 `pnpm docs:check`，不启动产品数据库或浏览器；普通页面逻辑改动不跑全量构建；源CSS新增、修改或删除会执行正式构建，核对 Turbopack 在开发和生产模式下的编译差异。类型检查使用独立的 `tsconfig.check.json` 和 TypeScript 增量缓存，避免开发服务重新生成 `.next` 类型时相互干扰；框架生成的路由约束由正式构建检查。工具链变化会扩大范围，完整验证仍可显式运行：

```bash
pnpm typecheck
pnpm test:all                   # 显式重跑全部单测
pnpm test:integration:isolated  # 每次全新数据库，适合身份/权限合同检查
pnpm test:e2e:isolated          # 完整 Desktop + Mobile 与视觉回归
pnpm verify                     # 显式全量诊断，包含覆盖率
```

测试脚本接受开头的可选 `--`，例如 `pnpm test:e2e -- tests/e2e/heroes.spec.ts --project=mobile-chromium`。直接调用默认只跑桌面。冒烟用 `pnpm test:e2e --grep @smoke --warm-scopes=smoke`。需要验证两端时显式指定两个项目。视觉基线须按对应平台复核，再用原比较标准重跑。

日常固定数据测试仅在一批任务内复用一套PostgreSQL，相关写入排队，结束后回收容器与网络；浏览器状态和报告每次独立。测试 API 固定数据版本，相关代码或数据变化时结果作废。`check` 的证据位于 `.medota2/checks/`，测试报告位于 `.medota2/shared-tests/runs/`；独立验证仍在 `.medota2/test-runs/`。

Windows测试运行器为Next生成的配置路径使用正斜杠；若fixture服务报`@/…`模块不存在，先检查该次`tsconfig.next.json`的`extends`及`MEDOTA2_NEXT_TSCONFIG`，修正生成器后重新运行原检查，不修改产品别名或放宽启动超时。

Windows的`pnpm test`默认最多4个worker，适用于多核机器上的Git／子进程fixture；不放宽原有测试超时。并发对照可用`pnpm test:all --maxWorkers=4`复现。

首次启动会预热目录、代表性详情、客户端脚本、地图、变化、研究、开发面板的数据库查看器页面及图鉴查询接口，详见[工作台合同](../specs/development-workbench.md)。等命令报告就绪后再计交互耗时。评估首点和快速连续操作时分开记录页面首次打开、控件可用、操作生效和完整结果，见[交互测量与复现](../history/2026-12-19-interaction-latency.md)。

在已经就绪的本机工作台执行 `node scripts/analysis/measure-hero-navigation.mjs http://127.0.0.1:43187 --all 128`，替换成实际地址和当前目录预期人数。可加 `--mobile` 测触屏模拟，加 `--early` 测首次可点击时的表现，或用 `--delay 950` 测有短暂停留时的点击。默认停留 1800ms。省略 `--all 128` 时抽查六名英雄。加 `--images` 同时记录头像和前三张技能图标加载后的一次绘制机会。按键验证仍从控件可用时开始。组合 `--all 128 --images --early --fresh` 测每位英雄作为首次点击的表现。脚本先读目录核对人数和版本，再给每位英雄新建一个浏览器上下文，复用同一个服务。每个上下文只点一次并验证升级，省去返回图鉴的计时。

将 `--all 128` 换为 `--pages` 可测七个栏目和代表性详情的 30 次操作，分别记录地图底图、标记以及变化页的筛选和结果。可组合 `--pages --early` 测连续切换。计时任务串行运行，避免和构建、其他测试重叠。

换为 `--interrupt items --type --delay 120` 可测变化计算期间离页。图鉴可点击后立即打开变化，筛选框可用后输入 x，确认焦点和回显，再等 120ms 切到物品。`--type` 可省略，此模式默认等 0ms。目标还可选 `abilities`、`units`、`attributes`、`map` 或 `hero`（经图鉴进入冥魂大帝）。输出中的 `interruption` 记录筛选框和输入耗时，`rows` 记录后续点击，`pendingAtClick` 表示离页时尚未出现结果行。重复刷新浏览器会复用服务端缓存，测第一次比较时需使用独立的新进程。

冒烟使用已就绪的英雄页面。扩展旅程会只读预热相关页面和同源客户端脚本，保持原导航断言与时限。

本机真实旅程最多2个worker，CI与fixture单worker。本机通道并行、取消和复验见[检查合同](../specs/development-workbench.md#发布前预检定向复验与取消)。

CI 在安装 Chromium 或准备数据库前规划。冒烟或单份浏览规格使用一台主机。遇到问题可从 GitHub Actions 的 verify 手动选择模块诊断。日常验证无覆盖率门槛。

`release` 当前只准备 `.medota2/releases/` 下的 Web 产物，并用固定测试数据做启动检查。构建完成钩子在 standalone 复制前移除本地状态、旧构建和测试输出的追踪引用，兼容 Windows 路径；发布复制前再次检查边界，Windows 使用普通文件副本，失败时清理 `app/` 与验收副本。远程部署目标尚未配置。计算引擎、独立部署单元和大型调度按实际需要扩展。详见[开发工作台规范](../specs/development-workbench.md)。

该固定数据检查不继承开发机的`DOTA_MAP_COLLECTION_PATH`或`DOTA_MAP_DATA_PATH`，构建／启动时显式置空；否则未随产物复制的本机地图路径会导致全局版本索引读取失败。此隔离只用于验收fixture，不跳过正式地图校验。

## 空间保留与日志

发布和测试命令结束后自动维护生成产物，默认最多保留1份且7天内的成功发布、3份成功测试和2份失败测试附件；测试完整附件共同预算128 MiB。失败保护7天，`.keep`及保护期可超预算并产生审计告警；确认诊断完成后可在目录创建`.resolved`解除保护期，原始测试结果和日志保留。旧终态记录不再因缺少PID永久保留；共享测试PID已退出且startedAt超过保护期时按中断处理，活动租约、未知记录和未清理数据库继续保护。本地旅程的首次失败 trace 保留操作和 DOM 快照，关闭连续截图，每次失败单独保存现场截图和日志。需要连续截图时可用 `pnpm test:journeys --trace on` 定向复现。工具核对两层 Playwright 输出中的 ZIP 和 PNG，对同一报告内 SHA-256 相同的附件保留 HTML 报告副本，按去重后的大小计算预算。

```bash
pnpm storage:audit                       # 只读盘点全项目、各目录占用和预算告警
pnpm storage:audit --summary             # 占用前十、全部告警和最大的五次测试
pnpm storage:clean                       # 只预览候选和保留理由
pnpm storage:clean --apply               # 持锁执行可再生产物清理
pnpm storage:clean --scope tests         # 只预览测试附件
pnpm storage:clean --scope releases --apply
pnpm storage:clean --scope build-cache   # 预览正式构建缓存，加 --apply 可清空
```

自定义数量可在忽略文件`.medota2/storage-policy.json`中填写部分配置：

```json
{
  "releases": 1,
  "releaseMaxAgeDays": 7,
  "successfulTests": 3,
  "failedTests": 2,
  "failureGraceDays": 7,
  "testArtifactsMaxBytes": 134217728,
  "syncIdleDays": 7,
  "syncCacheMaxBytes": 402653184,
  "developmentCacheMaxBytes": 1073741824,
  "buildCacheMaxBytes": 536870912,
  "logMaxBytes": 10485760,
  "logArchives": 3
}
```

工作台日志持续轮转，每份最多10 MiB，保留当前日志及3份历史日志；子进程输出统一写入`.medota2/development/server.log`及`.1`至`.3`。首次启动会将原来的大日志按同一容量规则迁入；修改日志配置后运行`pnpm dev:restart`。本机文件计量与清理收据见`.medota2/maintenance/last-storage-cleanup.json`；删除发布包的manifest另存于`maintenance/releases/`，测试目录内`storage-cleanup.json`记录附件去向。

自动清理在CI跳过，设置`MEDOTA2_AUTO_CLEANUP=0`可禁用本机自动附件清理；手动命令仍可使用。构建／测试清理选择受管发布包、符合保留策略的测试附件与超过预算的停用编译缓存；同步清理另持data-sync锁，按[同步手册](../development-data-sync-runbook.md#本地副本清理与恢复)去重压缩旧载荷并回收已成功发布的闲置副本，保留来源、完整repository、候选、地图、身份凭据及数据库备份。历史构建目录的整批清理仍需像本次空间审计一样核对运行引用。详细行为见[工作台Spec](../specs/development-workbench.md)。

工作台每次就绪后及每6小时尝试执行构建、测试附件及同步副本保留策略；已有任务持锁时跳过。每批测试结束、`test:clean`或启动时回收中断租约，还会删除该租约专用的编译目录，保留`.keep`、日志及状态，并在原目录写`retired-build.json`收据。开发编译缓存默认最多 1 GiB，正常停机后和启动 Web 前都持工作台锁检查，快速重启也会回收超额目录。若 Next 锁仍指向活进程或无法核实，则延后清理。正式编译缓存默认最多 512 MiB，在 release 锁内回收。手动指定 `--scope build-cache --apply` 可提前清空 `.next-release/cache`，下次构建需要重新编译。成功release复制及独立启动验收后另行移除重复standalone，保留正式发布app和next-start运行文件，保护`.keep`。预算内日常复用；活动编译期间不删除。

工作台就绪和持续运行期间每6小时尝试只读盘点，24小时最多一次，结果覆盖写入`.medota2/maintenance/storage-audit.json`。目录预算：shared-tests 768 MiB、test-runs及sessions各256 MiB、来源cache 1.5 GiB、data-sync 2 GiB、releases 384 MiB、开发编译1.5 GiB、正式编译768 MiB、output及本机Linux浏览器各512 MiB、node_modules 1 GiB，未登记目录256 MiB。保护期内证据或有用途的历史材料可触发提示，需解释，不自动盲删。预算指文件内容字节，`du`的磁盘分配块数与其不同。

- 诊断先记录摘要、查询参数和复现命令。预计单份超过 10 MiB 时先采样，确需全量时写明理由及保留期限。文本证据优先 gzip 压缩，核对解压后的 SHA-256，记录索引与恢复方式。CI 证据只留一份规范副本。
- 手工浏览截图存入本次受管测试 run 的 playwright 目录，按附件策略回收。原创素材独立存放。临时下载的跨平台浏览器用后回收，记录 Playwright 版本与恢复命令。
- 新增生成目录注明写入者、用途、预算及回收时机，临时文件在 finally 清理。受管测试和编译缓存按上述工具维护。处理来源、同步快照、候选、备份及原创素材前逐项核对引用、授权与恢复能力。

## 环境诊断与秘密配置

```sh
pnpm db:environment:doctor
pnpm db:environment:doctor:local
```

非生产数据库凭据由受管stack写入私有receipt；禁止手工复制其他环境的身份文件。旧栈adoption会轮换凭据、调整owner／ACL并终止连接，须按[环境合同ADR](../adr/0005-environment-contract.md)另行明确授权；它不是日常启动步骤。

OpenDota当前只有服务端秘密配置入口，操作见[OpenDota配置](../specs/opendota-secret.md)。Windows文件权限以项目ACL适配为准，不能机械执行Unix chmod步骤。

跨工作区的代码预检、依赖安装、数据切换、发布和恢复统一见[同步运行手册](../development-data-sync-runbook.md#并行开发与接手)。

CI耗时定位：先对比job中的Install dependencies、Install Chromium和browser步骤，再查看check附件`phases.jsonl`与`run.json`。pnpm策略缓存仍由原生校验判断有效性；缓存未命中不是测试回归。`gh workflow run verify.yml -f profile=full`重测完整检查执行器范围；`profile=hero-build`、`items`或`map`核对模块增量成本。手动诊断结果不能替代发布候选证据。
