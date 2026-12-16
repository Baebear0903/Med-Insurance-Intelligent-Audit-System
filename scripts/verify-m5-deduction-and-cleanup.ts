import { readFileSync } from "node:fs";

class MemoryStorage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
}

const memory = new MemoryStorage();
const bus = new EventTarget();
const globalAny = globalThis as any;
globalAny.localStorage = memory;
globalAny.window = globalThis;
globalAny.dispatchEvent = bus.dispatchEvent.bind(bus);
globalAny.addEventListener = bus.addEventListener.bind(bus);
globalAny.removeEventListener = bus.removeEventListener.bind(bus);

const mockModule = await import("../src/lib/mockData.ts");
const deductionModule = await import("../src/lib/deductionGenerationStore.ts");
const splitModule = await import("../src/lib/deductionSplit.ts");
const calendarModule = await import("../src/lib/deductionCalendarModel.ts");
const manualModule = await import("../src/lib/manualDeductionHelper.ts");

const { STORAGE_KEYS, isPublicityTask, mockApi } = mockModule;
const {
  DEDUCTION_LEDGER_STORAGE_KEY,
  DEDUCTION_META_STORAGE_KEY,
  computeRecordDeductionAmount,
  getGeneratedTaskMetaMap,
  hasTaskDeductionLedger,
  listDeductionLedger,
  loadDeductibleDetailRecords,
  replaceTaskDeductionLedger,
  startDeductionGeneration,
  updateDeductionLedgerRecord,
} = deductionModule;
const { DEDUCTION_SPLIT_RATIO, resolveDeductionSplit } = splitModule;
const { buildCalendarYearOptions, builtinCalendarCategoryNames } = calendarModule;
const { generateManualDeductionRecords } = manualModule;

let failed = 0;

