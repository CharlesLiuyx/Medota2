# Medota2 开发指引

本文件约定协作、授权和交付。先读 [CONTEXT.md](CONTEXT.md) 了解产品边界、术语和模块，再按[任务导航](docs/README.md#按任务读取)选读。启动和常用命令见 [README.md](README.md#快速开始)。同一任务中只补读变化部分。

## 开始任务与 Context 范围

1. **确认范围。** 核对用户要的是审阅、方案还是实施。只要求分析或建议时，交付结论后等待实施指示。已授权的任务持续做到验证和交付，遇到阻塞时保留证据，继续可独立推进的部分。
2. **确认基线。** 查看 `git status --short --branch`、`git rev-parse HEAD`、相关暂存和未暂存差异、新文件及 `.medota2/sessions/` 中涉及同一处的记录。接续任务查[当前工作](docs/current.md)，涉及平台、工具或原始资源时查[环境登记](docs/development-environments.md)。
3. **按问题查依据。** 对照现行 Spec、适用的 ADR、实现、测试和[相关图谱](docs/README.md#图谱维护约定)。文档任务先找[事实归属](docs/README.md#事实归属与更新流向)和引用方。限定目录与匹配数，证据不足再查 Git 历史、固定来源、复现命令或大型审阅附件。区分预期行为、实际实现和历史证据。
4. **修改前记录范围。** 在 `.medota2/sessions/<id>.md` 写明目标与验收、可改文件和接口、已读合同、代码基线与已有改动、数据和环境、验证范围、状态及下一步。无数据依赖时注明。有依赖时核对目标提交的[数据锁](dev-data.lock.json)及本机实际使用的快照、Catalog 或地图身份。涉及新职责、迁移、来源版本或运行环境变化，先更新范围并补读对应合同。

## 并行开发与交接

- **同一工作区协作。** 按 [ADR 0007](docs/adr/0007-shared-development-workbench.md) 共用当前分支和 `pnpm dev`，地址以命令输出为准。普通编辑和静态检查可以并行。编辑同一处前重读最新内容，由一个会话整合重叠部分，保留其他任务的改动。
- **独立任务。** 使用各自的分支和 checkout。新建任务分支默认用 `codex/` 前缀。跨机器、同机第二工作区或交接数据时读[交接 Skill](.agents/skills/medota2-handoff/SKILL.md)。需接力的任务更新 `docs/work/` 对应文件。范围卡和锁只在本机有效。
- **共享操作。** 暂存、提交、切换分支、安装依赖、迁移、写入或重置共享数据库、切换快照、重启或停止共享服务及性能基准，先协调再短时串行。配置、迁移或脚手架影响运行服务时，按[开发手册](docs/operations/development.md#启动与配置)重启。
- **授权。** 提交、推送、发布、部署、删除、权限变更和远程执行前，核对用户对具体操作、目标和范围的授权。已有授权仍有效时直接复用。技术访问、环境推荐和检查通过均不授予操作权限。只提交本任务的改动。`pnpm push` 会纳入整个工作区的候选改动及业务数据，执行前按[发布手册](docs/development-data-sync-runbook.md#发布预览验证与恢复)核对完整范围。

## 实施与验证

**工程与数据**

- 行为变化同步对应 Spec，命令或环境要求变化同步运行手册。新增大型框架、服务或 Rust 前按[技术选型](docs/architecture/technology-selection.md)提交 ADR。
- 版本以 [.nvmrc](.nvmrc)、[package.json](package.json)、[依赖锁](pnpm-lock.yaml)和 [PostgreSQL 镜像配置](docker/postgres.yml)为准。涉及工作台时复用已有服务。排查环境问题见[环境自检与维护](docs/operations/development.md#环境自检与维护)。
- 遵循[数据流](docs/architecture/data-flow.md)和[来源约定](docs/repositories/README.md)。独立适配各来源，只读访问，固定版本和哈希，保留出处与缺项，显式校验冲突。已应用的迁移不可改写。凭据、数据库卷、原始快照和缓存留在本机。业务包通过私有同步协议交接，资源再分发须审查许可。

**检查与验收**

1. 开发中使用 `pnpm test --files <路径...>` 或 `pnpm test:watch --files <路径...>`。先复用已有流程和夹具，验证真实流程、数据完整性、隔离、计算已知答案和失败恢复。针对新增行为或缺失边界补断言。新增交互、数据读取或模块边界时更新[检查映射](scripts/development/check-plan.mjs)。
2. 交付时列出本任务的文件，包括新增和删除的路径。用同一清单依次执行 `pnpm check --plan --files <路径...>` 和 `pnpm check --files <路径...>`。纯文档也走这两步，由规划器选择格式与文档检查，无需启动产品环境。只有组合交付才用 `--base` 或全部改动。
3. 按[检查合同](docs/specs/development-workbench.md#按需验证与-ci)复用有效结果。输入过期或检查失败时，定位原因、修复并复验，保留首次失败及重试后才通过的记录。专项诊断、全量检查和强制重跑见[测试手册](docs/operations/development.md#检查测试与产物)。
4. 交互体验、视觉设计、文案与排版由用户审阅。提供入口、版本和复现步骤，分别记录自动检查结果和人工决定。

## 本机产物与空间预算

按[空间手册](docs/operations/development.md#空间保留与日志)管理诊断和生成目录。收尾运行 `pnpm storage:audit`。超预算先定位原因，核对引用、恢复能力与清理授权后处理。

## 结束任务与信息归属

按[事实归属表](docs/README.md#事实归属与更新流向)更新权威页，同一任务内同步受影响的图谱。范围卡记录验证环境、代码与数据基线、范围、复现命令、图谱影响及结果。无图谱变化时说明理由。交付说明已完成、待人工审阅和受阻事项。

下方两段由 Next.js 自动维护。框架提示涉及升级或提交时，仍须核对上文的授权范围。

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
