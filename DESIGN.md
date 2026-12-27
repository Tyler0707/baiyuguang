# 「白与光」前端设计规范（DESIGN.md）

> 本规范结合「白与光」作为**面向白癜风患者与亲友的独立中文公益指南**的产品定位（移动端阅读为主、兼顾临床试验检索与治疗方案对比等信息密集页），融合 **Apple Human Interface Guidelines (HIG)**、**Material Design 3 (M3)** 与 **Fluent 2 / IBM Carbon 4px 间距刻度**，作为全站唯一视觉与交互依据。

---

## 1. 设计体系选型与分工

| 体系 | 在本站负责的维度 | 核心落地原则 |
|---|---|---|
| **Apple HIG** | 留白、视觉层级、触控底线、导航质感 | 宁静克制、主次分明；所有可点击目标 `min-height >= 44px`（紧凑标签除外）；吸顶毛玻璃导航栏与柔和圆角 |
| **Material Design 3** | 响应式断点、状态反馈、对比度 | 按窗口宽度分级（Compact `<600px` / Medium `600–1060px` / Expanded `>1060px`）；正文对比度 `>= 4.5:1`；清晰 hover/focus/active 状态 |
| **Fluent 2 / Carbon** | 4px/8px 严格间距刻度、数据密集视图 | 所有间距与圆角取自固定 Token，禁止随意写 `13px`/`19px`/`27px` 等零散数值；试验表与方案对比使用统一卡片网格与等宽数字 |

---

## 2. Design Tokens（唯一真相源）

所有 CSS 必须优先引用 `style.css` 的 `:root` 变量，禁止在组件内硬编码临时色值、零散间距或随意圆角。

### 2.1 色彩系统（Color Tokens）
- **品牌与强调**：
  - `--ink: #163b32`（主文字、标题深林绿，替代纯黑以减轻阅读疲劳）
  - `--green: #1f6a56`（主交互色、主按钮、激活态）
  - `--green-dark: #144d3e`（Hover / 按下深态）
  - `--accent: #c9722c`（温暖琥珀点缀，用于标点强调、局限提示、陪伴卡片）
  - `--muted: #516a62`（辅助正文与说明文字，白底对比度 > 5.5:1）
- **背景与表面（Surface）**：
  - `--surface: #fffefa`（页面主底色，暖象牙白）
  - `--soft: #f2f5ec`（区块分隔带与页头底色）
  - `--ivory: #f9f9f3`（卡片浅表面）
  - `--rule: #dce5dc` / `--hairline: rgba(22, 59, 50, .09)`（分隔线与细描边）
- **语义状态（Status）**：
  - 招募中 / 成功：`#146841` on `#e2f5ea`
  - 进行中 / 提示：`#935714` on `#fef3db`
  - 含中国中心：`#994919` on `#fbead7`
  - 错误 / 警告：`#b34124` on `#faf0ec`

### 2.2 间距刻度（4px / 8px Spacing Scale）
| Token | 值 | 典型用途 |
|---|---|---|
| `--space-1` | `4px` | 徽章内微距、图标与文字紧邻 |
| `--space-2` | `8px` | 紧凑标签组、输入框内元素、次级按钮间距 |
| `--space-3` | `12px` | 卡片内小节距、筛选栏网格间距、工具按钮间距 |
| `--space-4` | `16px` | 表单项间距、卡片标准内边距（移动端） |
| `--space-5` | `20px` | 桌面端卡片网格间距、常规卡片内边距 |
| `--space-6` | `24px` | 标准区块卡片内边距、页头与正文过渡 |
| `--space-8` | `32px` | 移动端区块上下留白、模块小节距 |
| `--space-12` | `48px` | 桌面端区块上下留白 |
| `--space-16` | `64px` | 首页主内容区呼吸留白 |

### 2.3 字号与排版（Typography Ramp）
- **字体栈**：
  - 衬线标题 `--serif`: `"Songti SC", "STSong", "Noto Serif SC", "SimSun", serif`（禁止使用 `-webkit-text-stroke` 避免 Windows 下发虚）
  - 无衬线正文 `--sans`: `"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif`
