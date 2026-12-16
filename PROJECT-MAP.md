# 代码地图与前端契约（PROJECT-MAP）

本文档为实施者与审核者提供仓库的路由索引、核心 Store、`localStorage` 存储键清单、基础 UI 组件速查与目标前端数据契约。改代码前先查本文件，避免跨文件遗漏或存储键分裂。

---

## 1. 路由与页面映射（`src/App.tsx` · `HashRouter`）

### 可见导航菜单（`src/lib/constants.ts`）

| 菜单层级 | 路由路径 | 页面文件 | 当前角色 | 目标角色（M2/M4） |
| :--- | :--- | :--- | :--- | :--- |
| 任务列表 | `/task-management/task-list/index` | `src/pages/task-management/task-list/index.tsx` | 系统管理员、医保管理员 | 系统管理员、医保管理员 |
| 任务填报 | `/task-fill-report/departments/index` | `src/pages/task-fill-report/departments/index.tsx` | 系统管理员、医保秘书 | **系统管理员、医保秘书**（医保管理员关闭） |
| 数据审核 | `/data-review/index` | `src/pages/data-review/index.tsx` | 系统管理员、医保管理员 | 系统管理员、医保管理员 |
| 院内扣减管理 | `/deduction-management/index` | `src/pages/deduction-management/index.tsx` | 系统管理员、医保管理员 | 系统管理员、医保管理员 |
| 医保知识 › 医保规则 | `/knowledge/medical-rules/index` | `src/pages/knowledge/medical-rules/index.tsx` | 系统管理员、医保管理员 | 系统管理员、医保管理员 |
| 操作指引 | `/operateIns/index` | `src/pages/operateIns/index.tsx` | 全角色 | 全角色 |
| 配置中心 › 审核模板配置 | `/review-template/index` | `src/pages/review-template/index.tsx` | 系统管理员、医保管理员 | 系统管理员、医保管理员 |
| 配置中心 › 策略中心 *(已淘汰)* | `/intelligent-fill/index` | `src/pages/intelligent-fill/index.tsx` | 系统管理员、医保管理员 | **M5 下线移除** |
| 配置中心 › 医保秘书配置 | `/medical-secretary-config/index` | `src/pages/medical-secretary-config/index.tsx` | 系统管理员、医保管理员 | 系统管理员、医保管理员 |
| 配置中心 › 科室映射配置 | `/mapping-config/index` | `src/pages/mapping-config/index.tsx` | 系统管理员、医保管理员 | 系统管理员、医保管理员 |
| 配置中心 › 业务分类配置 | `/insurance-category-config/index` | `src/pages/insurance-category-config/index.tsx` | 系统管理员、医保管理员 | 系统管理员、医保管理员 |

### 隐藏子路由（须在 `activeMenuMap` 维护父菜单高亮）

| 子路由路径 | 页面文件 | 归属父菜单 | 备注 |
| :--- | :--- | :--- | :--- |
| `/task-management/task-list/data-query/index` | `src/pages/task-management/task-list/data-query/index.tsx` | 任务列表 | 明细查询、切科、标记不下发、单条 AI 填报 |
| `/task-management/task-list/import-records/index` | `src/pages/task-management/task-list/import-records/index.tsx` | 任务列表 | 已映射 `activeMenuMap` 到任务列表 |
| `/task-management/task-list/issue-data/index` | `src/pages/task-management/task-list/issue-data/index.tsx` | 任务列表 | 与 `import-records` 重复包装同一视图 |
| `/task-fill-report/departments/fill-report/index` | `src/pages/task-fill-report/departments/fill-report/index.tsx` | 任务填报 | 科室明细填报、AI 只读参考、附件列表 |
| `/task-fill-report/departments/fill-report/charge-details` | `src/pages/task-fill-report/departments/fill-report/charge-details/index.tsx` | 任务填报 | 三层收费明细；已映射 `activeMenuMap` 到任务填报 |
| `/data-review/audit/index` | `src/pages/data-review/audit/index.tsx` | 数据审核 | 审核/直审明细、单条 AI 填报 |
| `/data-review/historical-data/index` | `src/pages/data-review/historical-data/index.tsx` | 数据审核 | 占位页 |
| `/review-template/add-review-template/index` | `src/pages/review-template/add-review-template/index.tsx` | 审核模板配置 | 模板向导设计器 |
| `/deduction-management/task-details/index` | `src/pages/deduction-management/task-details/index.tsx` | 院内扣减管理 | 业务分类 + 所属年月扣减明细清单 |
| `/deduction-management/import-records/index` | `src/pages/deduction-management/import-records/index.tsx` | 院内扣减管理 | 扣减导入记录；已映射 `activeMenuMap` 到院内扣减管理 |

---

## 2. 状态 Store 与 `localStorage` 键清单