function assert(condition: boolean, message: string) {
  if (!condition) {
    failed += 1;
    console.error(`FAIL ${message}`);
    return;
  }
  console.log(`PASS ${message}`);
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function ledgerFile() {
  const raw = localStorage.getItem(DEDUCTION_LEDGER_STORAGE_KEY);
  if (!raw) return { tasks: {} as Record<string, any[]> };
  return JSON.parse(raw) as { tasks: Record<string, any[]> };
}

function sourceIds(taskId: string) {
  return mockApi.getTaskDetailRecords(taskId, true).map((record: any) => String(record.id)).sort();
}

function detailSnapshot(taskId: string) {
  return JSON.stringify(mockApi.getTaskDetailRecords(taskId, true).map((record: any) => ({
    id: record.id,
    removed: Boolean(record.isRemoved),
    appeal: record.data?.IS_APPEAL,
    amount: record.data?.VIOLATION_AMOUNT,
    source: record.data?._DATA_SOURCE,
  })));
}

mockApi.getTasks(1, 1);

console.log("1. 结束反馈任务自动归集：含标记不下发且不申诉，排除空白、申诉和软删");
const feedback = mockApi.createTask({
  name: "2026年03月校验反馈",
  dueDate: "2026-03-31",
  templateId: "TPL_GZ_YB",
  templateName: "广州医保（线下）反馈",
  departmentId: 1,
  belongingMonth: "2026-03",
});
const sourceBefore = [
  { id: "keep-plain", doNotIssue: false, isRemoved: false, fillStatus: 2, data: { IS_APPEAL: "不申诉", VIOLATION_AMOUNT: "100", PATIENT_NAME: "甲", HOSPITAL_ITEM_NAME: "静脉采血" } },
  { id: "keep-marked", doNotIssue: true, isRemoved: false, fillStatus: 0, data: { IS_APPEAL: "不申诉", VIOLATION_AMOUNT: "200", PATIENT_NAME: "乙", HOSPITAL_ITEM_NAME: "注射用头孢他啶" } },
  { id: "keep-no", doNotIssue: false, isRemoved: false, fillStatus: 4, data: { IS_APPEAL: "否", VIOLATION_AMOUNT: "50", PATIENT_NAME: "丙", HOSPITAL_ITEM_NAME: "胸部CT" } },
  { id: "drop-appeal", doNotIssue: false, isRemoved: false, fillStatus: 3, data: { IS_APPEAL: "申诉", VIOLATION_AMOUNT: "80", PATIENT_NAME: "丁", HOSPITAL_ITEM_NAME: "检验" } },
  { id: "drop-blank", doNotIssue: true, isRemoved: false, fillStatus: 0, data: { IS_APPEAL: "", VIOLATION_AMOUNT: "30", PATIENT_NAME: "戊", HOSPITAL_ITEM_NAME: "检验" } },
  { id: "drop-removed", doNotIssue: true, isRemoved: true, fillStatus: 2, data: { IS_APPEAL: "不申诉", VIOLATION_AMOUNT: "90", PATIENT_NAME: "己", HOSPITAL_ITEM_NAME: "检验" } },
  { id: "drop-yes", doNotIssue: false, isRemoved: false, fillStatus: 2, data: { IS_APPEAL: "是", VIOLATION_AMOUNT: "70", PATIENT_NAME: "庚", HOSPITAL_ITEM_NAME: "检验" } },
];
localStorage.setItem(STORAGE_KEYS.taskDetails(feedback.id), JSON.stringify(sourceBefore));
const idsBeforeEnd = sourceIds(feedback.id);
assert(isPublicityTask(feedback) === false, "医保审核反馈任务不是公示任务");
assert(mockApi.endTask(feedback.id) === true, "结束反馈任务成功");
assert(JSON.stringify(idsBeforeEnd) === JSON.stringify(sourceIds(feedback.id)), "自动归集不改写任务原明细");
const blocked = mockApi.updateTaskDetails(feedback.id, sourceBefore as any);
assert(blocked.ok === false, "已结束的反馈任务不能靠导入更新覆盖原明细");
const included = listDeductionLedger().filter((entry) => entry.sourceTaskId === feedback.id);
const includedIds = included.map((entry) => entry.originDetailId).sort();
assert(JSON.stringify(includedIds) === JSON.stringify(["keep-marked", "keep-no", "keep-plain"]), "只纳入不申诉和否，且包含标记不下发");
const marked = included.find((entry) => entry.originDetailId === "keep-marked");
const plain = included.find((entry) => entry.originDetailId === "keep-plain");
assert(Boolean(marked?.record?.doNotIssue), "标记不下发记录被保留在扣减台账");
assert(Number(marked?.record?.data?._DEDUCTION_MED_COM) === 140 && Number(marked?.record?.data?._DEDUCTION_OTHER) === 60, "药耗明细按 70/30 拆分");
assert(Number(plain?.record?.data?._DEDUCTION_MED_COM) === 0 && Number(plain?.record?.data?._DEDUCTION_OTHER) === 100, "非药耗明细药耗金额为 0，其余计入其它");
assert(getGeneratedTaskMetaMap()[feedback.id]?.recordCount === 3, "归集元数据记录纳入条数");
const ledgerHasKey = Object.prototype.hasOwnProperty.call(ledgerFile().tasks, feedback.id);
assert(ledgerHasKey, "归集后写入该任务的台账键");

await wait(5);
console.log("2. 全是申诉或空白时归集为空，公示任务不归集");
const emptyFeedback = mockApi.createTask({
  name: "2026年04月无扣减反馈",
  dueDate: "2026-04-30",
  templateId: "TPL_GZ_YB",
  templateName: "广州医保（线下）反馈",
  departmentId: 1,
  belongingMonth: "2026-04",
});
localStorage.setItem(STORAGE_KEYS.taskDetails(emptyFeedback.id), JSON.stringify([
  { id: "only-appeal", isRemoved: false, data: { IS_APPEAL: "申诉", VIOLATION_AMOUNT: "10" } },
]));
assert(mockApi.endTask(emptyFeedback.id) === true, "无扣减反馈任务可以结束");
assert(getGeneratedTaskMetaMap()[emptyFeedback.id]?.recordCount === 0, "没有不申诉明细时条数为 0");
assert(Array.isArray(ledgerFile().tasks[emptyFeedback.id]) && ledgerFile().tasks[emptyFeedback.id].length === 0, "空归集仍占位，避免回退成宽松展示");

await wait(5);
const publicity = mockApi.createTask({
  name: "2026年03月院内扣减公示",
  dueDate: "2026-03-31",
  templateId: "TPL_DED",
  templateName: "医保院内扣减",
  departmentId: 1,
  belongingMonth: "2026-03",
});
localStorage.setItem(STORAGE_KEYS.taskDetails(publicity.id), JSON.stringify([
  { id: "pub-no", doNotIssue: true, isRemoved: false, data: { IS_APPEAL: "不申诉", VIOLATION_AMOUNT: "66" } },
]));
assert(isPublicityTask(publicity) === true, "TPL_DED 按模板识别为公示任务");
assert(mockApi.endTask(publicity.id) === true, "公示任务结束不报错");
assert(getGeneratedTaskMetaMap()[publicity.id] === undefined, "公示任务不写入扣减元数据");
assert(!Object.prototype.hasOwnProperty.call(ledgerFile().tasks, publicity.id), "公示任务不写入扣减台账");

const templates = JSON.parse(localStorage.getItem(STORAGE_KEYS.TEMPLATES) || "[]");
templates.push({
  id: "TPL_PUB_CUSTOM",
  name: "自定义明细下发",
  templateType: "医保明细下发",
  status: "ENABLED",
  desc: "校验用",
  creator: "测试",
  taskCount: 0,
  createTime: "2026-12-16 00:00:00",
  fields: [],
});
localStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(templates));
await wait(5);
const customPublicity = mockApi.createTask({
  name: "自定义公示",
  dueDate: "2026-05-31",
  templateId: "TPL_PUB_CUSTOM",
  templateName: "自定义明细下发",
  departmentId: 1,
  belongingMonth: "2026-05",
});
assert(isPublicityTask(customPublicity) === true, "模板类型为医保明细下发时识别为公示任务");

