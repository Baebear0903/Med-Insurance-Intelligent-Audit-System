import { normalizeAppeal } from "./auditStateMachine";
import { DEDUCTION_SPLIT_RATIO, hasExplicitAmount, resolveDeductionSplit, roundMoney } from "./deductionSplit";
import { mockApi } from "./mockData";
import { getInsuranceCategories } from "./insuranceCategoryStore";
import { isPublicityTask as matchPublicityTask } from "./taskKind";

export interface GeneratedTaskMeta {
  taskId: string;
  taskName: string;
  businessCategory: string;
  belongingMonth: string;
  generatedAt: string;
  recordCount: number;
  totalAmount: number;
}

export interface GenerationProgressState {
  isGenerating: boolean;
  isCompleted: boolean;
  generatingCount: number;
  selectedTaskIds: string[];
}

export interface DeductionLedgerEntry {
  id: string;
  sourceTaskId: string;
  originDetailId: string;
  businessCategory: string;
  belongingMonth: string;
  record: any;
}

interface LedgerFile {
  tasks: Record<string, DeductionLedgerEntry[]>;
}

export const DEDUCTION_META_STORAGE_KEY = "deduction_generation_meta_v1";
export const DEDUCTION_LEDGER_STORAGE_KEY = "deduction_ledger_v1";

const DEFAULT_GENERATED_META: Record<string, GeneratedTaskMeta> = {
  "T_2024_01_GZ": {
    taskId: "T_2024_01_GZ",
    taskName: "2024年01月广州医保线下反馈核查",
    businessCategory: "广州医保（线下）",
    belongingMonth: "2024-01",
    generatedAt: "2024-01-20 10:00:00",
    recordCount: 4,
    totalAmount: 2873.0
  },
  "T_2024_02_GZ": {
    taskId: "T_2024_02_GZ",
    taskName: "2024年02月广州医保线下反馈核查",
    businessCategory: "广州医保（线下）",
    belongingMonth: "2024-02",
    generatedAt: "2024-02-20 10:00:00",
    recordCount: 4,
    totalAmount: 2873.0
  }
};

function readLedgerFile(): LedgerFile {
  if (typeof localStorage === "undefined") return { tasks: {} };
  const raw = localStorage.getItem(DEDUCTION_LEDGER_STORAGE_KEY);
  if (!raw) return { tasks: {} };
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.tasks === "object" && parsed.tasks) {
      return { tasks: parsed.tasks };
    }
  } catch {
    return { tasks: {} };
  }
  return { tasks: {} };
}

function writeLedgerFile(file: LedgerFile) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(DEDUCTION_LEDGER_STORAGE_KEY, JSON.stringify(file));
}

export function listDeductionLedger(): DeductionLedgerEntry[] {
  return Object.values(readLedgerFile().tasks).flat();
}

export function hasTaskDeductionLedger(taskId: string): boolean {
  const ledger = readLedgerFile();
  return Object.prototype.hasOwnProperty.call(ledger.tasks, taskId);
}

/**
 * 统一计算单条有效扣减明细的扣减总额：
 * 1) 若显式填写了药耗或其它金额（含 0），按 resolveDeductionSplit 汇总；
 * 2) 否则若存在显式 _DEDUCTION_AMOUNT，直接使用；
 * 3) 否则按默认 70/30 拆分由 VIOLATION_AMOUNT 推算，避免历史种子显示 0.00。
 */
export function computeRecordDeductionAmount(data: Record<string, any> | null | undefined): number {
  if (!data) return 0;
  const violation = Number(data.VIOLATION_AMOUNT) || 0;
  const hasExplicitSplit = hasExplicitAmount(data._DEDUCTION_MED_COM) || hasExplicitAmount(data._DEDUCTION_OTHER);
  if (hasExplicitSplit) {
    const split = resolveDeductionSplit(violation, data._DEDUCTION_MED_COM, data._DEDUCTION_OTHER);
    return roundMoney(split.med + split.other);
  }
  if (hasExplicitAmount(data._DEDUCTION_AMOUNT)) {
    return roundMoney(Number(data._DEDUCTION_AMOUNT) || 0);
  }
  const split = resolveDeductionSplit(violation, undefined, undefined);
  return roundMoney(split.med + split.other);
}

/**
 * 按扣减明细 ID（或记录 ID）更新或标记删除 deduction_ledger_v1 中的单条台账记录，
 * 不触碰原反馈任务明细，并同步更新元数据中的有效条数与总扣减额。
 */
