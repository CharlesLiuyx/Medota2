# Sloppy 地图来源

公开可选来源：[sikleq/Sloppy](https://github.com/sikleq/Sloppy)，不属于 Medota2。7.41 系列审阅固定提交 `38fb8ef1d16c99c141d0630e5227110fd082b364`，仅下载所选补丁所需的6个文件，原始资产保存在忽略目录。

## 7.42a-v3 候选

[固定提交](https://github.com/sikleq/Sloppy/tree/65130868bb4ce54d9403c5adcbab7e25219db271)包含同一补丁的多个修订。[本次导入](../work/7.42a-update.md)指定 7.42a-v3。按完整修订核对 patch_maps.json、renders.json 和文件名。点位文件仅给出 maps 下以 SHA-1 命名的 VPK，须与该修订索引中的 `a27d1c91d239697784110b09891d354fb764bfd2` 一致。depot 373301 的 manifest `5728774557638329713` 由索引提供。客户端未知，证据级别为来源标注。

[7028 的 depot 373301 清单](https://github.com/SteamDatabase/GameTracking-Dota2/blob/62688d536bdc3e2541998c9ed3feda5ecc447c65/manifests/manifest_373301.txt)记录 manifest `1820998906826197830`，其中 `game/dota/maps/dota.vpk` 的 SHA-1 与该地图修订一致。两份 manifest 编号不同。可据此复核地图内容身份，社区渲染和点位仍保留自己的来源等级。

共 2607 个静态点、28 个营地和 4096 像素 SFM 渲染图。另有 25 个路径或区域对象，经形状校验后计入跳过数，原始数据随包保留。渲染图 SHA-256 为 `6599511e076233f0cbeb4f87122a6a9dea288d3fbdb2edb7516b86899c83ec1c`。

## 已核对的 7.41e

- `data/map/patch_maps.json` 的7.41e条目：地图VPK SHA-1 `f049eadfa145a180f68ebe1f55da4ace8298bdc7`，Steam depot373301／manifest `8405633108885859992`。
- `data/map/mapdata_741e.json` 内嵌source声明与上述补丁、哈希、manifest一致；逐类记录数与counts一致。
- `data/map/renders.json` 将该补丁的 `icons/maps/map_7.41e.webp` 标注为自身SFM渲染，原始4096×4096、4,167,878字节；导入保留原字节，不放大、不重采样。
- `data/terrain_map_meta.json` 是渲染图专用裁剪变换。不能套用原生overview的±9472坐标。
- 来源脚本 `scripts/gen/extract_map_entities.py` 说明实体由Source2Viewer读取VPK，合并非destruction层；营地边界来自trigger volume hull。此说明是来源的提取记录，Medota2未在本机独立重跑VPK提取。

因此版本可信级别为 **source-declared（来源标注）**。本机没有该VPK，未校验其真实SHA-1或Steam manifest归属。客户端构建号缺失，存为null，不能把当前图鉴6918写入地图。7.41、7.41e、7.41f分别识别；不存在自动改用最新补丁或临近版本的回退。

2026-10-06 补充核对：Windows 6944 安装的地图 SHA-1 与同一固定索引中的 **7.41f** 条目相同；这不验证也不升级现有 7.41e 数据的证据级别。本机安装记录的 depot manifest 与索引中 7.41f 的 manifest 不同，保留两者及各自证据含义，详见 [本机地图调研](local-dota-map.md)。本次另外审阅同一固定提交的 `gridnav.py`、`heightmap.py` 和渲染脚本，仅作独立适配的参考；导航／高度现由Medota2独立读取本机GNV／VHCG接入7.41f，保持社区解码、未引擎验证的标注。

## 适配边界

独立适配器 `src/importers/dota-map/sloppy.ts` 映射为map-v1，记录2585个静态点位与28个营地边界。来源没有Z和队伍字段，保留未知，不按坐标象限猜阵营；label表达塔级、兵营类型、野怪等级。缺失键／不一致计数／版本冲突失败；未知类和属性保留。早期公开适配器不导入来源的高度／导航／视野产物；本机多层原生适配器另行提供7.41f的导航与高度栅格，不能反向赋给7.41e。

## 许可

固定快照LICENSE为MIT，保留于本地source目录；界面显示来源链接与署名。其地图包含Valve游戏资源，仓库MIT不能自动解释为Valve资源的再分发授权。本轮仅按用户请求下载至本机、提供本机预览，没有把资产纳入Git或部署；公开发布前须单独审阅游戏资源许可。

## 重现

见 [地图 Spec](../specs/map-explorer.md)。导入固定commit而非master，每个下载文件记录SHA-256；输出独立目录并原子rename，禁止覆盖现有版本。

7.41f参考包也已按同一固定commit导入；原始4096px图片SHA-256为`3c92e274fc882d5b87fc89332d2390d25f0dc966d3bbd61e28ea76b5d0b8361b`，本机原生Dataset的底图及参考证据来自该包。独立记录render_source和native_source，避免混淆生成者与数据来源。

## 四版地图补充来源

[图层锁](../../src/data/map/public-layers.v1.json)固定 Sloppy 的 [65130868](https://github.com/sikleq/Sloppy/tree/65130868bb4ce54d9403c5adcbab7e25219db271)及各文件 SHA-256。对照 [6993 的清单](https://github.com/SteamDatabase/GameTracking-Dota2/blob/bf272ddd7c8d5df981183a273101476672ff4cc5/manifests/manifest_373301.txt)和 [7028 的清单](https://github.com/SteamDatabase/GameTracking-Dota2/blob/62688d536bdc3e2541998c9ed3feda5ecc447c65/manifests/manifest_373301.txt)，地图 SHA-1 分别匹配 7.42-v3 和 7.42a-v3。7.41e 使用同哈希更新点位源。7.41f 已有原生地形，只按原始 revision 叠加几何资料，保持图标绑定。

GNV 解压后为 320 × 328，格边长 64。高度源为 640 × 656 的单通道 16 位 PNG，最上行为北侧，0 表示缺样，其余减 1024。西南首节点在 (-10240, -10752)，间距 32，栅格边界向西南各扩半格。在 6944 上，GNV 字节相同，按节点对齐的 419840 个高度样本均在原生值四舍五入误差内。其他版本仍需同版实测。七层高度、禁插眼图和地形变化表保留作核对。公开数据按来源条款留在本机，转交前审查再分发许可。

[营地组合表](https://github.com/sikleq/Sloppy/blob/65130868bb4ce54d9403c5adcbab7e25219db271/data/rules/camp_table.json)按营地等级和从 1 起的组合序号匹配。7.42 使用构建 6989 的表，7.42a 使用 6999 的表。悬赏、升级、中文名和拉野提示取各 Catalog 固定提交。组合、强制刷新限制和时间推演按估算展示。7.41e 无匹配表，保留缺项。
