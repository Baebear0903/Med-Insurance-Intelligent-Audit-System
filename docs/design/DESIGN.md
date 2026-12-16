# 设计系统与界面规范（医保智能审核系统）

本规范由现有线上原型提取固化，配套机器可读配置见 [design-dna.json](./design-dna.json)。**所有新增页面与重构模块（如 V1.1 直审交互、左右分栏 AI 分析抽屉、「医保知识 › 医保规则」模块）必须严格遵循本规范**；需求文档附带的外部参考截图仅参考**信息层级、字段排布与交互位置**，严禁照搬其视觉配色或外站控件风格。

---

## 1. 视觉基调与布局骨架

- **风格定位**：医疗政务/院内企业级高密度桌面后台（明亮、克制、低装饰、高对比度），主要面向 `1440×900` 及 `1920×1080` 桌面端工作站。
- **全局壳层（[Layout/index.tsx](../../src/components/Layout/index.tsx)）**：
  - 顶栏固定 `h-14`（56px），使用医院主品牌蓝渐变 `bg-gradient-to-r from-blue-700 to-blue-500 text-white shadow-md`。
  - 主体区外层由 `p-3 bg-blue-50/50` 包裹，内部为 `rounded-xl shadow-lg bg-slate-50 border border-slate-200/60` 的圆角白底工作区。
  - 左侧导航栏 [Sidebar.tsx](../../src/components/Layout/Sidebar.tsx) 展开宽 `w-56`（224px）、收起宽 `w-16`（64px），白底右边框 `border-slate-100`，选中态固定为 `bg-blue-50 text-blue-700`。
- **标准业务页结构**：顶部面包屑/页头 → 白色筛选与操作卡片（`bg-white rounded-lg border border-slate-200 p-4`）→ 可选统计 KPI 卡片行 → 主表格容器 + 右对齐分页栏；如存在左侧分类树（如「医保知识 › 医保规则」），采用 `flex gap-4` 左侧定宽白卡（约 `w-56 ~ w-64`）+ 右侧弹性主列表布局。

---

## 2. 色彩体系（Tailwind v4 Token 约束）

| 语义角色 | 推荐 Tailwind 类 / 色值 | 使用场景 |
| :--- | :--- | :--- |
| **主色（Primary）** | `blue-600` (`#2563EB`) / hover `blue-700` (`#1D4ED8`) | 主操作按钮、分页激活态、勾选框、主文字链 |
| **焦点与选中强调** | `#1677FF` + `ring-2 ring-blue-500/15` | 输入框/下拉框聚焦边框、Select 选中项文字与勾选图标 |
| **浅蓝高亮底** | `blue-50` (`#EFF6FF`) | 左侧导航选中态、表格勾选行高亮、AI 模块辅助底 |
| **工作区画布** | `slate-50` (`#F8FAFC`) | 主内容区背景、吸顶表头背景、Modal/Drawer 轻灰顶/底栏 |
| **卡片与弹窗面** | `white` (`#FFFFFF`) | 卡片、表格数据行、输入框、侧边栏、弹窗、抽屉 |
| **边框与分割线** | `slate-200` (`#E2E8F0`) / `slate-100` (`#F1F5F9`) / `slate-300` (`#CBD5E1`) | 表格/卡片外框用 `slate-200`，行分割线与弹窗内分割用 `slate-100`，表单控件边框用 `slate-300` |
| **文字层级** | `slate-800` → `slate-700` → `slate-600` → `slate-500` → `slate-400` | 标题 `slate-800`、正文/表格行 `slate-700`、表头/辅助操作 `slate-600`、次要说明 `slate-500`、占位符/空态 `slate-400` |
| **成功 / 通过 / 已发布** | `green-100/700` + `green-500` 圆点（AI 建议申诉用 `emerald-600`） | 审核通过、已发布、AI 建议申诉、成功提示 |
| **警告 / 待处理 / 无法判断** | `orange-100/700` + `orange-500` 圆点（AI 无法判断 `#f97316`） | 待审核、草稿/待确认、AI 无法判断 |
| **危险 / 驳回 / 停用** | `red-600` 按钮、`red-100/700` + `red-500` 圆点 | 审核驳回、删除、报错提示 |
| **进行中 / 信息** | `blue-100/700` + `blue-500` 圆点 | 填报中、AI 填报、已提交 |
| **中性 / 已结束 / 已停用** | `slate-100/700` + `slate-400` 圆点（AI 建议不申诉 `slate-600`） | 已结束、未填报、已停用、AI 建议不申诉 |