export function updateDeductionLedgerRecord(
  taskId: string,
  deductionDetailIdOrRecordId: string,
  updater: (record: any) => any,
): boolean {
  const ledger = readLedgerFile();
  const entries = ledger.tasks[taskId];
  if (!Array.isArray(entries)) return false;

  const targetIdx = entries.findIndex(
    (entry) =>
      entry?.record?.data?.DEDUCTION_DETAIL_ID === deductionDetailIdOrRecordId ||
      entry?.record?.id === deductionDetailIdOrRecordId,
  );
  if (targetIdx < 0) return false;

  const updatedRecord = updater(entries[targetIdx].record);
  entries[targetIdx] = {
    ...entries[targetIdx],
    record: updatedRecord,
  };
  ledger.tasks[taskId] = entries;
  writeLedgerFile(ledger);

  if (typeof localStorage !== "undefined") {
    const metaMap = getGeneratedTaskMetaMap();
    if (metaMap[taskId]) {
      const activeRecords = entries
        .map((entry) => entry.record)
        .filter((record) => record?.data && !record.isRemoved && record.data.IS_INCLUDED_IN_DEDUCTION !== "否");
      const totalAmount = roundMoney(
        activeRecords.reduce((sum, record) => sum + computeRecordDeductionAmount(record.data), 0),
      );
      metaMap[taskId] = {
        ...metaMap[taskId],
        recordCount: activeRecords.length,
        totalAmount,
      };
      localStorage.setItem(DEDUCTION_META_STORAGE_KEY, JSON.stringify(metaMap));
    }
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("task_updated"));
  }
  return true;
}

export function getGeneratedTaskMetaMap(): Record<string, GeneratedTaskMeta> {
  if (typeof localStorage === "undefined") return {};
  const raw = localStorage.getItem(DEDUCTION_META_STORAGE_KEY);
  if (!raw) {
    localStorage.setItem(DEDUCTION_META_STORAGE_KEY, JSON.stringify(DEFAULT_GENERATED_META));
    return { ...DEFAULT_GENERATED_META };
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed["T_MANUAL_DEFAULT_01"]) {
      delete parsed["T_MANUAL_DEFAULT_01"];
      localStorage.setItem(DEDUCTION_META_STORAGE_KEY, JSON.stringify(parsed));
    }
    return parsed;
  } catch {
    return { ...DEFAULT_GENERATED_META };
  }
}

export function isTaskGenerated(taskId: string): boolean {
  const map = getGeneratedTaskMetaMap();
  return Boolean(map[taskId]);
}

let runtimeState: GenerationProgressState = {
  isGenerating: false,
  isCompleted: false,
  generatingCount: 0,
  selectedTaskIds: []
};

const listeners = new Set<(state: GenerationProgressState) => void>();

function notifyListeners() {
  listeners.forEach(fn => fn({ ...runtimeState }));
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("deduction_generation_change", { detail: { ...runtimeState } }));
  }
}

export function subscribeGenerationState(callback: (state: GenerationProgressState) => void) {
  listeners.add(callback);
  callback({ ...runtimeState });
  return () => {
    listeners.delete(callback);
  };
}

export function getGenerationState(): GenerationProgressState {
  return { ...runtimeState };
}

export function isDeductibleSourceRecord(record: { isRemoved?: boolean; data?: { IS_APPEAL?: unknown } } | null | undefined): boolean {
  if (!record?.data || record.isRemoved) return false;
  return normalizeAppeal(record.data.IS_APPEAL) === "不申诉";
}

function feedbackTemplates() {
  return mockApi.getTemplates().map((template) => ({
    id: template.id,
    templateType: template.templateType,
  }));
}

export function isEligibleEndedFeedbackTask(task: {
  id: string;
  parentId?: string;
  status?: string;
  templateId?: string;
  isManual?: boolean;
  isDeductionOnly?: boolean;
  businessCategory?: string;
  name?: string;
} | null | undefined): boolean {
  if (!task || task.parentId || task.status !== "END") return false;
  if (task.isManual || task.isDeductionOnly || task.templateId === "TPL_DED_CUSTOM") return false;
  if (task.businessCategory === "其他分类" || (task.name || "").includes("其他分类")) return false;
  if (matchPublicityTask(task, feedbackTemplates())) return false;
  const template = mockApi.getTemplates().find((item) => item.id === task.templateId);
  return template?.templateType === "医保审核反馈";
}

function markGroupUnviewed(taskId: string, businessCategory: string, belongingMonth: string) {
  if (typeof localStorage === "undefined") return;
  const viewedIds = JSON.parse(localStorage.getItem("viewed_deduction_tasks") || "[]");
  const groupId = `${businessCategory}_${belongingMonth}`;
  const updated = Array.isArray(viewedIds)
    ? viewedIds.filter((id: string) => id !== groupId && id !== taskId)
    : [];
  localStorage.setItem("viewed_deduction_tasks", JSON.stringify(updated));
}

