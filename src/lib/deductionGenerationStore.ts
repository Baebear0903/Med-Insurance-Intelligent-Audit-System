import { mockApi } from "./mockData";
import { getInsuranceCategories } from "./insuranceCategoryStore";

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

const META_STORAGE_KEY = "deduction_generation_meta_v1";

// Default seed generated tasks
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

export function getGeneratedTaskMetaMap(): Record<string, GeneratedTaskMeta> {
  if (typeof window === "undefined") return {};
  const raw = localStorage.getItem(META_STORAGE_KEY);
  if (!raw) {
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(DEFAULT_GENERATED_META));
    return DEFAULT_GENERATED_META;
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed["T_MANUAL_DEFAULT_01"]) {
      delete parsed["T_MANUAL_DEFAULT_01"];
      localStorage.setItem(META_STORAGE_KEY, JSON.stringify(parsed));
    }
    return parsed;
  } catch {
    return DEFAULT_GENERATED_META;
  }
}

export function isTaskGenerated(taskId: string): boolean {
  const map = getGeneratedTaskMetaMap();
  return Boolean(map[taskId]);
}

// Runtime state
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

/**
 * Generates fresh deduction records for a given task, replacing any old details.
 */
export function generateFreshRecordsForTask(taskId: string): { records: any[]; count: number; totalAmount: number } {
  const allTasks = mockApi.getTasks(1, 1000).data;
  const task = allTasks.find(t => t.id === taskId);
  const taskName = task?.name || "审核任务";
  const allTemplates = mockApi.getTemplates();
  const template = allTemplates.find(tpl => tpl.id === task?.templateId);
  const bc = task?.businessCategory || template?.businessCategory || "广州医保（线下）";
  const month = task?.belongingMonth || "2024-03";
  const monthClean = month.replace("-", "");

  const configs = getInsuranceCategories();
  const matchedConfig = configs.find(c => c.categoryName === bc);
  const personCategory = matchedConfig ? matchedConfig.personnelCategory : (bc.includes("异地") ? "异地医保" : "广州医保");
  const onlineOffline = matchedConfig ? matchedConfig.onlineOffline : (bc.includes("线上") ? "线上" : "线下");

  let sourceRecords = mockApi.getTaskDetailRecords(taskId, true);
  
  if (!sourceRecords || sourceRecords.length === 0) {
    const mNum = parseInt(month.split("-")[1] || "3", 10).toString();
    const depts = ["内科", "外科"];
    const patientNames = ["李伟", "王芳", "张强", "刘洋", "陈静", "杨烁", "黄勇", "周杰", "吴凡", "赵丽", "徐宁", "孙亮"];
    sourceRecords = [];
    for (let i = 0; i < 12; i++) {
      const isNoAppeal = i % 3 === 1;
      const dateMonth = mNum.padStart(2, "0");
      sourceRecords.push({
        id: `D_${mNum}_${i}`,
        data: {
          DOCUMENT_NO: `DOC2024${dateMonth}${i.toString().padStart(3, "0")}`,
          HOSPITAL_NO: `ZY2024${dateMonth}${i.toString().padStart(3, "0")}`,
          PATIENT_NAME: patientNames[i % patientNames.length],
          ID_CARD: `4401061970${dateMonth}01${1000 + i}`,
          ADMIT_DATE: `2024-${dateMonth}-01`,
          DISCHARGE_DATE: `2024-${dateMonth}-10`,
          MEDICAL_CATEGORY: "住院",
          VIOLATION_AMOUNT: ((i + 1) * 110.5).toFixed(2),
          VIOLATION_DESC: i % 2 === 0 ? "高频检查且缺乏指征" : "超医保限定二级用药",
          ORDER_DEPT: depts[i % 2],
          EXECUTE_DEPT: depts[(i + 1) % 2],
          DISPATCH_DEPT: depts[i % 2],
          DOCTOR_NAME: i % 2 === 0 ? "赵医生" : "钱医生",
          IS_APPEAL: isNoAppeal ? "不申诉" : (i % 3 === 0 ? "申诉" : ""),
          HOSPITAL_ITEM_NAME: i % 2 === 0 ? "胸部CT平扫" : "注射用头孢他啶"
        }
      });
    }
  }

  let deductibleSource = sourceRecords.filter((r: any) => {
    if (!r.data) return false;
    return r.data.IS_APPEAL === "不申诉" || r.data.IS_APPEAL === "否";
  });

  if (deductibleSource.length === 0) {
    deductibleSource = sourceRecords.filter((r: any) => r.data && r.data.IS_APPEAL !== "申诉").slice(0, 4);
    if (deductibleSource.length === 0) {
      deductibleSource = sourceRecords.slice(0, 4);
    }
  }

  let totalDeduction = 0;

  const freshRecords = deductibleSource.map((r: any, idx: number) => {
    const rawAmt = Number(r.data.VIOLATION_AMOUNT) || ((idx + 1) * 110.5);
    const violationAmt = Math.round(rawAmt * 100) / 100;
    const isMed = idx % 2 === 1;
    const dMedCom = isMed ? Math.round(violationAmt * 0.7 * 100) / 100 : 0;
    const dOther = Math.round((violationAmt - dMedCom) * 100) / 100;
    const totalItemDeduction = Math.round((dMedCom + dOther) * 100) / 100;

    totalDeduction += totalItemDeduction;

    const orderDept = r.data.ORDER_DEPT || (idx % 2 === 0 ? "内科" : "外科");
    const execDept = r.data.EXECUTE_DEPT || (idx % 2 === 0 ? "外科" : "内科");
    const dispatchDept = r.data.DISPATCH_DEPT || orderDept;
    const dedDetailId = `DED_${monthClean}_${(1000 + idx).toString()}`;

    return {
      id: `DED_REC_${taskId}_${idx}_${Date.now()}`,
      data: {
        ...r.data,
        DEDUCTION_DETAIL_ID: dedDetailId,
        IS_INCLUDED_IN_DEDUCTION: "是",
        ORIGIN_TASK_DETAIL_ID: r.id || `ORIGIN_${taskId}_${idx}`,
        SEQ_NO: (idx + 1).toString(),
        _PERSON_CATEGORY: r.data._PERSON_CATEGORY || personCategory,
        _IS_ONLINE: r.data._IS_ONLINE || onlineOffline,
        HOSPITAL_NO: r.data.HOSPITAL_NO || `ZY${monthClean}${(200 + idx).toString()}`,
        PATIENT_NAME: r.data.PATIENT_NAME || "参保人",
        ID_CARD: r.data.ID_CARD || `44010619800101${1000 + idx}`,
        ADMIT_DATE: r.data.ADMIT_DATE || `${month}-01`,
        DISCHARGE_DATE: r.data.DISCHARGE_DATE || `${month}-10`,
        MEDICAL_CATEGORY: r.data.MEDICAL_CATEGORY || "住院",
        PROJECT_NAME: r.data.HOSPITAL_ITEM_NAME || r.data.PROJECT_NAME || (isMed ? "注射用头孢他啶" : "胸部CT平扫"),
        VIOLATION_AMOUNT: violationAmt.toFixed(2),
        VIOLATION_DESC: r.data.VIOLATION_DESC || "过度检查/超限定用药",
        ORDER_DEPT: orderDept,
        EXECUTE_DEPT: execDept,
        DISPATCH_DEPT: dispatchDept,
        DOCTOR_NAME: r.data.DOCTOR_NAME || (idx % 2 === 0 ? "赵医生" : "钱医生"),
        _DEDUCTION_TARGET: orderDept,
        VIOLATION_AMOUNT_2: violationAmt.toFixed(2),
        _DEDUCTION_AMOUNT: totalItemDeduction.toFixed(2),
        _DEDUCTION_MED_COM: dMedCom.toFixed(2),
        _DEDUCTION_OTHER: dOther.toFixed(2),
        _PROJECT_CLASS: isMed ? "西药" : "诊疗项目",
        REMARK: "科室确认接受核减，系统已生成扣减明细",
        IS_APPEAL: "不申诉",
        _DATA_SOURCE: `审核任务自动生成（${taskName}）`
      },
      evidence: [],
      fillStatus: 2,
      auditStatus: 1,
      submitter: "系统生成",
      updateTime: new Date().toLocaleString(),
      dispatchStatus: "已下发",
      isRemoved: false
    };
  });

  return {
    records: freshRecords,
    count: freshRecords.length,
    totalAmount: Math.round(totalDeduction * 100) / 100
  };
}