| 存储模块 | 源码位置 | 当前 Key（含遗留分裂风险） | 备注 |
| :--- | :--- | :--- | :--- |
| 全局演示版本重置 | `src/lib/mockData.ts` | `STORAGE_KEYS.MOCK_DATA_VERSION`（`mock_data_version` = `"v36"`） | 版本变更时执行 `localStorage.clear()` 重种种子 |
| V1.1 状态机 | `src/lib/auditStateMachine.ts` | 无独立存储键 | 明细 7 态、科室子任务 5 态、主任务 5 态及直审/提交/撤回/切科纯函数 |
| 状态机校验 | `scripts/verify-v11-state-machine.ts` | 无 | `npx tsx scripts/verify-v11-state-machine.ts` |
| AI 分析 V2.0 | `src/lib/aiAnalysisMock.ts` | 无独立键，结果写在任务明细 `aiAnalysis` | `npx tsx scripts/verify-m3-ai-panel.ts` |
| 主/子任务列表 | `src/lib/mockData.ts` | `STORAGE_KEYS.TASKS`（`tasks_v27`） | 页面通过 `mockApi.createTask` / `endTask` / `deleteTask` / `syncTaskStatus` 读写，禁止裸读 `localStorage` |
| 任务明细 | `src/lib/mockData.ts` | `STORAGE_KEYS.taskDetails(taskId)`（`task_records_v26_${taskId}`） | 统一收口通过 `mockApi` 读写 |
| 模板与汇报记录 | `src/lib/mockData.ts` | `STORAGE_KEYS.TEMPLATES`（`templates_v26`）、`STORAGE_KEYS.RECORDS`（`records_v26`） | 已收口至 `STORAGE_KEYS` |
| 扣减生成元数据 | `src/lib/deductionGenerationStore.ts` | `deduction_generation_meta_v1`、`viewed_deduction_tasks` | 已结束任务手动生成/重生成扣减追踪 |
| 医保业务分类 | `src/lib/insuranceCategoryStore.ts` | `insurance_categories_config` | 19 项内置分类 + 动态扩展配置 |
| 医保秘书配置 | `src/lib/medicalSecretaryStore.ts` | `medical_secretaries_v4` | 外部门户用户 ↔ 院内分管科室一对多绑定；演示身份另含外科/内科种子可见范围 |
| 异步解析模拟 | `src/lib/taskParsingStore.ts` | 内存 + 事件同步 | 导入解析中过渡态 |
| 导入校验记录 | `src/components/ImportRecordsView.tsx`、`DeductionImportRecordsView.tsx` | `task_import_records_v3` 等 | 任务与扣减导入问题数据记录 |
| 医保规则库 | `src/lib/medicalRuleStore.ts` | `medical_rules_v1`、`medical_rule_categories_v1` | 规则与规则类型草稿/发布/停用；`npx tsx scripts/verify-m4-rule-library.ts` |

> **铁律**：页面组件禁止直接调用 `localStorage.getItem/setItem("tasks_...")`；所有任务与明细读写必须经过 `src/lib/mockData.ts` 统一封装方法，新增数据结构变更时同步递增 `mock_data_version`。

---

## 3. 公共 UI 组件速查（`src/components/`）

| 组件 | 路径 | 核心 Props 提示 |
| :--- | :--- | :--- |
| `Button` | `src/components/ui/Button.tsx` | `variant`: `primary \| secondary \| outline \| ghost \| danger \| link`；`size`: `sm \| md \| lg` |
| `Badge` | `src/components/ui/Badge.tsx` | `status`: `success \| warning \| error \| info \| default`；`variant`: `soft`（带圆点）`\| solid \| outline` |
| `Table` | `src/components/ui/Table.tsx` | `columns`, `data`, `rowKey`, `selectable`, `selectedRowKeys`, `onSelectChange`, `stickyHeader`, `onRowClick` |
| `Drawer` | `src/components/ui/Drawer.tsx` | `isOpen`, `onClose`, `title`, `size` (`sm\|md\|lg\|xl\|2xl\|full`), `width`, `allowMaximize`, `extra`, `bodyClassName` |
| `Modal` | `src/components/ui/Modal.tsx` | `isOpen`, `onClose`, `title`, `footer`, `width` (`max-w-lg` 等), `zIndex` |
| `Select` | `src/components/ui/Select.tsx` | `options`, `value`, `onChange`, `multiple`, `allowClear`, `disabled`, `size` |
| `Pagination` | `src/components/ui/Pagination.tsx` | `current`, `total`, `pageSize`, `showSizeChanger`, `showTotal`, `onPageSizeChange`, `onChange` |
| `Toast` | `src/components/ui/Toast.tsx` | `toast.success / error / warning / info / loading / dismiss` |
| `ColumnSettingsModal` | `src/components/ColumnSettingsModal.tsx` | 回调名为 **`onConfirm`**（扣减明细页已改为 `onConfirm`） |
| `AiAnalysisPanel` | `src/components/AiAnalysisPanel.tsx` | V2.0 右侧 5 段 AI 分析面板；证据点在病历文书与查询结果之间切换 |
| `AiReasoningCard` | `src/components/AiReasoningCard.tsx` | 兼容薄封装，转调 `AiAnalysisPanel` |

