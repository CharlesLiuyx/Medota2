# 工程入口与交接验证

2026-12-12 在 GofurMacM4Max128GB，macOS arm64，pnpm 11.7.0。共享工作区基于 `3ac1ffa8bc94b4c1d85dd14ee0eaefa2a4189cd1`，含本机 stg、前端和工程改动。下列结果只覆盖当时的工作树。

## 入口和图谱

- 以文档检查器的 UTF-8 字节数计，任务开始时四份默认文档共 49,697 字节。改后两份共 12,528 字节，减少 74.8%。该数字衡量默认输入量，未测量模型耗时。可用 `pnpm docs:check` 查看当前值。
- 运行 `node --test scripts/documentation/check.test.mjs`，六项通过。反例涵盖客户端额外加载、现行 Spec 缺入口、Skill 链接失效、图谱节点重复与引用失效。
- 用 Playwright 在 1440 和 390 像素宽度打开[图谱](../architecture/project-atlas.html)。逐一点击 92 个节点，核对标题、说明、作用、文件数量和选中状态。九个图名与目录相符。折叠开发章节后从目录跳转到交接图，章节展开，页面无横向溢出或脚本异常。

## 交接与数据

- 在 Node 22.16.0 和 26.8.1 上运行 `pnpm test tests/unit/development-sync.test.ts tests/unit/development-check-plan.test.ts` 所覆盖的 51 项测试。首次 Node 22 测试暴露临时仓库的空加载器无法读取 TypeScript。接入项目实际的 tsx 后，两版均通过。
- 两个本机临时 Git 仓库完成快进和重复同步。测试覆盖过期预期提交、缺失目标 lock、工作树改动、索引隐藏的 lock、分叉、合并中断和安装期间的并发编辑。安装与业务应用使用替身验证调用顺序和参数。另跑数据同步、发布与 stg 九个测试文件，72 项通过。
- 本机[预检](../development-data-sync-runbook.md#并行开发与接手)读到上游缓存与 HEAD 相同，未提交改动阻止执行。按当时的 [lock](../../dev-data.lock.json) 对快照 `bee227bd` 的本机缓存 manifest 原始字节计算 SHA-256，与 `manifestSha256` 相符。将 `sources[].commit` 与 [7.42](../../src/data/patch-notes/7.42.manifest.json) 和 [7.42a](../../src/data/patch-notes/7.42a.manifest.json) 的 `source_commit` 逐项比较，均未命中。对应本机数据见[版本记录](../work/7.42a-update.md)。
- 此次未运行真实远端同步或数据库切换。Windows、Linux 和另一台机器的完整快照往返仍需按[交接验收](../development-data-sync-runbook.md#交接记录与验收)核对。
