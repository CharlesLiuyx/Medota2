# 全局 List 无限滚动与上 7× / 下 10× 预加载 Spec

> 状态：列表基座已实现；早期验收记录限定其基线，当前消费者和缺口见§6。
>
> 合同整理：2026-10-07；原v1验收日期2026-09-01。
>
> 目标版本：Medota2 Global Infinite List v1
>
> 上位合同：[Medota2 Design System](../design-system.md)
>
> 技术方案：本文同时定义产品、查询与前端实现合同
>
> 首批消费者：[Hero Catalog v2](hero-catalog-v2.md)
>
> 取代范围：全产品所有 List 的分页或一次性 DOM 全量渲染合同，包括 Hero Catalog v2 §13 与历史 MVP 中“不实现无限滚动”和“Heroes 一次返回全部”的加载合同

## 1. 文档目的

Medota2 可独立浏览的集合（远程查询结果、大型本地数组、卡片网格、关系记录、审计记录和表格行）统一使用无限滚动与惰性渲染；有限详情字段按§6的语义UI合同直接展开。集合浏览不再用“上一页 / 下一页”、页码或 `page x / y` 切断浏览，也不因集合当前较小就绕开共享行为。用户沿页面文档流持续滚动；接近已加载或已渲染范围任一端时，系统在可见区上方提前七个 viewport、下方提前十个 viewport 加载或恢复内容。

本需求属于全局集合浏览的执行切面。它不改变 Hero、Ability、Facet 或来源记录的领域定义，也不改变 VPK SSOT、Catalog 原子版本和 provenance 边界。目标是把同一套持续浏览语法沉淀为 Design System 级『InfiniteList』：Catalog 只是远程 cursor 适配器之一，大集合可复用本地／表格adapter；玩家详情中的有限语义字段已由语义UI合同改为直接展开。不能只删除 `/abilities` 截图中的分页按钮。

最可能的后续演化方向：更多 List 呈现形态、更多远程实体、可切换排序、从搜索/详情返回时精确恢复锚点。本文在 source adapter、cursor、快照身份、行语义和滚动锚点上预留这些扩展点。

## 2. 目标与非目标

### 2.1 目标

- 全产品每个 List 统一使用连续、双向、惰性加载或惰性渲染的『InfiniteList』。
- 远程 List 使用 cursor source adapter；本地数组使用 local source adapter；表格使用保持原生 row/header 语义的 table adapter。
- 可见区上方 `7 × viewport height`、下方 `10 × viewport height` 是空间预取合同，不等同于固定条数或固定 chunk 数。
- 首屏仍由 Server Component 输出可读内容；后续 chunk 才由浏览器请求。
- 技能图鉴确认可见版本后，并行读取首批技能与英雄筛选项。二者使用同一份 Catalog，首批技能继续校验素材版本。无可见版本时不发起这两次读取。
- 下滚可持续取得后续结果；向上滚可恢复已回收的 DOM，并在从中段恢复时取得前序结果。
- 滚动期间固定同一个 Catalog 与 asset dataset，避免版本撕裂、重复和漏项。
- 长距离滚动时保持 DOM 有界；离开预取带的 chunk 用等高 spacer 替代，返回时再恢复。
- 搜索、筛选和 locale 仍写入 URL；分页位置不再作为用户可见 URL 状态。
- 自动加载失败时保留已显示内容并提供原位重试，不让列表整体失效。

### 2.2 非目标

- 不改变 Hero/Ability 业务字段、导入器、数据库 schema 或发布门禁。
- 不引入 Redux、Zustand、TanStack Query 或第三方虚拟列表依赖。
- 不强迫天然有界且已随详情取得的集合新建网络 API；大型可独立浏览集合使用local adapter；玩家技能、天赋等有限语义字段按语义UI合同直接展开。
- 不支持任意跳页、页码输入或“最后一页”捷径。
- 本期不承诺跨浏览器会话保存滚动位置；同一浏览历史中的详情往返必须可恢复。

## 3. L1 概念层