- **刻度**：
  - `--text-xs: 12px`（状态徽章、快捷键提示）
  - `--text-sm: 14px`（导航辅助、出处链接、卡片摘要）
  - `--text-base: 16px`（正文基准，行高 `1.8`）
  - `--text-lg: 18px`（手风琴标题、引用正文）
  - `--text-xl: 24px`（二级标题、新闻条目）
  - `--text-2xl: clamp(24px, 2vw, 34px)`（区块标题）
  - `--text-page: clamp(32px, 3.8vw, 48px)`（子页主标题）
  - `--text-hero: clamp(40px, 4vw, 68px)`（首页主标题）
- **数字排版**：所有计数、费用、试验统计必须使用 `font-variant-numeric: tabular-nums`。

### 2.4 圆角与层级（Radius & Elevation）
- `--radius-sm: 8px`（地图格、小操作按钮、键盘按键标签）
- `--radius-md: 12px`（输入框、下拉框、工具导航项、单条列表项）
- `--radius-lg: 16px`（手风琴卡片、KPI 卡片、日记条目、轮播卡片）
- `--radius-xl: 20px`（主入口卡片、弹窗、陪伴卡片容器、安全表单卡片）
- `--radius-pill: 999px`（主按钮、徽章、筛选标签、就诊清单胶囊）
- 阴影三档：`--shadow-sm`（静态卡片）、`--shadow-md`（悬浮 / 展开态）、`--shadow-lg`（命令面板 / 通知浮层）。

---

## 3. 响应式断点与栅格规则

- **容器宽度**：常规 `.wrap` 最大 `1232px`（两侧留白 7%–5%），长文阅读 `.narrow` 最大 `820px`（保证每行约 36–44 个汉字的最佳阅读宽度）。
- **核心断点**：
  - `> 1266px`（Large Desktop）：4 栏入口卡、4 栏 KPI、1.2:1 双栏布局。
  - `1061px – 1266px`（Standard Desktop）：收缩头部高度至 `72px`，收紧导航间距。
  - `801px – 1060px`（Tablet / M3 Medium）：顶部导航切换为抽屉菜单，4 栏卡片降为 2 栏，KPI 降为 2 栏。
  - `<= 800px`（Mobile / M3 Compact）：首页 Hero 上文下图垂直排布；双栏降为单栏；Toast 通栏底部显示；隐藏键盘快捷键提示。
  - `<= 550px`（Small Mobile）：紧凑头部 `64px`，底部/表单间距按 4px 刻度收缩，**任何页面在 320px 宽度下不得产生横向滚动条**（`scrollWidth <= innerWidth`）。

---

## 4. 核心交互组件规范

1. **全局命令面板（`cmdk` 模式）**：支持 `Ctrl+K` / `⌘K` 与 `/` 唤起，结果分组展示，支持 `↑`/`↓`/`Enter`/`Esc` 全键盘操作，点击遮罩关闭。
2. **消息通知（`Sonner` 模式）**：右下角（移动端底部）最多堆叠 4 条，支持 `success`/`error`/`info`/`loading`，悬停暂停消失，重要操作附快捷跳转按钮。
3. **数字动画（`NumberFlow` 模式）**：试验统计、日记费用与清单角标采用平滑数值插值，遵循 `prefers-reduced-motion`。
4. **拖拽上传（`Dropzone` 模式）**：日记照片与审稿 JSON 导入均包裹拖拽高亮区，支持本地图片即时预览，保留原生 `<input type="file">` 保障可访问性与自动化测试兼容。
5. **卡片轮播（`Embla` 模式）**：首页陪伴对话采用 `scroll-snap-type: x mandatory` 惯性滑动 + 左右箭头 + 指示点，容器必须设置 `min-width: 0` 防止网格撑宽。

---

## 5. 视觉与功能验收流程（强制执行）

每次修改或新增页面后，必须按顺序完成以下 3 项验收：
1. **构建与零外链验证**：运行 `node build.cjs`，确保单文件离线版 `白与光.html` 同步更新，且浏览常规页面时无任何外部 HTTP 请求。
2. **自动化功能与多视口回归**：运行 `node verify.cjs`（`index.html` 与 `白与光.html` 双版本）及 `node check-v2.cjs`，覆盖 `320px`–`1440px` 无横向溢出。
3. **真实渲染截图视觉检查**：使用 Playwright 截取桌面端（`1440×900`）与移动端（`390×844`）关键页面截图并人工/视觉审阅对齐、留白、对比度与层级，发现问题立即修正后再提交。