console.log("3. 手动重生成只替换该任务来源，独立手工新增和其他分类保持不变");
const manual = mockApi.addTask("独立手工新增 2026-04", "TPL_DED_CUSTOM", "广州医保（线下）", "2026-04", true, true);
const other = mockApi.addTask("其他分类 2026-04 扣减明细", "TPL_DED_CUSTOM", "其他分类", "2026-04", false, true);
const manualSaved = mockApi.updateTaskDetails(manual.id, [{
  id: "MANUAL_KEEP",
  isRemoved: false,
  data: { IS_APPEAL: "否", VIOLATION_AMOUNT: "12.50", _DATA_SOURCE: "导入新增", _PROJECT_CLASS: "诊疗项目", PATIENT_NAME: "独立导入" },
} as any]);
const otherSaved = mockApi.updateTaskDetails(other.id, [{
  id: "OTHER_KEEP",
  isRemoved: false,
  data: { IS_APPEAL: "否", VIOLATION_AMOUNT: "8.00", _DATA_SOURCE: "导入新增", _PROJECT_CLASS: "诊疗项目", PATIENT_NAME: "其他分类" },
} as any]);
assert(manualSaved.ok === true && otherSaved.ok === true, "已结束的独立扣减任务仍可写入导入明细");
const manualSnapshot = detailSnapshot(manual.id);
const otherSnapshot = detailSnapshot(other.id);
const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.taskDetails(feedback.id)) || "[]");
stored.forEach((record: any) => {
  if (record.id === "keep-plain") record.data.VIOLATION_AMOUNT = "80";
  if (record.id === "keep-no") record.data.IS_APPEAL = "申诉";
});
localStorage.setItem(STORAGE_KEYS.taskDetails(feedback.id), JSON.stringify(stored));
const replaced = replaceTaskDeductionLedger(feedback.id);
assert(Boolean(replaced), "手动重生成返回结果");
const replacedIds = (replaced?.originIds || []).slice().sort();
assert(JSON.stringify(replacedIds) === JSON.stringify(["keep-marked", "keep-plain"]), "重生成去掉改为申诉的明细并保留其余不申诉明细");
const replacedPlain = listDeductionLedger().find((entry) => entry.sourceTaskId === feedback.id && entry.originDetailId === "keep-plain");
assert(Number(replacedPlain?.record?.data?.VIOLATION_AMOUNT) === 80, "重生成使用当前违规金额");
assert(detailSnapshot(manual.id) === manualSnapshot && detailSnapshot(other.id) === otherSnapshot, "重生成不改独立手工新增和其他分类");
const regenerated = await startDeductionGeneration([feedback.id, manual.id, other.id, publicity.id]);
assert(regenerated === true, "手动生成入口完成");
const afterAsync = listDeductionLedger().filter((entry) => entry.sourceTaskId === feedback.id).map((entry) => entry.originDetailId).sort();
assert(JSON.stringify(afterAsync) === JSON.stringify(["keep-marked", "keep-plain"]), "异步重生成仍然只保留该任务当前不申诉明细");
assert(listDeductionLedger().every((entry) => entry.sourceTaskId !== manual.id && entry.sourceTaskId !== other.id), "手工任务不进入反馈来源台账");
assert(detailSnapshot(manual.id) === manualSnapshot && detailSnapshot(other.id) === otherSnapshot, "异步重生成后手工明细仍在");

