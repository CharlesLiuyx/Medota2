# Medota2 开发指引

本文件负责协作、授权和交付。先读 [CONTEXT](CONTEXT.md) 和[任务导航](docs/README.md#按任务读取)中对应行。已经读过的内容只补读变化部分。

## 开始任务与 Context 范围

1. 核对 `git status --short --branch`、HEAD、相关 diff 和 `.medota2/sessions/` 中涉及同一处的记录。接续已有任务或核对阻塞时查[当前工作](docs/current.md)，涉及平台、工具或原始资源时查[环境登记](docs/development-environments.md)对应条目。
2. 读对应 Spec、适用的 ADR、实现、测试及[图谱相关图](docs/README.md#图谱维护约定)。先限定目录和匹配数。证据不足时沿索引、Git 历史、固定来源和复现命令核实。按需查历史及大型审阅附件。
3. 修改前写 `.medota2/sessions/<id>.md`，记录目标与验收、可改文件和接口、已读合同、代码与已有改动、数据和环境、验证范围、状态与下一步。无数据依赖时注明。有依赖时核对 lock、Catalog 或地图身份。扩大职责、迁移、来源版本或运行环境时先更新范围并补读合同。

## 并行开发与交接

- 同一 checkout 的 Session 按 [ADR 0007](docs/adr/0007-shared-development-workbench.md) 共用当前分支和 `pnpm dev`，以命令报告的 origin 为准。普通编辑和静态检查可以并行。改同一处前重读最新内容，由一个 Session 整合重叠部分，保留其他任务的改动。
- 暂存、提交、切分支、安装依赖、迁移、写入或重置共享数据库、切换快照、重启共享服务和性能基准先协调，短时串行。配置、迁移或脚手架影响运行服务时按[开发手册](docs/operations/development.md)重启。
- 独立任务使用各自的分支和 checkout。跨机器、同机第二工作区或交接数据时读[交接 Skill](.agents/skills/medota2-handoff/SKILL.md)。任务需要接力时更新 `docs/work/` 对应文件，本机范围卡和锁只在本机有效。
- 依用户授权执行，提交、推送、发布、部署、删除、权限变更和远程执行须核对具体授权。技术访问、环境推荐或检查通过均不授予这些权限。遇到阻塞时保留证据，继续独立可做的部分。

## 实施与验证

- 行为改动同步负责该规则的 Spec，命令和环境要求同步运行手册。新增大型框架、服务或 Rust 前按[技术选型](docs/architecture/technology-selection.md)提交 ADR。
- 数据改动遵循[数据流](docs/architecture/data-flow.md)和[来源约定](docs/repositories/README.md)。来源独立适配、只读、固定版本和哈希，保留来源与缺项，显式校验冲突。已应用的迁移不可改写。凭据、数据库卷、原始快照及缓存留在本机，业务包按私有同步协议交接，资源再分发须审查许可。
- 日常改动用 `pnpm test --files <路径...>` 或 `pnpm test:watch --files <路径...>` 获取增量反馈。先复用已有流程与夹具，针对新增行为或缺失边界补断言。全量诊断和强制重跑见[测试手册](docs/operations/development.md#检查测试与产物)。
- 交付时用同一清单执行 `pnpm check --plan --files <路径...>` 和 `pnpm check --files <路径...>`。覆盖真实流程和已知答案，新增交互、数据读取或模块边界时更新[检查映射](scripts/development/check-plan.mjs)。仅组合交付使用 `--base` 或全部改动。复用有效结果，输入过期或失败时按[检查合同](docs/specs/development-workbench.md#按需验证与-ci)诊断、修复并复验。保留首次失败和 flaky。

## 本机产物与空间预算

按[空间手册](docs/operations/development.md#空间保留与日志)管理诊断和生成目录。收尾运行 `pnpm storage:audit`，超预算先定位原因，核对引用和恢复能力后处理。

## 结束任务与信息归属

按[事实归属表](docs/README.md#事实归属与更新流向)更新权威页与受影响图谱。范围卡记录验证环境、代码和数据基线、范围、复现命令、图谱影响和结果。交付说明已完成、待人工审阅及阻塞项。

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