/**
 * Starts the deduction generation process for selected tasks.
 * Prevents concurrent execution.
 */
export function startDeductionGeneration(taskIds: string[]): Promise<boolean> {
  if (runtimeState.isGenerating) {
    return Promise.reject(new Error("当前有在途的生成任务正在执行，请勿重复操作"));
  }

  if (!taskIds || taskIds.length === 0) {
    return Promise.reject(new Error("请选择至少一个已结束的任务"));
  }

  const allTasks = mockApi.getTasks(1, 1000).data;
  const targetTasks = allTasks.filter(t => taskIds.includes(t.id));

  runtimeState = {
    isGenerating: true,
    isCompleted: false,
    generatingCount: targetTasks.length,
    selectedTaskIds: taskIds
  };
  notifyListeners();

  return new Promise((resolve) => {
    // 模拟约 1.2 秒的极简后台执行
    setTimeout(() => {
      const metaMap = getGeneratedTaskMetaMap();
      const nowStr = new Date().toLocaleString();

      targetTasks.forEach(task => {
        const { records, count, totalAmount } = generateFreshRecordsForTask(task.id);

        // 替换旧明细
        mockApi.updateTaskDetails(task.id, records);

        const allTemplates = mockApi.getTemplates();
        const tpl = allTemplates.find(tp => tp.id === task.templateId);
        const bc = task.businessCategory || tpl?.businessCategory || "广州医保（线下）";
        const month = task.belongingMonth || "2024-03";

        metaMap[task.id] = {
          taskId: task.id,
          taskName: task.name,
          businessCategory: bc,
          belongingMonth: month,
          generatedAt: nowStr,
          recordCount: count,
          totalAmount
        };

        // 标记为新生成（NEW徽标）
        const viewedIds = JSON.parse(localStorage.getItem("viewed_deduction_tasks") || "[]");
        const groupId = task.isManual ? task.id : `${bc}_${month}`;
        const updatedViewed = viewedIds.filter((id: string) => id !== groupId && id !== task.id);
        localStorage.setItem("viewed_deduction_tasks", JSON.stringify(updatedViewed));
      });

      localStorage.setItem(META_STORAGE_KEY, JSON.stringify(metaMap));

      runtimeState = {
        isGenerating: false,
        isCompleted: true,
        generatingCount: targetTasks.length,
        selectedTaskIds: []
      };
      notifyListeners();
      window.dispatchEvent(new Event("task_updated"));

      // 4秒后清除完成状态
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