/**
 * 按当前明细全量替换该反馈任务来源的扣减台账，不改任务原明细，也不动其他任务的台账。
 * 返回 null 表示该任务不是可归集的已结束反馈任务。
 */
export function replaceTaskDeductionLedger(taskId: string): { count: number; totalAmount: number; originIds: string[] } | null {
  const allTasks = mockApi.getTasks(1, 1000).data;
  const task = allTasks.find((item) => item.id === taskId);
  if (!isEligibleEndedFeedbackTask(task)) return null;

  const allTemplates = mockApi.getTemplates();
  const template = allTemplates.find((item) => item.id === task?.templateId);
  const businessCategory = task?.businessCategory || template?.businessCategory || "广州医保（线下）";
  const belongingMonth = task?.belongingMonth || "2024-03";
  const monthClean = belongingMonth.replace("-", "");
  const taskName = task?.name || "审核任务";
  const configs = getInsuranceCategories();
  const matchedConfig = configs.find((item) => item.categoryName === businessCategory);
  const personCategory = matchedConfig ? matchedConfig.personnelCategory : (businessCategory.includes("异地") ? "异地医保" : "广州医保");
  const onlineOffline = matchedConfig ? matchedConfig.onlineOffline : (businessCategory.includes("线上") ? "线上" : "线下");

  const sourceRecords = (mockApi.getTaskDetailRecords(taskId, true) || []).filter((record: any) => isDeductibleSourceRecord(record));
  let totalDeduction = 0;
  const entries: DeductionLedgerEntry[] = sourceRecords.map((record: any, index: number) => {
    const rawAmount = Number(record.data.VIOLATION_AMOUNT) || 0;
    const violationAmt = roundMoney(rawAmount);
    const isMed = index % 2 === 1;
    const med = isMed ? roundMoney(violationAmt * DEDUCTION_SPLIT_RATIO.MED_COM) : 0;
    const other = roundMoney(violationAmt - med);
    totalDeduction += roundMoney(med + other);
    const orderDept = record.data.ORDER_DEPT || (index % 2 === 0 ? "内科" : "外科");
    const execDept = record.data.EXECUTE_DEPT || (index % 2 === 0 ? "外科" : "内科");
    const dispatchDept = record.data.DISPATCH_DEPT || orderDept;
    const originDetailId = String(record.id || `ORIGIN_${taskId}_${index}`);
    const ledgerRecord = {
      id: `DED_LEDGER_${taskId}_${originDetailId}`,
      doNotIssue: Boolean(record.doNotIssue),
      isRemoved: false,
      data: {
        ...record.data,
        DEDUCTION_DETAIL_ID: `DED_${monthClean}_${originDetailId}`,
        IS_INCLUDED_IN_DEDUCTION: "是",
        ORIGIN_TASK_DETAIL_ID: originDetailId,
        SEQ_NO: String(index + 1),
        _PERSON_CATEGORY: record.data._PERSON_CATEGORY || personCategory,
        _IS_ONLINE: record.data._IS_ONLINE || onlineOffline,
        HOSPITAL_NO: record.data.HOSPITAL_NO || `ZY${monthClean}${200 + index}`,
        PATIENT_NAME: record.data.PATIENT_NAME || "参保人",
        ID_CARD: record.data.ID_CARD || `44010619800101${1000 + index}`,
        ADMIT_DATE: record.data.ADMIT_DATE || `${belongingMonth}-01`,
        DISCHARGE_DATE: record.data.DISCHARGE_DATE || `${belongingMonth}-10`,
        MEDICAL_CATEGORY: record.data.MEDICAL_CATEGORY || "住院",
        PROJECT_NAME: record.data.HOSPITAL_ITEM_NAME || record.data.PROJECT_NAME || (isMed ? "注射用头孢他啶" : "胸部CT平扫"),
        VIOLATION_AMOUNT: violationAmt.toFixed(2),
        VIOLATION_DESC: record.data.VIOLATION_DESC || "过度检查/超限定用药",
        ORDER_DEPT: orderDept,
        EXECUTE_DEPT: execDept,
        DISPATCH_DEPT: dispatchDept,
        DOCTOR_NAME: record.data.DOCTOR_NAME || (index % 2 === 0 ? "赵医生" : "钱医生"),
        _DEDUCTION_TARGET: orderDept,
        VIOLATION_AMOUNT_2: violationAmt.toFixed(2),
        _DEDUCTION_AMOUNT: roundMoney(med + other).toFixed(2),
        _DEDUCTION_MED_COM: med.toFixed(2),
        _DEDUCTION_OTHER: other.toFixed(2),
        _PROJECT_CLASS: isMed ? "西药" : "诊疗项目",
        REMARK: "科室确认接受核减，系统已生成扣减明细",
        IS_APPEAL: "不申诉",
        _DATA_SOURCE: `审核任务自动生成（${taskName}）`,
      },
      evidence: [],
      fillStatus: 2,
      auditStatus: 1,
      submitter: "系统生成",
      updateTime: new Date().toLocaleString(),
      dispatchStatus: "已下发",
    };
    return {
      id: ledgerRecord.id,
      sourceTaskId: taskId,
      originDetailId,
      businessCategory,
      belongingMonth,
      record: ledgerRecord,
    };
  });

  const ledger = readLedgerFile();
  ledger.tasks[taskId] = entries;
  writeLedgerFile(ledger);

  const metaMap = getGeneratedTaskMetaMap();
  const totalAmount = roundMoney(totalDeduction);
  metaMap[taskId] = {
    taskId,
    taskName,
    businessCategory,
    belongingMonth,
    generatedAt: new Date().toLocaleString(),
    recordCount: entries.length,
    totalAmount,
  };
  localStorage.setItem(DEDUCTION_META_STORAGE_KEY, JSON.stringify(metaMap));
  markGroupUnviewed(taskId, businessCategory, belongingMonth);

  return {
    count: entries.length,
    totalAmount,
    originIds: entries.map((entry) => entry.originDetailId),
  };
}