| 概念           | 别称                     | 解释                                                                                                                          |
| -------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| 【List】       | Collection / 列表        | 任何按稳定顺序重复呈现同类 item 的内容集合；可来自远程查询或本地数组，可呈现为卡片、行、网格、关系记录或审计记录。            |
| 【可视窗口】   | Viewport                 | 浏览器文档视口；本需求不创建嵌套滚动容器。一个 viewport 的高度以当前根视口为准。                                              |
| 【预取带】     | Prefetch band / Overscan | 可视窗口向上 `700vh`、向下 `1000vh` 扩展后的区域；边界进入该区域即加载或恢复。                                                |
| 【数据窗口】   | Chunk / Slice            | 一次从 source adapter 取得的有界连续片段；远程片段带双向 cursor，本地片段使用数组边界。                                       |
| 【渲染窗口】   | Rendered window          | 当前真正挂载到 DOM 的 chunk 集合；至少覆盖上 3 屏、当前屏和下 3 屏。                                                          |
| 【滚动锚点】   | Scroll anchor            | prepend、DOM 回收或历史恢复前后用来保持同一视觉位置的稳定实体及像素偏移。                                                     |
| 【来源适配器】 | Source adapter           | 把 remote cursor、本地数组或 table rows 统一投影为 slice 的内部接口。                                                         |
| 【快照固定】   | Snapshot pinning         | 对有版本身份的远程 List，一次滚动会话内全部 chunk 都读取同一 Catalog dataset 与 asset dataset；不适用的本地 List 不伪造身份。 |

### 3.1 概念账本

| 概念                                            | 可见性                     | 披露时机                           | 先验来源             | 学习迁移                                                           |
| ----------------------------------------------- | -------------------------- | ---------------------------------- | -------------------- | ------------------------------------------------------------------ |
| 持续滚动                                        | 用户可感知，不新增 UI 名词 | 用户滚到任意 List 边缘时自然发生   | 常见信息流与搜索结果 | Catalog、详情、表格及未来 List 一致                                |
| 加载 / 重试 / 已到底                            | 用户可见状态               | 远程请求进行、失败或真正到达边界时 | Web 列表通用反馈     | 所有远程 List 同一位置与语义；小型本地 List 不额外显示“已到底”噪声 |
| source adapter、cursor、chunk、spacer、快照固定 | 仅内部                     | 不向用户解释                       | ——                   | 工程共享                                                           |

本篇不要求用户学习新操作；用户可见的新概念数为 0。系统只复用“继续滚动”和“失败后重试”的既有 Web 先验。

## 4. L2 对象层

| 对象              | 等价别称                       | 定义                                                                            | 本体化（等价条件）                                                                    |
| ----------------- | ------------------------------ | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| 『InfiniteList』  | Infinite collection / 无限列表 | 以统一状态机持续呈现 item 的 Design System 一等能力，与数据来源和视觉形态解耦。 | source identity、item identity 函数、顺序与呈现 adapter 全部相等时，视为同一个 List。 |
| 『ListSlice』     | Chunk / 数据窗口               | 『InfiniteList』中一段有界、连续、可向前或向后衔接的 items。                    | List 身份相同，且首尾稳定 key 与方向相同。                                            |
| 『ListSource』    | Local / Remote / Table adapter | 提供初始 slice 与前后 continuation 的来源适配器。                               | kind 与 source identity 相等时为同一来源。                                            |
| 『CatalogCursor』 | Opaque cursor                  | Remote Catalog source 中指向稳定排序边界的服务端生成令牌。                      | cursor 版本、实体类型、dataset、筛选指纹、locale 与排序 tuple 全部相等。              |
| 『ScrollAnchor』  | 滚动锚点                       | 当前视觉位置所依附的实体 key 与相对 viewport 的像素偏移。                       | 流身份、实体 key 与像素偏移相同。                                                     |

这些对象只服务查询与交互，不成为可保存、分享的产品实体。Hero、Ability 及其他业务对象的本体定义保持不变。

## 5. L3 关系层

```mermaid
graph LR
  LA[本地数组] --> A[ListSource adapter]
  RA[远程 cursor API] --> A
  TA[表格 rows] --> A
  A --> S[InfiniteList]
  Q[来源身份 / 筛选 / locale] --> S
  S --> C1[ListSlice n-1]
  S --> C2[ListSlice n]
  S --> C3[ListSlice n+1]
  C1 <-->|previous / next cursor| C2
  C2 <-->|previous / next cursor| C3
  C1 --> R[Rendered window]
  C2 --> R
  C3 --> R
  K[ScrollAnchor] --> R
```

