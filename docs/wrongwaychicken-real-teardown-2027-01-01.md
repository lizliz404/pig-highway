# Wrong Way Chicken — 真实补齐拆解与 `pig-highway` 对照表 (`2027-01-01`)

> 纠正旧镜像缺陷：2026-12-29 留下的 `/home/liz/dev/game/_system/refs/wrongwaychicken/` 实际是不完整的残缺镜像——`src/world.js`、`src/menu.js`、`src/hen-life.js`、`src/gfx/post.js`、`src/gfx/moments.js` 都是 **10 字节 `"Not found"` 空桩**，`src/eye-water.js` 是 404 HTML 跳转，缺 `src/gfx/models.js`，且 **没有任何实机截图或视频帧**。
> 本次已从 `https://wrongwaychicken.ohscene.com/` 重新补齐全部缺失模块与 3 张官方实机截图，并逐帧肉眼核验。

## 1. 已补齐并核验的真凭实据

- 源码目录：`/home/liz/dev/game/_system/refs/wrongwaychicken/src/`
  - 新补齐：`world.js` (23,389 B)、`menu.js` (10,399 B)、`hen-life.js` (6,133 B)、`gfx/post.js` (4,991 B)、`gfx/moments.js` (6,433 B)、`gfx/models.js` (2,439 B)；已删掉 404 桩 `src/eye-water.js`（真实文件在 `src/gfx/eye-water.js`，3,887 B）。
- 官方实机截图：`/home/liz/dev/game/_system/refs/wrongwaychicken/shots/`
  - `preview.jpg` (138,989 B) — 标题路牌视角
  - `traffic.jpg` (131,816 B) — 贴地迎面车墙 + 穿缝摩托
  - `jump.jpg` (88,942 B) — 起跳飞越水珠车顶 + 双翅张开 + 羽毛飞溅

## 2. 肉眼对照后真正的差距（不再靠猜）

| 维度 | `wrongwaychicken` 真实做法（源码 + 截图） | `pig-highway` 之前 | 本轮已切 | 剩余 P1/P2 |
| --- | --- | --- | --- | --- |
| **机位与距离** | **真·第一人称贴地 `0.30m`**（下蹲 `0.15m`），`z=0`，`FOV 78°–100°`，屏幕底缘仅露精雕喙尖与起跳双翅（`traffic.jpg` / `jump.jpg`） | 默认 3P 拖后 `z=+3.28m / y=1.32m`（再之前甚至 `4.55m / 2.10m`），盯着猪屁股像地铁跑酷 | **局内默认切换为纯净贴地 `1P` 猪鼻高度视角**（`y=0.38m` 站立 / `0.18m` 滑铲，`z=0`，`FOV 80°–94°`），移除丑陋的圆柱/球体占位假鼻子保证视野绝对干净；`V`/设置仍可切回紧贴 `3P`（`z=2.18m / y=0.96m`） | P1：用真实 `pig.glb` 头部/贴图制作精雕 1P 鼻尖与前蹄；滑铲钻挂车底盘加金属擦顶声与压迫感 |
| **车灯光晕** | `world.js` `ne` Points 用 `exp(-r*r*60)*2.2 + 0.1*pow(1-r,3)` 锐利白热核心 + 薄柔光晕；逼近时随机远光闪烁 `3.4×` | `Sprite` 大半径软渐变糊斑（像米黄色大饼，见旧 `storm-mobile-v2.png`） | `createGlareSpriteTexture()` 改为 `256×256` 同款锐核+薄晕曲线 | P1：逼近来车随机闪远光灯（`moments.js` 高光时刻） |
| **路面微细节与后处理** | `AgXToneMapping` + `exposure 1.3`；贴地可见沥青裂缝/颗料与水洼锐利倒影；`gfx/post.js` 6 级双滤波 Bloom + 饱和度 `1.16` + S 曲线 + 胶片颗粒 + 边缘径向速度模糊 + 倒像镜头水滴（`gfx/eye-water.js`） | 高机位掩盖了近景沥青颗粒；缺少径向速度模糊与镜头水滴 | 压到 `0.38m` 后近景沥青法线/裂缝直接拉满 | P1：补径向速度模糊、S 曲线与雨滴糊镜（`eye-water` 透镜倒像） |
| **天空与远景山体** | 深蓝灰暮色云层（并非漆黑死洞）+ 远山双层冷蓝雾剪影 + 远方城市零星暖灯点 + Alpha 裁剪写实树冠剪影（`world.js` `we()`） | 之前 `storm` 太亮像灰白天，收暗后又出现左右两块纯黑纸片三角山 | 已修正 `storm` 线性云层色值 | P1：把纯黑纸片山体换成雾化冷蓝多层山脊 + 远方灯点 + Alpha 树冠 |
| **车流与防作弊** | `EDGE=[1.22, 13.98]` 严格锁在车道内；4 车道汽车 + **车缝穿行摩托** + 变道打灯 + `200km/h` 飙车 + 施工封道 + 横穿列车 | 之前可站 `±6.88~7.04m` 永久躲车，波次稀疏 | 已收紧 `ROAD_HALF_PLAYABLE_X=5.75` 并加单测；加密轮换 5 种波次 + 气浪抖动 | P1：加摩托穿缝、来车打灯变道 |
| **对象池隐患** | 实例矩阵每帧全量重写 | 标题 `seedTitleTraffic()` 设 `rotation.y = Math.PI`，复用未重置导致局内半挂倒开 | 已在 `acquireObstacle()` 强制 `rotation.set(0,0,0)` | — |