export function collectDeductionsForEndedFeedbackTask(taskId: string) {
  const tasks = mockApi.getTasks(1, 1000).data;
  const current = tasks.find((item) => item.id === taskId);
  const parentId = current?.parentId || taskId;
  return replaceTaskDeductionLedger(parentId);
}

export function clearTaskDeductionSources(taskIds: string[]) {
  const ids = new Set(taskIds);
  const ledger = readLedgerFile();
  ids.forEach((id) => {
    delete ledger.tasks[id];
  });
  writeLedgerFile(ledger);
  if (typeof localStorage === "undefined") return;
  const meta = getGeneratedTaskMetaMap();
  let changed = false;
  ids.forEach((id) => {
    if (meta[id]) {
      delete meta[id];
      changed = true;
    }
  });
  if (changed) {
    localStorage.setItem(DEDUCTION_META_STORAGE_KEY, JSON.stringify(meta));
  }
}

export function loadDeductibleDetailRecords(task: {
  id: string;
  isManual?: boolean;
  isDeductionOnly?: boolean;
  templateId?: string;
  businessCategory?: string;
}): any[] {
  const ledger = readLedgerFile();
  if (Object.prototype.hasOwnProperty.call(ledger.tasks, task.id)) {
    return (ledger.tasks[task.id] || [])
      .map((entry) => entry.record)
      .filter((record) => record?.data && !record.isRemoved && record.data.IS_INCLUDED_IN_DEDUCTION !== "否");
  }
  const details = mockApi.getTaskDetailRecords(task.id, true) || [];
  return details.filter((record: any) => {
    if (!record?.data || record.isRemoved || record.data.IS_INCLUDED_IN_DEDUCTION === "否") return false;
    if (task.isManual || task.isDeductionOnly || task.templateId === "TPL_DED_CUSTOM" || task.businessCategory === "其他分类") {
      return true;
    }
    if (record.data._PROJECT_CLASS) return true;
    return normalizeAppeal(record.data.IS_APPEAL) === "不申诉";
  });
}

export function startDeductionGeneration(taskIds: string[]): Promise<boolean> {
  if (runtimeState.isGenerating) {
    return Promise.reject(new Error("当前有在途的生成任务正在执行，请勿重复操作"));
  }
  if (!taskIds || taskIds.length === 0) {
    return Promise.reject(new Error("请选择至少一个已结束的任务"));
  }

  const allTasks = mockApi.getTasks(1, 1000).data;
  const targetTasks = allTasks.filter((task) => taskIds.includes(task.id) && isEligibleEndedFeedbackTask(task));
  if (targetTasks.length === 0) {
    return Promise.reject(new Error("请选择至少一个已结束的医保审核反馈任务"));
  }

  runtimeState = {
    isGenerating: true,
    isCompleted: false,
    generatingCount: targetTasks.length,
    selectedTaskIds: targetTasks.map((task) => task.id),
  };
  notifyListeners();

  return new Promise((resolve) => {
    setTimeout(() => {
      targetTasks.forEach((task) => {
        replaceTaskDeductionLedger(task.id);
      });
      runtimeState = {
        isGenerating: false,
        isCompleted: true,
        generatingCount: targetTasks.length,
        selectedTaskIds: [],
      };
      notifyListeners();
      window.dispatchEvent(new Event("task_updated"));
      setTimeout(() => {
        if (!runtimeState.isGenerating) {
          runtimeState.isCompleted = false;
          notifyListeners();
        }
      }, 4000);
      resolve(true);
    }, 1200);
  });
}
