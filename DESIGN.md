---
project: pig-highway
title: "HIGHWAY PIG — Dynamic Visual System & Swappable Weather Packs"
version: 2.0.0
status: active
kernel_doc: ./KERNEL.md
ontology_doc: ./ONTOLOGY.md
architecture: invariant-craft-grammar + swappable-weather-packs + pure-procedural-webgl2
default_weather: twilight
supported_weather:
  - storm
  - twilight
  - sunny
  - fog
camera_modes:
  - title-truck-chase
  - intro-180-orbit
  - gameplay-3p
  - gameplay-1p-snout
typography:
  display: "Inter / Arial Black"
  numeric: "Inter (tabular-nums)"
---

# DESIGN.md — HIGHWAY PIG 动态视觉体系与天气氛围契约

> **核心原则**：不变的是**光影动机、路面可读性、极简 HUD 与物理反馈**；随时可变的是**天气、色温、天空云层、路面干湿度与 3P/1P 视角**。

---

## 1. 不变工艺红线（Invariant Craft Grammar）

1. **迎面危险一眼可读（Readability ≥ 4.5:1）**：无论暴雨黑夜、烈日正午还是浓雾清晨，迎面车灯、锥桶橙反光条、`↓ SLIDE ↓` 琥珀净空条和粉色猪主体必须与路面拉开鲜明亮度/色相层次，绝不允许出现路面高光过曝吞噬主角或障碍。
2. **≥ 65% 干净视觉呼吸感**：顶部仅一条纤细磨砂药丸 HUD（`METERS` / `WEIGHT` / `CLOSE`），左上仅一枚重量阶梯徽章，右下仅视角/天气/静音小按钮。任何录屏截帧都可直接发 X。
3. **物理自洽的光源动机（Motivated Lighting）**：
   - 天空半球光 + 主方向光 + `PMREMGenerator` IBL + `FogExp2` 与当前天气严格同源；
   - 湿路（`storm` / `twilight`）呈现真实半分辨率平面反射 + fBM 水洼 + 纵向拉丝 GGX 车灯高光；
   - 干路（`sunny`）降低水洼镜面，转为锐利硬阴影、沥青颗粒燥点与烈日热浪高光；
   - 浓雾（`fog`）抬高指数雾密度，让迎面车灯与黄色雾灯从灰白晨雾里破雾而出。
4. **触感与重量反馈（Tactile Juice）**：尾门火花 + 顿帧、落地水花环 / 扬尘、擦肩汽笛多普勒 + 微震屏、瘦身里程碑粉色汗滴喷射与红头带彩蛋。

---

## 2. 可切换天气与氛围包（Swappable Weather Packs · `src/world/weather.ts`）

每局游戏启动时随机抽取一种天气（也支持标题/结束画面按 **`W`** 或点击右下角 **`WX`** 按钮实时轮换）：

| 天气 ID | 气质与情绪 | 天空与光照 | 路面光学特性 | 粒子与特殊事件 |
| --- | --- | --- | --- | --- |
| **`storm`** | 狂风暴雨夜高速 | 深蓝黑风暴云，冷青环境光，弱太阳角 | 极高湿润度（`wetness: 0.96`），深邃镜面水洼 + 强拉丝车灯 | 高密度强斜风雨丝、横风吹拂水雾/碎屑、偶发远处**闪电瞬曝** |
| **`twilight`** | 湿漉黄昏暮色（标志风格） | 暖橙余晖地平线撞上紫灰风暴云 | 高湿润度（`wetness: 0.78`），琥珀与霓虹招牌清晰倒映 | 中等雨丝、水洼细微雨滴涟漪、温暖钠灯池 |
| **`sunny`** | 烈日晴空正午 | 澄澈高饱和蓝天 + 蓬松积云，强烈硬阴影 | 干燥粗糙柏油（`wetness: 0.04`），无水洼镜面，耀眼日照反光 | 无雨丝，浮游阳光尘埃/花粉、干地扬尘与热浪微闪烁 |
| **`fog`** | 浓雾破晓清晨 | 灰青冷暖交界晨雾，极低可见度 | 微潮露水路面（`wetness: 0.38`），柔和漫反射 | 极浓 `FogExp2` 雾墙、低速漂浮雾团、车灯与雾灯远距眩光 |

