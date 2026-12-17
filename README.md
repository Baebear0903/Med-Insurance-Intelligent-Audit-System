# 医保智能审核系统（前端交互原型）

医院侧**事后医保违规反馈申诉协同**与**院内扣减管理**的高保真纯前端交互原型与需求演示 Demo。

## 核心业务闭环

1. **医保审核反馈（事后申诉）**：导入医保局反馈表 → 自动匹配就诊 → 预处理（切换科室 / 标记不下发）→ 可选 AI 填报（生成申诉底稿与推理依据）→ 下发临床科室（医保秘书在线举证填报、查看患者 360 与三层收费明细）→ 医保管理员审核/直审（通过、变更、驳回）→ 人工结束任务并导出回传包（原始快照 + 填报结果 + 附件 ZIP）。
2. **院内扣减管理与公示**：未删除的已结束反馈任务按「医保业务分类 + 所属年月」自动归集或按任务手动重生成扣减明细 → 支持导入更新/软移除/独立新增（兜底归入「其他分类」）→ 扣减总览分析 → 发起「院内扣减公示」任务由科室医保秘书「已读确认」→ 全院确认完毕后转为审核完成 → 医保管理员人工结束后点亮 19 分类 × 12 月「院内扣减台历」。

## 目录结构

```text
.
├── AGENTS.md                        # AI 协作上下文与开发约定
├── GLOSSARY.md                      # 领域核心术语表（纯业务语言）
├── PROJECT-MAP.md                   # 路由、存储键、组件速查与前端数据契约
├── docs/
│   ├── adr/                         # 关键领域与架构决策记录
│   ├── design/                      # Design DNA 与界面设计规范
│   ├── specs/                       # 脱敏后的权威规格、基线清单与分阶段路线图
│   └── archive/                     # 本地历史需求、手册与精选参考图（.gitignore 忽略，不入库）
└── src/
    ├── components/                  # 通用布局、UI 基础组件、AI 推理卡片、导入记录视图
    ├── lib/                         # 常量、用户角色上下文、Mock 数据与本地 Store、导出工具
    └── pages/                       # 任务列表、任务填报、数据审核、院内扣减、配置中心、操作指引
```

## 快速启动

```bash
npm install
npm run dev       # 启动本地开发服务器 (http://localhost:3000)
npm run lint      # TypeScript 类型检查 (tsc --noEmit)
npm run build     # 构建静态产物 (dist/)
```

> 演示数据持久化在浏览器 `localStorage` 中，可在页面顶栏操作区执行演示数据重置或切换演示身份。

## 文档导航

- 领域术语表：[GLOSSARY.md](./GLOSSARY.md)
- 代码地图与前端契约：[PROJECT-MAP.md](./PROJECT-MAP.md)
- 界面设计规范：[docs/design/DESIGN.md](./docs/design/DESIGN.md) · [design-dna.json](./docs/design/design-dna.json)
- 领域全景与角色权限：[docs/specs/domain-overview.md](./docs/specs/domain-overview.md)
- V1.1 管理员直审状态机与扣减口径：[docs/specs/audit-state-machine-v1.1.md](./docs/specs/audit-state-machine-v1.1.md)
- 分阶段实施路线图：[docs/specs/implementation-roadmap.md](./docs/specs/implementation-roadmap.md)
- 原型基线遗留问题清单：[docs/specs/prototype-baseline-gaps.md](./docs/specs/prototype-baseline-gaps.md)
- 关键决策记录：[0001-direct-audit-state-machine](./docs/adr/0001-direct-audit-state-machine.md) · [0002-decouple-secretary-departments-from-portal](./docs/adr/0002-decouple-secretary-departments-from-portal.md)