---

## 3. 排版、间距与圆角

- **字体栈**：沿用系统无衬线字体（`ui-sans-serif, system-ui, "PingFang SC", "Microsoft YaHei", sans-serif`），禁止引入外部 Web 字体阻塞加载。
- **字号层级**：
  - 顶栏标题 `text-lg font-semibold`（18px）
  - 弹窗/抽屉标题 `text-base font-bold text-slate-800`（16px）
  - 区块小标题 `text-sm font-semibold text-slate-800`（14px）
  - 表格与常规正文 `text-sm text-slate-700`（14px）
  - 紧凑按钮、徽标、提示与说明 `text-xs`（12px）
- **圆角约定**：按钮/输入框/徽标/分页统一 `rounded`（4px）；导航项/表格容器/下拉菜单/Toast 统一 `rounded-md` 或 `rounded-lg`（6–8px）；弹窗与外层容器统一 `rounded-xl`（12px）；状态圆点与 AI 结论标签使用 `rounded-full`。
- **图标体系**：一律使用 `lucide-react` 线框图标（常规控件 `w-4 h-4`，徽标内 `w-3.5 h-3.5`，顶栏/侧边栏 `w-5 h-5`），禁止混入其他图标库或 Emoji 作为正式界面图标。

---

## 4. 必复用基础组件与交互约束

新增与重构页面必须优先复用 `src/components/ui/` 现有组件，不重复造轮子：

1. **[Button](../../src/components/ui/Button.tsx)**：`primary`（主操作）、`outline`（次操作/取消）、`ghost`（图标/轻量操作）、`danger`（删除/驳回）、`link`（表格行内操作链）；列表操作区优先 `size="sm"`（`h-8`），表单主按钮 `size="md"`（`h-9`）。
2. **[Badge](../../src/components/ui/Badge.tsx)**：列表状态统一使用 `variant="soft"`（自动带 6px 状态圆点）；AI 结论徽标沿用圆角实心标签（申诉 `emerald-600` / 不申诉 `slate-600` / 无法判断 `#f97316`）。
3. **[Table](../../src/components/ui/Table.tsx)**：统一启用 `stickyHeader`，宽表配合 `fixed="left" | "right"` 固定主键列与操作列；空数据展示简洁居中文案（`暂无数据`）。
4. **[Drawer](../../src/components/ui/Drawer.tsx)**：详情查看、数据填报、数据审核与**左右分栏 AI 分析面板**均复用 `Drawer`（开启 `allowMaximize`，操作按钮通过 `extra` 插槽置于抽屉右上角，与最大化/关闭图标对齐）。
   - **左右分栏 AI 抽屉推荐尺寸**：AI 面板收起时 `size="lg"` 或 `xl`（单栏展示左侧）；AI 面板展开时扩宽至 `size="2xl"`（`1060px`）或 `w-[1160px] max-w-[96vw]`，左右采用 `grid` / `flex` 双栏独立滚动（`overflow-y-auto`），中间以 `border-l border-slate-200` 分隔。
5. **[Modal](../../src/components/ui/Modal.tsx)**：新建表单、二次确认弹窗（发布规则、结束任务、批量审核/驳回、删除确认）统一使用 `Modal`。
6. **[Select](../../src/components/ui/Select.tsx)** / **[Pagination](../../src/components/ui/Pagination.tsx)** / **[Toast](../../src/components/ui/Toast.tsx)**：所有下拉筛选优先复用 `Select`（支持 Portal 防遮挡与 `allowClear`）；操作反馈一律调用 `toast.success / error / warning / info / loading`。

---

## 5. 明确禁止项（Anti-Patterns）

- 禁止引入深色主题、炫彩大面积渐变、霓虹发光、3D/粒子动效或与医疗后台违和的娱乐化插画。
- 禁止为新模块另起一套自定义样式体系或安装 Ant Design / MUI 等重型组件库。
- 禁止在「医保管理员」与「医保秘书」视图中遗留已废弃称谓（参见根目录 [GLOSSARY.md](../../GLOSSARY.md)）。
