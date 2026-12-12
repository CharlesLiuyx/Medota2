# 开发环境与能力登记册

本页按环境维护已验证的能力和限制。环境标签用于分配任务，实际执行前仍需核对本机工具、资源版本与访问权限。历史过程见[10 月验证记录](history/2026-10-20-environment-evidence.md)和[早期记录](history/2026-10-06-development-environments.md)。

## 环境总览

| 环境                 | 合适的工作                                                        | 已知限制                                              |
| -------------------- | ----------------------------------------------------------------- | ----------------------------------------------------- |
| `GofurMacM4Max128GB` | macOS arm64，应用开发、元数据、数据库、地图包消费、业务同步与构建 | 原生游戏客户端提取和引擎行为待核验                    |
| `GofurWindowsLenovo` | Windows 原生 PowerShell，VPK、模型／材质、地图取证和平台兼容      | 先核对客户端构建，工作台间歇退出和 Node 24 异常待定位 |
| Linux CI             | Ubuntu x64，在所选范围内运行 fixture、数据库和构建检查            | 不证明真实快照可用。架构不同的视觉基线分别验收        |
| 云端开发实例         | 尚未登记                                                          | Docker、GPU、持久存储及私有数据权限均待核验           |

## Mac 元数据与应用开发

- 2026-12-12 在 `48b9439` 工作区升级到 [.nvmrc](../.nvmrc) 和 [packageManager](../package.json) 指定的 Node 与 pnpm。PostgreSQL 18.7 原库身份、迁移、37 张业务表、地图与发布指针复核通过，锁定快照另在独立库恢复并校验。编译器实测与复现步骤见[维护手册](operations/development.md#环境自检与维护)。

- 2026-12-12 在 `3ac1ffa` 的共享工作区使用 Node 26.8.1、Playwright 1.62.1，见[开发目录验证](history/2026-12-12-development-storage.md)及[前端验证](history/2026-12-12-frontend-audit.md)。[本机版本资料](work/7.42a-update.md)与代码提交内的共享数据锁分别核对。
- 可按任务定位相邻的 GameTracking-Dota2、dota_vpk_updates、dotaconstants。再次使用时核对固定 Git 对象与校验和。[地图资产接入](history/2026-10-09-map-assets-integration.md)只证明资产包消费与页面接入。
- 2026-10-10 本机 Linux arm64 浏览容器已验证锁定的 Chromium fixture 视觉，见[环境与版本](history/2026-10-20-environment-evidence.md)。2026-10-20 Mac 真实数据与 Ubuntu 24.04 x64 CI 的范围和工具版本见[CI 验收](history/2026-10-20-ci-incremental.md)。

## Windows 客户端与平台验证

- 2026-12-13 命令核验，`a0193d3` 加 CLI 适配改动，快照 `2ed37d80`。Node 26.15.0、pnpm 11.29.1，Windows 上已恢复四版快照并激活地图增量。当前安装 7029／11336523，CLI 21.2 已完成[独立原生地图核验](repositories/local-dota-map.md#7029-独立核验)和[召回之石提取](repositories/game-tracking-dota2.md#召回之石的跨构建核对)。本机 stg 已启用 7029 地图，图鉴为 7028。未发现 6993 或 7028 的原生安装。

- 2026-10 的 Windows 11 26200 使用原生终端与 Docker Desktop，WSL2 作为 Docker 后端。备用 Docker VMM 的 vsock 故障、工具版本及本机路径见[原核验](history/2026-10-20-environment-evidence.md#windows-客户端与平台验证)。
- 2026-10-08 核验客户端 6944、SourceRevision 11085649 与 Source 2 Viewer CLI 20.0，完成地图及 HUD 素材提取。仅在同构建证据范围内使用，见[原生来源](repositories/local-dota-map.md)。Workshop 与游戏 Lua 能力仍待核验。
- 便携 Node 22.23.3 有应用、数据库、浏览与构建[单轮验收](history/2026-10-09-windows-publication.md)，后续预热曾退出。系统 Node 24.19.0 数据子进程曾异常，当前针对该组合启用 `--jitless`。Node 26 的工作台已有启动及快照恢复记录，仍需复验稳定性、独立产物与导出。待办见[Windows 任务](work/windows-native-validation.md)。

## 推荐与交接

缺资源时区分代码错误、版本不符与环境缺项。推荐目标环境时注明依据、尚待核实的条件和[接手步骤](development-data-sync-runbook.md#交接记录与验收)。所有实际跨机器操作遵循[执行规则](../AGENTS.md#并行开发与交接)。

## 更新要求

替换变化的能力条目，写明来源（命令核验、用户说明或计划）、日期、平台、任务范围、基线与证据链接。凭据、地址、密钥、数据库 URL 与实时进程状态留在本机。完整验证过程进入历史。