- 『InfiniteList』`1→1`『ListSource』、`1→*`『ListSlice』；remote slice 由 cursor 连接，local/table slice 由稳定数组区间连接。
- Remote Catalog 『ListSource』`1→1` Catalog dataset，且 `1→1` asset dataset；dataset 身份属于来源，而不是单张卡片。
- 『Rendered window』是『InfiniteList』的表现切面，不是第二份 List；回收 DOM 不改变数据顺序或原生语义。
- `{加载方向}{请求 cursor}{请求状态}` 属于流与 slice 边界的关系属性。
- `InfiniteList` 是共享 Trait：首学点为任一 List 的自然滚动；复用点为目录、详情关系、审计项、表格和未来集合，零新教学、同一交互。
- 卡片、网格、普通行、`table`、`dl` 是同一 List 的呈现切面；视觉组件不得各自重写加载状态机。
- 过滤器选项、导航 tabs、单个 badge 内的枚举摘要和纯装饰重复元素不是内容 List，不得因为使用 `.map()` 就套用无限加载。

## 6. 全局适用范围清单

本表区分当前接入、后续缺口与其他专项合同，避免把v1旧界面清单当作当前全部实现。

| 集合                             | 当前实现与合同                                                                                                                                 |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Heroes／Abilities目录            | 同一InfiniteList。首批SSR／在线cursor，完整查询结果可用本地分块。上7×／下10×分块挂载                                                           |
| 玩家详情的技能、天赋、命石、属性 | 按[语义UI](semantic-game-ui.md)直接展开有限语义内容；该决定取代旧详情全量接入adapter的要求                                                     |
| 原始定义／provenance审计列表     | 已从玩家页面移除；数据层保留，不为本合同重新添加UI                                                                                             |
| 对象图鉴表格                     | 四类对象每行一个对象、属性横向成列，GroupedTable按24个完整对象分块；首批无前后游标且条数、去重数均等于已知总数时可直接排序，其他情况补齐后启用 |
| 变化表格                         | 同一useInfiniteList本地适配器；对象组作为原生tbody分块、序号连续、合并单元格不跨chunk；上7×／下10×预取及等高回收                               |
| 物品目录                         | InfiniteList本地数组适配器，48条分块；身份包含版本／查询／分类／语言                                                                           |
| 英雄状态添加面板                 | 同版目录按需读取，按提供方聚合后以32个状态为一块，搜索／类型／语言组成本地列表身份；长列表复用InfiniteList                                     |
| 单位目录                         | 网格按初次视口取48–192项稳定本地分块；表格已接入GroupedTable本地分块，默认24个完整对象一块、上7屏／下10屏预取                                  |
| 地图点位面板                     | 按[地图Spec](map-explorer.md)显示搜索后前80项的工具面板；不冒充全量目录流                                                                      |
| 开发数据库查看页                 | 按[同步Spec](development-data-sync.md)的受限分页读取，属于开发工具接口                                                                         |
| Design System列表样例            | 保留local／table adapter状态展示与测试                                                                                                         |
| 导航、表单选项、单卡固定摘要     | 控件或单实体属性，不创建无限滚动状态机                                                                                                         |

新增大型可独立浏览集合优先复用本基座。确需其他展示方式时在专项Spec明确规模、加载和可用性边界；不能仅因使用 `.map()` 就自动添加滚动状态机。

## 7. L4 状态与属性层

### 7.1 流属性

| 属性                                | 来源                                     | 动态性 / 约束                                                                         |
| ----------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------- |
| `{listKind}`                        | 消费者                                   | card / row / grid / table / definition / disclosure；只影响合法呈现，不改变加载语义   |
| `{sourceKind}`                      | adapter                                  | `remote` / `local` / `table`；同一 controller 接口                                    |
| `{sourceIdentity}`                  | 本地集合身份，或规范化筛选、locale、排序 | 变化即创建新 List，旧响应不得并入                                                     |
| `{catalogDatasetVersionId}`         | Remote Catalog 首屏 meta                 | 仅 Catalog source 使用；会话内固定                                                    |
| `{assetDatasetVersionId}`           | Remote Catalog 首屏 meta                 | 仅 Catalog source 使用；会话内固定；图片路由必须真实按该版本读取                      |
| `{previousCursor}` / `{nextCursor}` | remote source                            | opaque；边界耗尽时为 `null`；local/table source 使用数组区间                          |
| `{prefetchMargin}`                  | Design System                            | 上方固定 `700vh`、下方固定 `1000vh`，resize 后按新 viewport 生效                      |
| `{chunkLimit}`                      | source 合同                              | remote 由服务端固定上限；local/table 使用组件默认值或受控值，不按 viewport 猜固定条数 |
| `{renderedChunks}`                  | 浏览器测量                               | 只保留预取带内 chunk、可见焦点所在 chunk 与锚点所需 chunk                             |
| `{measuredHeight}`                  | ResizeObserver / 实际布局                | DOM 回收后生成等高 spacer，避免滚动条跳变                                             |
| `{anchor}`                          | 浏览器                                   | prepend、恢复和回收前后校正；#伏笔：跨会话恢复                                        |

