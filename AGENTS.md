# 项目背景与协作规范（医保智能审核系统）

## 项目定位

- 本仓库是**医保智能审核系统**的**高保真纯前端交互原型 / 需求演示 Demo**（React 19 + TypeScript + Vite + Tailwind CSS 4，基于 `localStorage` 与本地 Mock 数据运行，无真实后端 API）。
- 业务范围严格聚焦于医院侧**医保审核反馈（事后申诉协同）**与**院内扣减管理（台账、分析、公示与台历）**两大核心闭环，不涉及事前/事中规则拦截或外层平台其他模块。

## 权威文档入口（按优先级阅读）

1. **[GLOSSARY.md](./GLOSSARY.md)**：唯一领域术语表。新增、修改 UI 文案、类型命名或需求讨论前先核对术语，避免混用已废弃称谓（如“专管员”“策略中心”“审批通过”）。
2. **[PROJECT-MAP.md](./PROJECT-MAP.md)**：代码地图、路由与 `localStorage` 存储键清单、UI 组件速查及目标 TypeScript 数据契约（改代码前必读）。
3. **[docs/design/DESIGN.md](./docs/design/DESIGN.md)** & **[docs/design/design-dna.json](./docs/design/design-dna.json)**：现有系统设计规范与三维度 Design DNA（视觉皮肤与组件复用的唯一权威标准）。
4. **[docs/adr/](./docs/adr/)**：关键架构与领域取舍记录（V1.1 管理员直审状态机、医保秘书分管科室解耦）。
5. **[docs/specs/domain-overview.md](./docs/specs/domain-overview.md)**：角色权限矩阵（系统管理员 / 医保管理员 / 医保秘书）、双闭环全景、19 项内置业务分类与「其他分类」口径。
6. **[docs/specs/audit-state-machine-v1.1.md](./docs/specs/audit-state-machine-v1.1.md)**：V1.1 管理员直审状态机、公示任务已读确认与人工结束、中途变更边界与院内扣减取数口径（**状态流转的唯一权威口径**）。
7. **[docs/specs/implementation-roadmap.md](./docs/specs/implementation-roadmap.md)** & **[docs/specs/prototype-baseline-gaps.md](./docs/specs/prototype-baseline-gaps.md)**：M1–M5 分阶段实施计划、验收标准与完整基线问题清单。
8. `docs/archive/`（本地仅读，已加入 `.gitignore`）：原始历史需求手册归档及 `docs/archive/references/`（精选参考截图与 `INDEX.md`，仅参考布局与信息层级，不照搬外站视觉皮肤，按需单张读取）。

## 开发与校验命令

- 本地开发：`npm run dev`（默认 `http://localhost:3000`，使用 `HashRouter`）
- 类型检查：`npm run lint`（`tsc --noEmit`）
- 生产构建：`npm run build`（`vite build`）

## 协作与安全约束

- **公开仓库脱敏**：本仓库托管于公开 GitHub。`docs/archive/` 必须保持被 `.gitignore` 忽略；任何可提交文件（代码、注释、文档、Mock 数据）禁止引入医院内网域名、内部文档外链或真实员工联系方式。
- **术语与状态机一致**：后续原型迭代须逐步向 V1.1 状态机与 `GLOSSARY.md` 收敛，不新增旧版 `WITHDRAWN` / `BACK` / `CANCELLATION` 等错位主任务状态，不恢复已淘汰的「策略中心 / 智能填报」占位。
- **修改验证**：代码改动后至少运行 `npm run lint` 与 `npm run build` 验证；涉及存储键（`localStorage`）修改时必须核对全库所有读写方，防止再次出现多版本键分裂。