console.log("4. 删除任务级联清理扣减元数据和来源台账");
mockApi.deleteTask(feedback.id);
assert(getGeneratedTaskMetaMap()[feedback.id] === undefined, "删除后元数据不再包含该任务");
assert(!Object.prototype.hasOwnProperty.call(ledgerFile().tasks, feedback.id), "删除后台账不再包含该任务");
assert(listDeductionLedger().every((entry) => entry.sourceTaskId !== feedback.id), "删除后来源扣减记录被清掉");
assert(mockApi.getTaskById(manual.id)?.businessCategory === "广州医保（线下）", "删除反馈任务不影响独立手工任务");
assert(detailSnapshot(other.id) === otherSnapshot, "删除反馈任务不影响其他分类明细");
assert(localStorage.getItem(DEDUCTION_META_STORAGE_KEY)?.includes(feedback.id) !== true, "元数据存储正文不再出现已删任务");

console.log("5. 默认拆分比例、公示识别、台历 19 类与年份");
assert(DEDUCTION_SPLIT_RATIO.MED_COM === 0.7 && DEDUCTION_SPLIT_RATIO.OTHER === 0.3, "共享拆分常量是 70% / 30%");
const fallbackSplit = resolveDeductionSplit(100, undefined, undefined);
assert(fallbackSplit.med === 70 && fallbackSplit.other === 30, "金额缺失时默认 70/30");
const explicitZero = resolveDeductionSplit(100, 0, 100);
assert(explicitZero.med === 0 && explicitZero.other === 100, "显式 0 不被默认比例覆盖");
const manualRows = generateManualDeductionRecords("其他分类", "2026-09", 1);
const manualMed = Number(manualRows[0]?.data?._DEDUCTION_MED_COM);
const manualAmount = Number(manualRows[0]?.data?.VIOLATION_AMOUNT);
assert(manualAmount > 0 && Math.abs(manualMed / manualAmount - 0.7) < 0.001, "手工药耗明细使用 70% 药耗比例");
const categories = builtinCalendarCategoryNames();
assert(categories.length === 19 && new Set(categories).size === 19, "台历固定 19 个内置分类");
assert(!categories.includes("其他分类") && categories.includes("广州医保（线下）") && categories.includes("增城公医"), "台历包含内置分类且不含其他分类");
const years = buildCalendarYearOptions(["2028-06", "2024"]);
assert(years[0] === "2028" && ["2026", "2025", "2024", "2023", "2028"].every((year) => years.includes(year)), "年份下拉覆盖 2023-2026 和数据中的年份");
const template = mockApi.getTemplates().find((item) => item.id === "TPL_GZ_YB");
const fieldType = (name: string) => template?.fields.find((field) => field.name === name)?.type;
assert(fieldType("HOSPITAL_DAYS") === "NUMBER", "住院天数类型为 NUMBER");
assert(fieldType("MEDICAL_CATEGORY") === "TEXT" && fieldType("HOSPITAL_NO") === "TEXT" && fieldType("REMARK") === "TEXT", "医疗类别、住院号、备注类型为 TEXT");
const templateEditor = readFileSync(new URL("../src/pages/review-template/add-review-template/index.tsx", import.meta.url), "utf8");
assert(!templateEditor.includes('{ name: "ORDER_DEPT_NAME"') && !templateEditor.includes('{ name: "EXEC_DEPT_NAME"'), "标准字段去掉重复的科室名称项");
assert(templateEditor.includes('ORDER_DEPT_NAME: "ORDER_DEPT"') && templateEditor.includes('EXEC_DEPT_NAME: "EXECUTE_DEPT"'), "旧标准字段名仍映射到开单科室和执行科室");