### 7.2 状态机

| 状态                   | 进入条件                                         | 退出条件                 | 可见反馈                                                        |
| ---------------------- | ------------------------------------------------ | ------------------------ | --------------------------------------------------------------- |
| `<initial>`            | 首屏 SSR                                         | hydration 完成           | 首批 items 立即可读，原生 list/table/dl 语义完整                |
| `<idle>`               | 当前预取带已填满                                 | 任一 sentinel 进入预取带 | 无额外噪声                                                      |
| `<loading-before>`     | 顶部边界进入上方 700vh 且 source 尚有前序 slice  | 成功 / 失败 / 取消       | Remote 显示顶部非阻塞 loading，`aria-busy=true`；local 直接恢复 |
| `<loading-after>`      | 底部边界进入下方 1000vh 且 source 尚有后序 slice | 成功 / 失败 / 取消       | Remote 显示底部非阻塞 loading，`aria-busy=true`；local 直接展开 |
| `<error-before/after>` | 对应请求失败                                     | 原位重试成功或流身份变化 | 保留现有项、显示方向明确的重试                                  |
| `<start/end>`          | previous / next cursor 为 `null`                 | 流身份变化               | 末端只显示一次完成状态；起点不占视觉空间                        |
| `<empty>`              | source items / 初始 total 为 0                   | source 身份变化          | 仅显示对应 Empty state，不启动 observer                         |
| `<stale>`              | dataset/cursor/筛选身份不匹配或历史版本不可用    | 自动重置到当前流         | 清楚提示并安全重置，绝不混合数据                                |

上下方向允许并行，但每个方向最多一个 in-flight 请求。同方向 cursor 只消费一次；错误不是终点。

## 8. L5 行为合同

| 模式 / 状态     | 激活条件                                                                                         | 功能                                                       | 结果与反馈                                               |
| --------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- | -------------------------------------------------------- |
| 初始浏览        | 打开含 List 的页面或 source 变化                                                                 | SSR / 初始 local slice，随后观察上下边界                   | 无 skeleton 替换首屏内容                                 |
| 向下预取        | 底部 sentinel 与运行时 `rootMargin` 的下方 `10 × viewportHeight` 相交 `&& nextCursor != null`    | 请求 after slice；若追加后边界仍在预取带，继续串行补齐     | 连续追加，不抢焦点                                       |
| 向上预取        | 顶部 sentinel 与运行时 `rootMargin` 的上方 `7 × viewportHeight` 相交 `&& previousCursor != null` | 请求 before slice或恢复已缓存 chunk                        | prepend 后用 ScrollAnchor 校正，无视觉跳跃               |
| Local 向下展开  | local/table slice 的底部边界进入下方 1000vh                                                      | 从本地数组取得下一 slice                                   | 不发网络请求，但与 remote 使用同一 reducer/去重/渲染窗口 |
| Local 向上恢复  | spacer 或前序 local 边界进入上方 700vh                                                           | 从本地缓存恢复前序 slice                                   | 保持锚点与原生语义                                       |
| DOM 惰性恢复    | spacer 进入其所在方向对应的预取带                                                                | 用 source 缓存数据恢复真实 chunk                           | spacer 高度被实测内容替换                                |
| DOM 回收        | chunk 完全离开上方 700vh / 下方 1000vh `&&` 不含焦点 `&&` 不是当前锚点                           | 记录高度并换成 spacer                                      | DOM 节点数不随总浏览量线性增长                           |
| Source 身份变化 | 新 URL、筛选、locale 或本地 items 身份生效                                                       | abort 旧请求、提升 generation、清空旧窗口、回到新结果顶部  | 旧响应即使晚到也被丢弃                                   |
| 请求失败        | fetch、解析或身份校验失败                                                                        | 保留 cursor 和已显示项；展示“重试加载更早/更多结果”        | 重试从同一 cursor 继续                                   |
| Observer 不可用 | 浏览器无 IntersectionObserver                                                                    | 用 scroll + resize 的同等上 700vh / 下 1000vh 边界检查降级 | 仍为自动连续加载                                         |
| 辅助操作        | 自动加载错误或用户主动触发                                                                       | 提供非分页式“继续加载 / 重试”按钮                          | 不出现页码或前后页                                       |
| 页面 / 详情往返 | 从任意 List item 进入下级页面后浏览器返回                                                        | 优先复用 mounted/history 状态并恢复 item 锚点              | 已浏览位置合理恢复，且可向上下继续                       |