---

## 4. 目标前端 TypeScript 数据契约（供 M2 / M3 / M4 对齐）

### 4.1 三角色与 V1.1 状态枚举（M2）

```ts
export type SystemRole = "SYSTEM_ADMIN" | "INSURANCE_ADMIN" | "SECRETARY_SURGERY" | "SECRETARY_INTERNAL";
// 主任务 5 态（医保审核反馈）；公示任务全院已读后自动落 END
export type MainTaskStatus = "CREATE" | "PUBLISH" | "SUBMITTED" | "COMPLETE" | "END";
// 科室子任务 5 态（动态聚合，仅计未删且非标记不下发的有效明细）
export type SubtaskStatus = "END" | "REJECTED" | "FILLING" | "SUBMITTED" | "COMPLETE";
// 有效明细 7 态（0 未填报 / 1 AI填报 / 2 已填报 / 3 审核通过 / 4 审核变更 / 5 审核驳回 / 6 待审核）
export type DetailStatus = 0 | 1 | 2 | 3 | 4 | 5 | 6;
```

### 4.2 AI 分析结果 V2.0 结构（M3）

```ts
export interface AiAnalysisResult {
  status: "idle" | "loading" | "success" | "error";
  errorMessage?: string;
  decision?: "APPEAL" | "NO_APPEAL" | "UNABLE"; // AI建议申诉 / AI建议不申诉 / 无法判断
  appealRemark?: string;
  violationAnalysis?: {
    canonicalRuleName: string;
    ruleDefinition: string;
    currentAuditIssue: string; // 本次审核问题
  };
  projects?: Array<{
    itemCode: string;
    itemName: string;
    identityTag: "原始下发项目" | "模型识别项目";
    hospitalItemName?: string;
    chargeTime?: string;
    executeTime?: string;
    quantity?: number | string;
    amount?: number | string;
    paymentRequirements?: {
      limitedPaymentCondition?: string;
      excludedContent?: string;
      itemConnotation?: string;
      itemDescription?: string;
      categoryNotes?: string; // 本类说明相关节选
    };
  }>;
  evidencePoints?: Array<{
    id: string;
    title: string;
    content: string;
    sourceName: string;
    queryResult: string; // 结构化【查询结果】
    medicalDocument?: {  // 可选【病历文书】；存在时默认展示文书并支持切换
      fileName: string;  // 格式：[姓名]_[就诊时间]_[数据来源名称].xxx
      docTitle: string;
      docContent: string;
    };
  }>;
  reasoningSteps?: Array<{
    step: number;
    title: string;
    status: "pass" | "fail" | "missing";
    detail: string;
  }>;
}
```

实现位于 `src/lib/aiAnalysisMock.ts`（类型、脱敏示例、附件汇总与单条触发辅助函数）和 `src/components/AiAnalysisPanel.tsx`。单条触发由 `mockApi.runSingleAiFill` 写入明细；校验脚本为 `scripts/verify-m3-ai-panel.ts`。演示种子版本为 `v36`。

### 4.3 医保规则库数据结构（M4）

```ts
export type RuleLifecycleStatus = "DRAFT" | "PUBLISHED" | "DISABLED";

export interface MedicalRuleCategory {
  id: string;
  code: string;              // 系统生成 C001、C002...
  name: string;              // 必填 <= 255
  definition: string;        // 必填 <= 500
  sharedAnalysisMethod: string; // 必填 <= 1000
  status: RuleLifecycleStatus;
  updatedAt: string;
  publishedAt?: string;
  disabledAt?: string;
  draftRevision?: { name: string; definition: string; sharedAnalysisMethod: string };
}

export interface MedicalRule {
  id: string;
  code: string;              // 系统维护，不可编辑
  name: string;              // 必填 <= 255
  categoryId: string;        // 必填；新增/重归类仅可选 PUBLISHED 类型
  description: string;       // 必填 <= 500
  analysisMethod: string;    // 分析方法/主要核验点，必填 <= 1000
  version: string;           // 首次发布 V1.0，内容修订发布递增 V1.1 / V2.0
  status: RuleLifecycleStatus;
  updatedAt: string;
  publishedAt?: string;
  disabledAt?: string;
  draftRevision?: { name: string; categoryId: string; description: string; analysisMethod: string };
}
```

实现位于 `src/lib/medicalRuleStore.ts`（类型、脱敏种子、生命周期与筛选纯函数）和 `src/pages/knowledge/medical-rules/index.tsx`。存储键为 `medical_rules_v1`、`medical_rule_categories_v1`。校验脚本为 `scripts/verify-m4-rule-library.ts`。删除会从对应列表移除，统计函数按这两份未删除列表计数；已发布与草稿只统计规则，不计入规则类型。