console.log("6. 种子扣减额回退、台账按扣减明细 ID 更新/软删与概览排除公示任务");
assert(computeRecordDeductionAmount({ VIOLATION_AMOUNT: "221.00" }) === 221, "无显式扣减字段的历史种子按 70/30 回退非零总额");
assert(computeRecordDeductionAmount({ VIOLATION_AMOUNT: "200", _DEDUCTION_MED_COM: "0", _DEDUCTION_OTHER: "120" }) === 120, "显式 0 药耗金额不回退覆盖");
await wait(5);
const importTestTask = mockApi.createTask({
  name: "2026年06月台账导入更新校验",
  dueDate: "2026-06-30",
  templateId: "TPL_GZ_YB",
  templateName: "广州医保（线下）反馈",
  departmentId: 1,
  belongingMonth: "2026-06",
});
localStorage.setItem(STORAGE_KEYS.taskDetails(importTestTask.id), JSON.stringify([
  { id: "imp-1", doNotIssue: false, isRemoved: false, fillStatus: 3, data: { IS_APPEAL: "不申诉", VIOLATION_AMOUNT: "100", PATIENT_NAME: "甲" } },
  { id: "imp-2", doNotIssue: true, isRemoved: false, fillStatus: 0, data: { IS_APPEAL: "不申诉", VIOLATION_AMOUNT: "200", PATIENT_NAME: "乙" } },
]));
assert(mockApi.endTask(importTestTask.id) === true, "结束导入校验反馈任务成功");
assert(hasTaskDeductionLedger(importTestTask.id) === true, "已写入独立扣减台账");
const originBeforeImport = detailSnapshot(importTestTask.id);
const beforeImportRecs = loadDeductibleDetailRecords(importTestTask);
const dedId1 = beforeImportRecs[0]?.data?.DEDUCTION_DETAIL_ID;
const dedId2 = beforeImportRecs[1]?.data?.DEDUCTION_DETAIL_ID;
assert(Boolean(dedId1 && dedId2), "台账明细具备可索引的 DEDUCTION_DETAIL_ID");
const updatedOk = updateDeductionLedgerRecord(importTestTask.id, dedId1, (rec) => ({
  ...rec,
  data: { ...rec.data, _DEDUCTION_MED_COM: "50.00", _DEDUCTION_OTHER: "30.00", _DEDUCTION_AMOUNT: "80.00" },
}));
assert(updatedOk === true, "按 DEDUCTION_DETAIL_ID 更新台账明细成功");
const removedOk = updateDeductionLedgerRecord(importTestTask.id, dedId2, (rec) => ({
  ...rec,
  isRemoved: true,
  data: { ...rec.data, IS_INCLUDED_IN_DEDUCTION: "否" },
}));
assert(removedOk === true, "按 DEDUCTION_DETAIL_ID 软删台账明细成功");
const afterImportRecs = loadDeductibleDetailRecords(importTestTask);
assert(afterImportRecs.length === 1 && Number(afterImportRecs[0]?.data?._DEDUCTION_AMOUNT) === 80, "台账更新与软删生效且反映在读取结果");
assert(getGeneratedTaskMetaMap()[importTestTask.id]?.recordCount === 1 && getGeneratedTaskMetaMap()[importTestTask.id]?.totalAmount === 80, "台账更新后同步刷新元数据条数与总额");
assert(detailSnapshot(importTestTask.id) === originBeforeImport, "导入更新台账不修改原反馈任务明细");
const summarySource = readFileSync(new URL("../src/pages/deduction-management/summary.tsx", import.meta.url), "utf8");
assert(summarySource.includes("if (isPublicityTask(t)) return false;"), "扣减概览排除院内扣减公示任务");

if (failed > 0) {
  console.error(`未通过 ${failed} 项`);
  process.exit(1);
}
console.log("全部断言通过");