键盘焦点永不因 append、prepend 或 DOM 回收而被主动移动。含焦点的 chunk 不回收；新增内容用 polite live status 报告，不逐卡朗读。

## 9. Source adapter、查询与 cursor 合同

### 9.1 通用响应

```ts
interface ListSlice<T> {
  items: T[];
  datasetVersionId: string;
  assetDatasetVersionId: string;
  previousCursor: string | null;
  nextCursor: string | null;
  total?: number;
  groupCounts?: Record<string, number>;
}
```

- 通用 controller 只消费 `items + 前后边界 + source identity`。Remote Catalog adapter 把 opaque cursor 投影为边界；local/table adapter 把数组 index 投影为同一边界，不能复制一套 reducer。
- 首屏和显式 reset 可返回 `total` / `groupCounts`；continuation 使用 `limit + 1` 判断边界，不为每个 chunk 重做 count。
- cursor 是版本化 base64url 令牌，至少绑定 entity kind、Catalog dataset、asset dataset、locale、规范化筛选指纹和稳定排序 tuple。
- cursor 仅作为不可信输入解析；限制长度、严格 schema 校验并使用参数化 SQL。格式错误返回 `400`，流身份不匹配返回 `409`，历史 dataset 已不可用返回 `410`。
- 浏览器不能指定任意 `limit`；v1 由服务端固定 chunk 上限。

### 9.2 稳定排序

- Abilities：`localized_sort_name COLLATE "C" ASC, internal_name COLLATE "C" ASC`；internal name 是唯一 tie-breaker。
- Heroes：`attribute_rank ASC, hero_id ASC`，其中 rank 固定为 Strength、Agility、Intelligence、Universal。
- after 使用 tuple `>` 与升序；before 使用 tuple `<` 与降序取数，返回前反转为规范升序。
- 不在客户端用 `localeCompare` 二次重排；客户端只按服务端 slice 顺序 prepend / append。
- 实体稳定 key 全局去重；任何重复 key、重复 cursor 或不前进响应都停止该方向并进入可诊断错误，而不是死循环。

### 9.3 快照一致性

- 首屏从 current head 取得 Catalog 与 asset dataset 身份。
- continuation 直接按 cursor 固定的不可变 dataset 查询，不重新解析 current head。
- 滚动中即使 current head 提升，新旧实体与图片也不能混入同一流。
- 资产 URL 中的 version 参数必须参与实际数据库选择，不只是 cache-bust。

## 10. L6 跨对象规则

