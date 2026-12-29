# ONTOLOGY.md

`HIGHWAY PIG`（掉猪高速路）的领域模型、物理引擎边界与模块契约。核心立意见 [KERNEL.md](./KERNEL.md)；视觉与天气体系见 [DESIGN.md](./DESIGN.md)；开发规范与验证命令见 [AGENTS.md](./AGENTS.md)。机制或物理曲线变动时，必须在同一次提交里同步更新本文。

## 一句话

这是一款零外部资产的 3D 公路生存街机：玩家从行进中的运猪卡车摔下，镜头经 **180° 环绕甩镜**切到猪身后直面迎面车流，并由纯 TypeScript 指数体重物理引擎实时驱动 **`140 kg → 52 kg`** 的惯性、跳跃净空、碰撞包络、体形与速度蜕变，在 4 套随机天气中狂奔刷距离与减重纪录。

## 实体与模块边界

- **纯指数体重物理引擎**（[`src/sim/weightEngine.ts`](./src/sim/weightEngine.ts)）— 100% 零 DOM、零 Three.js、零存储依赖。输入当前体重 `weightKg`（`140 → 52`）与已跑米数 `meters`，输出归一化瘦身度 `leanness` 与所有幂函数/指数物理参数（转向刚度/阻尼/惯性/侧倾、3 档跳跃净空、滑铲与站立碰撞箱、前向速度、交通密度倍率、步频倍率）。由 [`src/sim/weightEngine.test.ts`](./src/sim/weightEngine.test.ts) 以 `node --test` 验证单调性与非线性特征。
- **游戏状态机与波次公平生成器**（[`src/game.ts`](./src/game.ts)）— 管理 `title → intro_drop → playing → gameover` 四态、180° 甩镜相位 `orbitAngle`（`0 → π`）与路面滚动方向平滑反转（`-speed` 尾随卡车 → `0` 摔落打滑 → `+speed` 迎面狂奔）、保证必有活路的波次生成、擦肩/钻底盘判定以及 `localStorage` 持久化。
- **天气与大气预设引擎**（[`src/world/weather.ts`](./src/world/weather.ts)）— 定义 `storm`、`twilight`、`sunny`、`fog` 四套完整参数契约（天空色、雾色与密度、太阳/半球光色强、路面干湿度/反光权重、雨量/横风/尘埃/闪电事件）。
- **实时 3D 渲染与光学层**（[`src/world/`](./src/world/) + [`src/view/`](./src/view/)）— `TwilightSky` 动态天空穹顶 + `PMREM` IBL、`WetHighwayRoad` 实时平面反射 + fBM 水洼 + 天气干湿切换、`HighwayParticles` 雨丝/横风尘屑/水花/火花/汗滴、`HeroPig` 实时体形 morphing、`LivestockTruck` 与迎面车流、`TitleHighwaySign` 实景 3D 绿牌。
- **程序化音频引擎**（[`src/audio/sfx.ts`](./src/audio/sfx.ts)）— Web Audio API 实时合成猪哼、尖叫、尾门金属声、水花/扬尘、汽笛多普勒、碰撞、里程碑音效与速度联动底噪。
- **总装配与相机/输入层**（[`src/main.ts`](./src/main.ts)）— Three.js WebGL2、`EffectComposer` + `UnrealBloomPass`、180° 环绕相机插值、键盘/触控滑动输入、极简 HUD 与验证调试钩子 `window.__PIG_DEBUG__`。

```mermaid
flowchart LR
  Input["键盘 / 触控滑动 / W 切天气 / V 切视角"] --> Main["src/main.ts<br/>相机 180° 环绕 + HUD + Bloom"]
  WX["src/world/weather.ts<br/>storm / twilight / sunny / fog"] --> Main
  WX --> Sky["world/sky.ts + PMREM IBL"]
  WX --> Road["world/road.ts<br/>实时平面反射 / 干湿切换"]
  WX --> FX["world/particles.ts<br/>雨 / 横风 / 尘埃 / 闪电"]
  Main --> Game["src/game.ts<br/>四态状态机 + 公平波次"]
  WE["src/sim/weightEngine.ts<br/>纯指数体重物理"] --> Game
  WE --> Pig["src/view/pig.ts<br/>140→52 kg 实时形变"]
  Game --> Traffic["src/world/traffic.ts<br/>运猪车 + 轿车/厢货/高底盘半挂/锥桶"]
  Game --> Audio["src/audio/sfx.ts<br/>WebAudio 程序化拟音"]
  Game --> Store["localStorage 最好纪录"]
  Test["weightEngine.test.ts<br/>node --test"] -.单测断言.-> WE
```

## 物理曲线真相表（现状已实装）

设 `L = clamp((140 - kg) / (140 - 52), 0, 1)`：

| 物理维度 | `140 kg` (`L = 0`) | `100 kg` (`L ≈ 0.45`) | `70 kg` (`L ≈ 0.80`) | `52 kg` (`L = 1`) | 曲线形态 |
| --- | --- | --- | --- | --- | --- |
| **转向刚度 `stiffness`** | `62`（沉重甩尾） | `94` | `158` | `230`（赛车级脆爽） | `pow(L, 1.8)` 指数变脆 |
| **阻尼 `damping`** | `9.2`（大惯性过冲） | `12.6` | `18.6` | `24.8` | `pow(L, 1.45)` |
| **跳跃初速 / 净空档位** | `8.8 m/s`（Tier 1 锥桶） | `10.1 m/s`（Tier 2 低障） | `11.8 m/s`（Tier 3 高跃） | `12.8 m/s`（Tier 3） | 三档离散净空 + 指数抬升 |
| **站立碰撞半宽 `halfW`** | `0.54 m` | `0.41 m` | `0.31 m` | `0.26 m` | `pow(L, 1.25)` 收紧 |
| **基础前向速度** | `18.0 m/s` | `22.6 m/s` | `28.5 m/s` | `33.5 m/s` | `pow(L, 1.35)` + 里程缓升 |
| **步频倍率 `cadence`** | `1.0×` | `1.36×` | `1.78×` | `2.1×` | 线性 + 轻指数加速 |

## 诚实边界：现状 vs 下一前沿

- **已实装**：纯 DOM-free 指数体重物理与单测、180° 运猪车跌落甩镜（含路面方向平滑反转）、4 套随机天气与闪电/横风/尘埃、实时平面反射湿路与干路切换、高底盘半挂滑铲 + 三档跳跃净空。
- **下一前沿（未做）**：可拾取“加速瘦身辣椒/甩肉水洼”小道具、分地区高速牌皮肤包（中文高速路牌 `G15 掉猪注意`）、真实手机端 60fps 触控调优与 WebAudio 雷雨环境音层。
