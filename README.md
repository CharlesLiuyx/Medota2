# Medota2

Medota2 是本地优先的 Dota 2 图鉴与研究工具。你可以按版本查询英雄、技能、单位、物品和属性，比较版本变化，在地图上研究路线，或在英雄详情里模拟配装。资料保留来源、版本和已知缺项。

[快速开始](#快速开始) · [日常命令](#日常命令) · [项目图谱](docs/architecture/project-atlas.html) · [术语与模块](CONTEXT.md) · [开发协作](AGENTS.md) · [当前工作](docs/current.md)

## 快速开始

本地与 [CI](.github/workflows/verify.yml) 从 [.nvmrc](.nvmrc) 读取 Node.js 版本，从 [package.json](package.json) 的 `packageManager` 读取 pnpm 版本。使用 nvm 时，在仓库根目录运行 `nvm install` 和 `nvm use`。pnpm 安装方式见[启动与配置](docs/operations/development.md#启动与配置)。

工作台需要 Git、Docker 和 Docker Compose。启动器负责管理 [PostgreSQL 容器](docker/postgres.yml)。浏览器测试和环境自检还需要 Playwright Chromium，可在安装依赖后运行 `pnpm exec playwright install chromium`。平台验证进度见[环境登记](docs/development-environments.md)。

### 已有工作区

依赖已就绪时，直接启动或连接共享工作台。若切换了 Node 版本或锁文件有变，先在当前目录运行 `pnpm install --frozen-lockfile`。多会话共用目录时，安装与重启前先[协调](AGENTS.md#并行开发与交接)。

```sh
pnpm dev
```

打开终端输出的 **Shared workbench ready** 地址。端口由工作区决定。保留启动终端，保存页面代码即可热更新。最后一个开发终端退出后，工作台回收容器和网络，保留数据库卷。

### 新工作区

**同机创建第二份 checkout 或跨机器接手时**，先按[新环境接入](docs/development-data-sync-runbook.md#新环境接入)建立独立身份、依赖和数据库。恢复完整快照需要 Git LFS 和私有数据仓库权限。跟进已有分支或复现指定提交时，先确认[交接目标和脚本版本](docs/development-data-sync-runbook.md#并行开发与接手)。

**首次在本机试用样例数据时**，在仓库根目录运行 `pnpm install --frozen-lockfile`。若缺少 `.env`，按系统选择一条命令创建。保留已有配置，凭据只存本机。

```sh
# macOS / Linux
test -e .env || cp .env.example .env
```

```powershell
# Windows PowerShell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

然后运行 `pnpm dev`。工作台就绪后，可在另一个终端运行 `pnpm run doctor` 检查环境。

### 工作台显示哪份数据

`pnpm dev` 调用 `pnpm stg`。有活动快照时，页面使用该快照绑定的数据库。没有活动快照且采用默认配置时，工作台优先使用已有的受管游戏库，否则使用开发样例库。页面右下角的解析样例独立运行。详见[工作台选库](docs/specs/development-workbench.md#页面数据与计算样例)。

`pnpm data:status` 核对本机内容与代码所指的[目标快照](dev-data.lock.json)。开发环境可在 `/dev/database` 查看最近一次核验结果。查看当前游戏版本时，以页面顶栏为准。带 `release` 参数的地址会固定版本。

### 日常命令

| 任务         | 命令                                                                  | 范围与影响                                                                       |
| ------------ | --------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 查命令       | `pnpm run help`                                                       | 显式写 `run` 调用项目脚本                                                        |
| 查环境       | `pnpm run doctor`                                                     | 检查工具、浏览器、数据库和迁移。加 `--deep` 核对快照与磁盘用量                   |
| 查版本       | `pnpm tools:versions`                                                 | 查询上游发布索引，列出可评估的更新                                               |
| 管理工作台   | `pnpm dev:restart`、`pnpm dev:stop`                                   | 配置、迁移或脚手架影响运行时再重启。重启和停止影响共用服务的所有终端             |
| 开发中验证   | `pnpm test`、`pnpm test:watch`                                        | 按改动运行或监听单测。可加 `--files <路径...>` 限定范围                          |
| 交付前验证   | `pnpm check --plan --files <路径...>`、`pnpm check --files <路径...>` | 用相同文件清单预览并执行检查。直接运行 `pnpm check` 会纳入整个工作区的未提交改动 |
| 专项诊断     | `pnpm check --extended --files <路径...>`                             | 按影响范围补查交互旅程、视觉或性能                                               |
| 核对文档     | `pnpm docs:check`                                                     | 检查文档索引、链接、命令和客户端入口                                             |
| 验收本地产物 | `pnpm release --build-only`                                           | 构建或复用已验收的独立 Web 产物                                                  |
| 核对空间     | `pnpm storage:audit`、`pnpm storage:clean`                            | 查看用量、预览清理计划。清理命令加 `--apply` 才会执行                            |

`pnpm test:all` 运行全部单测，`pnpm verify` 执行含覆盖率的全量诊断。适用场景与重跑方法见[检查、测试与产物](docs/operations/development.md#检查测试与产物)。工具链升级与构建性能数据见[验收记录](docs/history/2026-12-12-toolchain.md)。

### 同步、发布与运行环境

- 在 **stg** 中，`pnpm data:refresh:catalog` 会更新本机图鉴数据。先确认目标库并协调写入，再从顶栏选择新版本。详见[开发和线上环境](docs/operations/development.md#开发和线上环境)。
- **接收交接版本**前，按[同步手册](docs/development-data-sync-runbook.md#并行开发与接手)确认本机脚本支持 `--plan`。旧脚本可能忽略参数直接执行同步。当前版本的 `pnpm sync --plan` 仅读取本机 Git 和缓存的上游信息。`pnpm sync` 可快进代码并应用数据。
- **发布交接版本**前，核对[授权范围](AGENTS.md#并行开发与交接)。`pnpm push` 涉及提交、数据发布、远程推送和 CI。
- 在已配置生产身份的主机上，先用 `pnpm build` 构建，再用 `pnpm prd` 启动 **prd**。它只读取已发布的数据。项目尚未配置远程部署目标。

## 当前能力

| 入口                                                                   | 可以做什么                                           | 使用边界                                 |
| ---------------------------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------- |
| [英雄配装](docs/specs/hero-inventory.md)与技能                         | 多语和拼音搜索，联动等级、天赋、技能、装备和状态     | 只计算已建模效果，缺失项会标明           |
| [对局研究](docs/specs/strategy-research.md)                            | 比较满血承伤、限时抵达方案，导出假设并复算观测       | 局部估算，实际结算需用同版游戏核对       |
| [属性](docs/specs/attribute-catalog.md)                                | 查询对象引用、公式、机制证据和同等级英雄排名         | 未确证的引擎机制保留待核验状态           |
| [单位](docs/specs/unit-catalog.md)与[物品](docs/specs/item-catalog.md) | 分类浏览、搜索、查看图片和来源                       | 定义从与 Catalog 匹配的固定来源只读加载  |
| [地图](docs/specs/map-explorer.md)                                     | 查看地形、营地和兵线收益，计算静态路径与近似地面视野 | 地图独立分版，引擎碰撞和导航仍需同版验证 |
| [版本与变化](docs/specs/entity-versions.md)                            | 对照版本差异，追溯资料与图片来源                     | 可选版本取决于当前环境的数据             |

比赛统计、玩家胜率、基于实战的出装推荐、实时对局接入和录像分析仍待开发。

## 结构与数据流

Next.js 和 React 提供页面与 HTTP 接口，TypeScript Worker 处理导入和计算。开发与正式构建默认使用 Turbopack。框架和依赖版本见 [package.json](package.json) 与[锁文件](pnpm-lock.yaml)。

PostgreSQL 保存 Catalog 和独立版本的图片资产。地图使用独立文件包。英雄与技能目录通过 IndexedDB 支持本机搜索与增量同步。跨工作区交接使用完整业务快照。存储边界和版本关系见[数据流](docs/architecture/data-flow.md)，目录职责见[模块入口](CONTEXT.md#模块入口)。

## 按需阅读

按[任务导航](docs/README.md#按任务读取)查找对应的行为规范、决策记录和操作手册。需要协作时先读 [AGENTS.md](AGENTS.md)。[当前工作](docs/current.md)列出进度和待审阅功能，[环境登记](docs/development-environments.md)说明平台限制。

## 许可与声明

本项目尚未选择开源许可证。公开可见不代表授予复制、修改或再分发许可。代码仓库不保存完整 VPK、声音、模型、提取缓存和批量 Valve 资产。经批准的业务包通过私有数据仓库交接，资源再分发需单独审查许可。

Medota2 是非官方项目，与 Valve、Dota 2、SteamDatabase、OpenDota、Liquipedia 及其他上游没有隶属或背书关系。商标和游戏内容归各自权利人所有。来源角色与许可见[来源总览](docs/repositories/README.md)。