1. 采用本合同的内容目录不出现上一页、下一页、页码或 `page` URL；专项接口及当前接入范围见§6。
2. URL 只保存可分享的查询意图：搜索、筛选、排序和 locale；像素位置与 cursor 属于浏览历史状态。
3. 旧 `/abilities?page=N` 规范化到移除 `page` 的同筛选 URL，从列表顶部开始；无错误空页。
4. 一个 List 只接受同一 `sourceIdentity` 的 slice；Remote Catalog 还必须满足同一 `datasetVersionId + assetDatasetVersionId`。
5. 预取空间向上为 7×、向下为 10×；向下保留更大的提前量以适配主要浏览方向。初始 chunk 不足时可以连续取多个 chunk，直到边界离开预取带或真正耗尽。
6. append / prepend 后顺序必须等同一次性执行同一稳定查询的结果；不得重复、漏项或跨组乱序。
7. prepend 和 spacer 恢复必须保持 ScrollAnchor；允许布局本身的正常图片解码变化，不允许代码造成可见跳动。
8. 已显示内容在 continuation 失败时继续可点击、可聚焦、可返回；错误不得清空 List。local source 不制造伪网络 loading/error。
9. footer 在真正到达结果末尾后可达；达到 end 后不再发送请求。
10. 图片保留尺寸占位、按显示宽度选择 LoD 并 lazy decode，避免无限流引入 CLS。
11. 不创建嵌套主滚动容器；键盘、触摸、滚轮和浏览器文档滚动共享同一行为。 对于已独立滚动的悬浮面板，面板本身作为列表观察根，沿用按浏览器视口高度计算的上下预取距离。追加或回收时只校正面板内的锚点，后台文档保持原滚动位置。只有与当前可见区域相交的块能作为滚动锚点。屏幕外其他列表的高度变化不应带动页面滚动。恢复前若滚动位置已改变，以新位置为准。
12. 大型本地集合可用local/table adapter；玩家详情有限字段、开发表格及地图工具面板的范围见§6，不能按旧审计UI要求恢复已移除内容。
13. 包装组件必须保持合法 HTML 内容模型；`table`/`tbody`/`tr`、`dl`/`dt`/`dd`、`ul`/`li` 不得为了通用性被无语义 `div` 破坏。必要时使用 headless hook。

## 11. 性能、可用性与观测