---

## 3. 镜头语言与 180° 无缝转场（Camera Modes）

| 模式 | 空间站位 | 叙事功能 |
| --- | --- | --- |
| **`title-truck-chase`** | 位于运猪卡车尾保险杠后方（`-Z`），望向 `+Z` | 展现栅栏车、`OINK 140` 牌照、探头肥猪与正上方 `HIGHWAY PIG` 绿色高速路牌 |
| **`intro-180-orbit`** | 绕猪做 **0° → 180°** 平滑半圆环绕甩镜（经右侧剪影特写） | 亲眼见证猪从卡车摔出、滑行转身，镜头绕到屁股后直接揭示迎面车流，**0 黑屏 0 切镜** |
| **`gameplay-3p`** | 紧跟猪屁股后方（`+Z`），望向 `-Z` 迎面车流 | 完整呈现肥→瘦实时形变、红头带、摆尾节奏、滑铲与路面反光；FOV 随 leanness 动态拉宽 |
| **`gameplay-1p-snout`** | `V` 键切换至猪鼻尖第一人称低机位 | 屏幕底部晃动的粉红猪鼻孔 + 迎面扑来的巨型货车远光压迫感 |

---

## 4. 美术与代码分层矩阵

- **纯代码程序化几何与材质**：运猪车、高底盘半挂（含竖向铝筋、挡风玻璃遮阳罩、琥珀示宽灯）、轿车、厢货、锥桶、护栏、路灯、龙门架、多层松树与远山、140→52 kg 动态形变主角猪。
- **程序化 Canvas 纹理外皮**（`src/view/textures.ts`）：高速绿牌、黄牌、`PORK CHOPS NEXT EXIT` 等搞笑广告牌、警示斜纹、木栅栏纹、车牌、水花软点与涟漪环。
- **可控 Bloom 与色彩空间契约**：`ACESFilmicToneMapping` / `AgXToneMapping`，低阈值白雾禁用；所有传入自定义 GLSL Shader 的颜色统一通过 `THREE.Color` 自动转换至线性空间，严禁把 sRGB 字节直喂线性片元着色器导致灰白洗屏。

---

## 5. 可切换双美术风格（`STYLE: REAL` ↔ `STYLE: COMIC` · `T` 键）

与兄弟项目 `Sizzle` 同款架构：两套美术外皮共享同一套 `src/sim/weightEngine.ts` 物理引擎、`src/game.ts` 状态机和 CC0 `.glb` 骨骼/车辆模型，通过 `src/world/style.ts` 缓存并实时切换（零重载、零 GPU 内存泄漏，持久化于 `localStorage['pig-highway-style']`）：

| 风格 | 默认 | 渲染与材质 | 天空与路面 | UI 与特效 |
| --- | :---: | --- | --- | --- |
| **`REAL`** | ✅ | CC0 GLB + Poly Haven PBR + HDRI PMREM IBL + `AgXToneMapping` | 7 阶域扭曲体积云 + 6-tap 各向异性湿路反射与干胎痕 | 扁平写实高速路牌与克制水花/火花 |
| **`COMIC`** | 可选 | *The Witness* 手绘油画感 3 段赛璐璐 Toon + 旋转 Ben-Day 网点 + 骨骼绑定反面法线描边 + 霓虹品红/酸黄/青色高张力对撞 | 阶梯渐变漫画天空 + 复古条纹太阳/3D 积云 + 闪电折线 + 赛璐璐路面 | `NoToneMapping`、140–200ms 2D 冲击帧（色差撕裂 + 海报化 + FOV 冲击）、倾斜漫画字体、硬阴影、速度线与霓虹拟声爆发（`BOOM!` / `SKRRR!` / `OINK!` / `CLOSE!` / `UNDER IT!` / `SPLAT!`） |

**触发方式**：标题右下角与暂停面板无文字 SVG 双图标切换按钮（`40×40px` 桌面 / `48×48px` 触控，对齐 `Sizzle` `ICON_ART_PBR` 球体 ↔ `ICON_ART_CEL` 星芒图标，无 `STYLE:` 文字前缀；移动端 Active Run 自动隐藏以保持 `≥ 85%` 视野），或任意阶段按 **`T`** 键即时切换。