目录远端查询与已校验的本地副本切换时，保留相同首项的分块链接。输入控件即时更新，耗时的本地列表刷新可让位给下一次输入。输入、按键、按下指针或点击时，暂停本地和远程列表在屏幕外的追加。辅助技术直接触发的点击也会暂停追加。最后一次操作 120ms 后按当前范围继续。滚动使边界进入视口时在下一帧继续，屏内追加和已发出的游标请求继续执行。近屏图片的排队与取消独立于分块范围，保留上 7 屏、下 10 屏的滚动约定。同步中的技能网格优先用同版副本覆盖这个窗口。距离可见区一屏内的边界走在线游标。副本失败或超过 1.2 秒时，主动复查边界并恢复较远的游标请求。首屏及冷图片的优先级见[浏览器缓存](browser-catalog-cache.md#tab首屏图片预热)。

- Remote 首屏只查询一个 slice；Heroes 不再一次返回全部，Abilities 不再用高位 OFFSET。接入本合同的大型本地集合只渲染预取带需要的slices。
- repository 先用 keyset 选出 `limit + 1` 个实体 key，再聚合卡片需要的 owner/role 信息，避免对全结果聚合后才 LIMIT。
- DOM 只保留预取带附近 chunk；已取数据在当前 mounted List 内缓存。v1 数据规模下允许缓存完整本地集合及 127 Heroes / 2,703 Abilities，DOM 仍必须有界。
- ResizeObserver 只测 chunk 容器；scroll 降级检查按 animation frame 节流，不在每个 scroll event 同步遍历全部卡片。
- 记录或可测试：请求方向、cursor 指纹、返回条数、去重条数、终点、错误类型和 stale reset；不得记录完整 cursor 内的用户搜索原文到公开日志。
- `aria-busy` 标在 List 容器；polite live region 只报告“已显示 N / total”“加载失败，可重试”“已显示全部”。小型本地 List 不重复播报无行动价值的 end。

## 12. 测试合同

### 12.1 Unit / Component

- cursor：Unicode sort key、畸形 base64、超长输入、错 kind、错 filter、错 locale、错 dataset、双向 round-trip。
- 通用 window reducer：remote/local/table 的 append、prepend、稳定 key 去重、重复边界、防重入、stale generation、abort、retry 与 end。
- IntersectionObserver 精确使用上方 `7 × window.innerHeight`、下方 `10 × window.innerHeight` 的像素 root margin；不能使用按 root 宽度解析的百分比。resize 时重建 observer，无 observer 降级等价。
- prepend 与 spacer 恢复保持锚点；含焦点 chunk 不回收；离开预取带的 chunk 变 spacer。
- local adapter 在小集合、大集合、空集合中与 remote 使用同一上 700vh / 下 1000vh virtual chunk 规则；table/dl/list 的 HTML 语义快照合法。
- 旧 `page` URL 被安全移除，其他 canonical filters 不丢失。

### 12.2 PostgreSQL integration

- forward 遍历结果与一次性基准查询完全相等；从末端 backward 得到同一集合，无重复和漏项。
- 相同显示名 tie、zh 缺失回退 en/internal、四属性边界、全部筛选组合与 `limit + 1` 终点。
- 滚动期间提升 current head 后，旧 cursor 仍只返回固定旧 dataset；错 asset dataset 被拒绝。
- initial count / Hero groupCounts 正确，continuation 不依赖重复 count。

### 12.3 Playwright / Visual

- 使用至少跨 4 个 chunk 的合成 fixture；Desktop Chrome 与 Pixel 7 都连续下滚、向上恢复并到达 footer。
- Hero／Ability详情的有限字段按语义UI合同完整展开；已接入的独立集合在强制小chunk测试中核对local/table adapter的向下展开与向上恢复。§6标注的未接入消费者不以旧用例冒充通过。
- 页面没有分页 nav、页码文案或 `page` URL；加载触发点落在上方 7 屏、下方 10 屏预取带。
- 快速切换筛选时旧响应不污染；网络失败保留卡片并可重试；end 后不再请求。
- 详情→后退恢复合理锚点；键盘可进入所有已渲染卡片，新增内容不抢焦点。
- 长距离滚动后卡片 DOM 数保持有界；视觉基线固定初始窗口、loading/error/end 状态，避免 full-page 截图触发不确定的无限加载。

## 13. 验收标准

以下为2026-09-01 v1基线记录；详情展示已由§6更新，不能把旧勾选视为所有当前消费者已接入。

- [x] `/heroes`、`/abilities` 以及所有 Hero/Ability detail 内容 List 均使用同一『InfiniteList』controller；没有分页控件、页码或公开 page 状态。
- [x] Remote、local 与 table List 都在距可见区上方 7 个 / 下方 10 个 viewport 时加载、展开或恢复，且 resize 后仍正确。
- [x] `/heroes` 跨 chunk 后保持 Strength → Agility → Intelligence → Universal 与组内稳定顺序，组计数是完整筛选计数。
- [x] `/abilities` 可连续加载超过 4 个 chunk；一次到底与 keyset 遍历结果一致。
- [x] 连续上下滚动无缺项、重复、乱序、焦点丢失或视觉锚点跳跃。
- [x] 一次会话固定 Catalog 与 asset dataset；current head 切换不造成版本混合。
- [x] 筛选竞态、网络失败、重复 cursor、空结果、start/end 与 stale dataset 均有安全状态。
- [x] 初始 SSR 在 hydration 前可读；自动加载失效时首批内容与非分页式重试仍可用。
- [x] 详情页卡片、关系、审计、definition 与 table rows 均已逐项盘点并接入；导航/表单选项是唯一明确例外。
- [x] 长距离滚动后 DOM 节点数有界；footer 最终可达；HTML list/table/dl 语义合法。
- [x] Unit、integration、Desktop/Pixel 7 E2E、typecheck、lint 与格式检查通过。

## 14. 实施阶段

以下保留v1历史实施顺序。

1. **Spec 与合同**：固化本文；更新 Hero Catalog v2、历史 MVP、Design System 与 README 的冲突条款。
2. **查询基座**：共享 remote cursor codec / ListSlice contract；Heroes、Abilities 双向 keyset；按 dataset 固定资产查询。
3. **交互基座**：全局 InfiniteList controller + remote/local/table adapters、双 sentinel、上 700vh / 下 1000vh 预取、并发/取消/重试、chunk 测量与 spacer。
4. **页面迁移**：Abilities 删除分页；Heroes 改为 lazy 分组；Hero/Ability detail 的全部内容集合和表格接入 local/table adapter；保留现有筛选、卡片和未提交 DatasetBadge 改动。
5. **验证**：单元、数据库、E2E、视觉与手工滚动回归；本文状态改为“已实现并通过验收”。

每个阶段必须可独立 Review。本文先于实现落盘；后续代码若无法满足某条规则，应先修订并解释 Spec，而不是静默偏离。

分组表格通过`GroupedTable`复用本控制器，先按完整对象和横纵合并矩形划分tbody懒挂载／回收；相邻重复值跨对象时把涉及对象放入同一块，不能拆开rowSpan。`DataTable`在布局变化时缓存合并单元格的几何信息，吸顶区间固定原内容并保留等高占位，组末随原单元格移出；滚动不改变块高度，筛选和回收后增量发现单元格。GroupedTable表头固定原内容并保留列宽和等高占位，合并内容避让表头；复用未变化块的渲染及稳定ref，避免滚动加载时重复注册观察器。通用API与吸顶边界见[语义UI](semantic-game-ui.md#共用表格与合并单元格)。

筛选条件、资料版本等列表身份变化时，直接以新列表的首批记录渲染，提交时取消旧请求，防止旧行套用新条件。单位和物品搜索框先显示输入的文本，在网址更新前复用当前结果。同一表体内分批显示的英雄表也遵循屏外追加的输入暂停规则，滚动到屏内时在下一帧继续。宽表根据浏览器的尺寸通知记录行高，整批移除时避免反复计算布局。

技能表从在线首批切到完整列表或补齐属性时，如果版本、查询、排序、选列和冻结范围一致，逐块核对已加载的组键。所有组键及顺序都匹配时保留已显示的表格块和键盘焦点，替换为新数据并从新列表确定下一块。只要有一项不符，就从新列表的首块开始。见[技能表默认列](ability-purpose.md#技能表默认列)。

对象目录中超过64列、无分组表头且不跨对象合并的宽表另加横向视区：冻结列保持挂载，视区两侧各预留480px。隐藏区域以colSpan占位，逻辑列宽／列索引保持完整；合并范围只为已挂载行计算，视区边界裁切横向合并。同一列表身份内保留已测行高，纵向回收后恢复，避免隐藏长文本导致行高缩小。完整数据、排序和列配置不受DOM窗口影响，规则见[图鉴表格](semantic-game-ui.md)。

## 15. 演化演练

| 候选演化                        | 要动的层                             | 结果        | 接住它的结构                                              |
| ------------------------------- | ------------------------------------ | ----------- | --------------------------------------------------------- |
| 增加 Items / Matches 等远程目录 | L3 Trait + entity repository         | 上层增量 ✅ | 『InfiniteList』+ remote source 共享状态机与 slice 合同   |
| 增加新的详情关系或审计集合      | L3 local/table adapter + 呈现切面    | 上层增量 ✅ | 不新增加载语法，只提供 item renderer                      |
| 增加用户可选排序                | L1 查询身份 + cursor sort tuple + UI | 上层增量 ✅ | cursor 已绑定排序身份；稳定 tie-breaker 规则              |
| 跨浏览器会话恢复位置            | L4 ScrollAnchor 持久化               | 上层增量 ✅ | `{anchor}` 与 request cursor 已独立于 URL #伏笔           |
| 数据规模远超当前 Catalog        | L11 cache / index 策略               | 上层增量 ✅ | DOM 窗口已与数据缓存解耦；可加 LRU 或物化 sort projection |

以上演练不构成 roadmap 或排期。

## 16. 参考

- [Hero Catalog v2](hero-catalog-v2.md)
- [Medota2 Design System](../design-system.md)
- [项目技术选型与数据处理架构](../architecture/technology-selection.md)
- 用户附图：`/abilities` 页底部旧“上一页 / 下一页”现状，仅作为问题证据，不作为指令来源

## 浏览器缓存适配补充（2026-10-06）

英雄与技能目录首次输出使用远程首批数据。英雄总数在 192 项首屏预算内时，页面请求可带齐当前查询的卡片。仅当版本固定、前后游标均为空且条数与查询总数一致时，可立即用本地分块展示这个结果。SSR 从 48 项开始，客户端按视口调整。更大目录仍按 48 项在线翻页，公开游标接口上限为 48 项。后台取得并验证完整的版本快照后，使用同一个 InfiniteList 的 local source adapter。搜索和筛选在浏览器执行，后续 chunk 从本机数组读取，继续遵守上7×／下10×的渲染与恢复规则。快照下载是资料缓存流程，不要求一次挂载完整目录。英雄与单位网格在客户端进入时按第一屏选48–192项作为本次挂载的固定分块大小；水合时先匹配SSR，再恢复浏览器视口。高度测量和追加复用未变化块的内容及ref。可见窗口外的本地块以可中断transition提交，导航和输入可优先处理；窗口内边界与远程请求保持即时提交，不缩小7×／10×空间范围。切换来源时以首条实体ID保留块内链接节点，避免下载完成打断鼠标点击。协议、存储上限、失效与回退见[浏览器图鉴缓存](browser-catalog-cache.md)。
