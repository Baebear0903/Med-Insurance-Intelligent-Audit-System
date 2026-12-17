import { isTaskRematching, setTaskRematching, taskBusyReason } from "./taskParsingStore";
import { DEPARTMENTS, Role, TaskWorkflowStatus } from "./constants";
import { generateManualDeductionRecords } from "./manualDeductionHelper";
import {
  buildErrorAnalysis,
  buildScenarioAnalysis,
  collectAppealAttachments,
  contextFromRecord,
  mergeAiFillRecord,
  resolveTriggeredAnalysis,
  type AiDecision,
} from "./aiAnalysisMock";
import {
  BusinessSnapshot,
  DetailLike,
  auditDetail,
  deriveMainTaskStatus,
  deriveSubtaskStatus,
  effectiveDepartmentNames,
  isEffectiveDetail,
  isTerminalDetailStatus,
  isPublicityComplete,
  submitDepartment,
  switchDetailDepartment,
  withdrawDepartment,
  saveDraft,
} from "./auditStateMachine";
import { clearTaskDeductionSources, collectDeductionsForEndedFeedbackTask } from "./deductionGenerationStore";
import { isPublicityTask as matchPublicityTask } from "./taskKind";

export const STORAGE_KEYS = {
  MOCK_DATA_VERSION: "mock_data_version",
  TASKS: "tasks_v27",
  RECORDS: "records_v26",
  TEMPLATES: "templates_v26",
  taskDetails: (taskId: string) => `task_records_v26_${taskId}`,
} as const;

const MOCK_DATA_VERSION = "v38";

if (typeof window !== 'undefined') {
  if (localStorage.getItem(STORAGE_KEYS.MOCK_DATA_VERSION) !== MOCK_DATA_VERSION) {
      // v38 adds optional workflow metadata; preserve v37 user/demo data.
      if (localStorage.getItem(STORAGE_KEYS.MOCK_DATA_VERSION) !== "v37") localStorage.clear();
      localStorage.setItem(STORAGE_KEYS.MOCK_DATA_VERSION, MOCK_DATA_VERSION);
  }
}

export interface Task {
  id: string;
  name: string;
  year: string;
  departmentId: keyof typeof DEPARTMENTS;
  templateId: string;
  templateName: string;
  status: TaskWorkflowStatus;
  creator: string;
  createTime: string;
  updateTime: string;
  dueDate: string;
  parentId?: string;
  aiBatch?: {
    runId: string;
    ids: string[];
    completedIds: string[];
    running: boolean;
    heartbeat: number;
  };
  isAIFilling?: boolean;
  aiFillProgress?: number;
  aiFillTotal?: number;
  businessCategory?: string;
  belongingMonth?: string; // Format: YYYY-MM
  isManual?: boolean;
  isDeductionOnly?: boolean;
  readConfirmed?: boolean;
  departmentName?: string;
}

export interface ReviewRecord {
  id: string;
  taskId: string;
  auditStatus: number;
  fillStatus: number;
  submitter: string;
  submitTime: string;
  auditor: string;
  auditTime: string;
}

export interface TemplateField {
  id: string;
  name: string;
  comment: string;
  type: string;
  length: number;
  decimal: number;
  isPrimaryKey: boolean;
  isNotNull: boolean;
  isRequired: boolean;
  isShow?: boolean;
  adminVisible?: boolean;
  isAuxiliary?: boolean;
  displayName?: string;
  isQueryable: boolean;
  isFeedback: boolean;
  noUpdate: boolean;
  mappedStandardField?: string;
}

export interface ReviewTemplate {
  id: string;
  name: string;
  templateType: "医保审核反馈" | "医保明细下发";
  status: "ENABLED" | "DISABLED";
  desc: string;
  creator: string;
  taskCount: number;
  createTime: string;
  fields: TemplateField[];
  businessCategory?: string;
  dispatchRemark?: string; // "一般明细下发" | "院内扣减公示" | ""
}

const INITIAL_TASKS: Task[] = [
  { id: "T_2024_01_GZ", name: "2024年01月广州医保线下反馈核查", year: "2024", departmentId: 1, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-01", status: "END", creator: "管理员", createTime: "2024-01-01 09:00", updateTime: "2024-01-10 09:00", dueDate: "2024-01-30" },
  { id: "T_2024_01_GZ_0", parentId: "T_2024_01_GZ", name: "2024年01月广州医保线下反馈核查 - 外科", year: "2024", departmentId: 3, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-01", status: "END", creator: "管理员", createTime: "2024-01-01 09:00", updateTime: "2024-01-10 09:00", dueDate: "2024-01-30" },
  { id: "T_2024_01_GZ_1", parentId: "T_2024_01_GZ", name: "2024年01月广州医保线下反馈核查 - 内科", year: "2024", departmentId: 4, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-01", status: "END", creator: "管理员", createTime: "2024-01-01 09:00", updateTime: "2024-01-10 09:00", dueDate: "2024-01-30" },
  { id: "T_2024_01_DED", name: "2024年01月医保院内扣减", year: "2024", departmentId: 1, templateId: "TPL_DED", templateName: "医保院内扣减", belongingMonth: "2024-01", status: "END", creator: "管理员", createTime: "2024-01-20 09:00", updateTime: "2024-01-20 09:00", dueDate: "2024-01-30" },
  { id: "T_2024_01_DED_0", parentId: "T_2024_01_DED", name: "2024年01月医保院内扣减 - 外科", year: "2024", departmentId: 3, templateId: "TPL_DED", templateName: "医保院内扣减", belongingMonth: "2024-01", status: "END", creator: "管理员", createTime: "2024-01-20 09:00", updateTime: "2024-01-22 09:00", dueDate: "2024-01-30" },
  { id: "T_2024_01_DED_1", parentId: "T_2024_01_DED", name: "2024年01月医保院内扣减 - 内科", year: "2024", departmentId: 4, templateId: "TPL_DED", templateName: "医保院内扣减", belongingMonth: "2024-01", status: "END", creator: "管理员", createTime: "2024-01-20 09:00", updateTime: "2024-01-22 09:00", dueDate: "2024-01-30" },

  { id: "T_2024_02_GZ", name: "2024年02月广州医保线下反馈核查", year: "2024", departmentId: 1, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-02", status: "END", creator: "管理员", createTime: "2024-02-01 09:00", updateTime: "2024-02-10 09:00", dueDate: "2024-02-28" },
  { id: "T_2024_02_GZ_0", parentId: "T_2024_02_GZ", name: "2024年02月广州医保线下反馈核查 - 外科", year: "2024", departmentId: 3, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-02", status: "END", creator: "管理员", createTime: "2024-02-01 09:00", updateTime: "2024-02-10 09:00", dueDate: "2024-02-28" },
  { id: "T_2024_02_GZ_1", parentId: "T_2024_02_GZ", name: "2024年02月广州医保线下反馈核查 - 内科", year: "2024", departmentId: 4, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-02", status: "END", creator: "管理员", createTime: "2024-02-01 09:00", updateTime: "2024-02-10 09:00", dueDate: "2024-02-28" },
  { id: "T_2024_02_DED", name: "2024年02月医保院内扣减", year: "2024", departmentId: 1, templateId: "TPL_DED", templateName: "医保院内扣减", belongingMonth: "2024-02", status: "PUBLISH", creator: "管理员", createTime: "2024-02-20 09:00", updateTime: "2024-02-20 09:00", dueDate: "2024-02-28" },
  { id: "T_2024_02_DED_0", parentId: "T_2024_02_DED", name: "2024年02月医保院内扣减 - 外科", year: "2024", departmentId: 3, templateId: "TPL_DED", templateName: "医保院内扣减", belongingMonth: "2024-02", status: "COMPLETE", readConfirmed: true, creator: "管理员", createTime: "2024-02-20 09:00", updateTime: "2024-02-22 09:00", dueDate: "2024-02-28" },
  { id: "T_2024_02_DED_1", parentId: "T_2024_02_DED", name: "2024年02月医保院内扣减 - 内科", year: "2024", departmentId: 4, templateId: "TPL_DED", templateName: "医保院内扣减", belongingMonth: "2024-02", status: "FILLING", readConfirmed: false, creator: "管理员", createTime: "2024-02-20 09:00", updateTime: "2024-02-20 09:00", dueDate: "2024-02-28" },

  { id: "T_2024_03_GZ", name: "2024年03月广州医保线下反馈核查", year: "2024", departmentId: 1, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-03", status: "END", creator: "管理员", createTime: "2024-03-01 09:00", updateTime: "2024-03-10 09:00", dueDate: "2024-03-31" },
  { id: "T_2024_03_GZ_0", parentId: "T_2024_03_GZ", name: "2024年03月广州医保线下反馈核查 - 外科", year: "2024", departmentId: 3, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-03", status: "END", creator: "管理员", createTime: "2024-03-01 09:00", updateTime: "2024-03-10 09:00", dueDate: "2024-03-31" },
  { id: "T_2024_03_GZ_1", parentId: "T_2024_03_GZ", name: "2024年03月广州医保线下反馈核查 - 内科", year: "2024", departmentId: 4, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-03", status: "END", creator: "管理员", createTime: "2024-03-01 09:00", updateTime: "2024-03-10 09:00", dueDate: "2024-03-31" },
  
  { id: "T_2024_04_GZ", name: "2024年04月广州医保线下反馈核查", year: "2024", departmentId: 1, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-04", status: "PUBLISH", creator: "管理员", createTime: "2024-04-01 09:00", updateTime: "2024-04-10 09:00", dueDate: "2024-04-30" },
  { id: "T_2024_04_GZ_0", parentId: "T_2024_04_GZ", name: "2024年04月广州医保线下反馈核查 - 外科", year: "2024", departmentId: 3, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-04", status: "SUBMITTED", creator: "管理员", createTime: "2024-04-01 09:00", updateTime: "2024-04-10 09:00", dueDate: "2024-04-30" },
  { id: "T_2024_04_GZ_1", parentId: "T_2024_04_GZ", name: "2024年04月广州医保线下反馈核查 - 内科", year: "2024", departmentId: 4, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-04", status: "FILLING", creator: "管理员", createTime: "2024-04-01 09:00", updateTime: "2024-04-10 09:00", dueDate: "2024-04-30" },
  
  { id: "T_2024_05_GZ", name: "2024年05月广州医保线下反馈核查", year: "2024", departmentId: 1, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-05", status: "PUBLISH", creator: "管理员", createTime: "2024-05-01 09:00", updateTime: "2024-05-10 09:00", dueDate: "2024-05-31" },
  { id: "T_2024_05_GZ_0", parentId: "T_2024_05_GZ", name: "2024年05月广州医保线下反馈核查 - 外科", year: "2024", departmentId: 3, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-05", status: "FILLING", creator: "管理员", createTime: "2024-05-01 09:00", updateTime: "2024-05-10 09:00", dueDate: "2024-05-31" },
  { id: "T_2024_05_GZ_1", parentId: "T_2024_05_GZ", name: "2024年05月广州医保线下反馈核查 - 内科", year: "2024", departmentId: 4, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-05", status: "FILLING", creator: "管理员", createTime: "2024-05-01 09:00", updateTime: "2024-05-10 09:00", dueDate: "2024-05-31" },
  
  { id: "T_2024_06_GZ", name: "2024年06月广州医保线下反馈核查", year: "2024", departmentId: 1, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-06", status: "CREATE", creator: "管理员", createTime: "2024-06-01 09:00", updateTime: "2024-06-10 09:00", dueDate: "2024-06-30" },
];

const INITIAL_REPORTS: ReviewRecord[] = INITIAL_TASKS.filter(t => t.parentId).map(t => ({
    id: "R_" + t.id,
    taskId: t.id,
    auditStatus: t.status === "END" || t.status === "COMPLETE" ? 3 : (t.status === "SUBMITTED" ? 6 : 0),
    fillStatus: t.status === "END" || t.status === "COMPLETE" ? 3 : (t.status === "SUBMITTED" ? 6 : 0),
    submitter: t.status === "END" || t.status === "SUBMITTED" || t.status === "COMPLETE" ? "医保秘书" : "-",
    submitTime: t.status === "END" || t.status === "SUBMITTED" ? t.updateTime : "-",
    auditor: t.status === "END" ? "管理员" : "-",
    auditTime: t.status === "END" ? t.updateTime : "-"
}));

const INITIAL_TEMPLATES: ReviewTemplate[] = [
  {
    id: "TPL_GZ_YB",
    name: "广州医保（线下）反馈",
    templateType: "医保审核反馈",
    businessCategory: "广州医保（线下）",
    status: "ENABLED",
    desc: "针对广州医保线下反馈的疑点数据进行核查与反馈。",
    creator: "管理员",
    taskCount: 8,
    createTime: "2024-01-01 10:00:00",
    fields: [
      { id: "F_DEPT", name: "DISPATCH_DEPT", comment: "下发科室", type: "VARCHAR", length: 2000, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: true, isFeedback: false, noUpdate: true, isShow: true, displayName: "下发科室", mappedStandardField: "DISPATCH_DEPT" },
      { id: "F_DOC_NO", name: "DOCUMENT_NO", comment: "单据号", type: "VARCHAR", length: 2000, decimal: 0, isPrimaryKey: true, isNotNull: true, isRequired: true, isQueryable: true, isFeedback: false, noUpdate: true, isShow: true, displayName: "单据号" },
      { id: "F_ID_CARD", name: "ID_CARD", comment: "身份证号", type: "VARCHAR", length: 2000, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: true, isFeedback: false, noUpdate: true, isShow: true, displayName: "身份证号" },
      { id: "F_VISIT_NO", name: "VISIT_NO", comment: "就诊号", type: "VARCHAR", length: 2000, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: true, isFeedback: false, noUpdate: true, isShow: true, displayName: "就诊号" },
      { id: "F_PATIENT", name: "PATIENT_NAME", comment: "参保人", type: "VARCHAR", length: 2000, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: true, isFeedback: false, noUpdate: true, isShow: true, displayName: "参保人" },
      { id: "F_DISEASE", name: "DISEASE_NAME", comment: "病种名称", type: "VARCHAR", length: 2000, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "病种名称" },
      { id: "F_HOSP_ITEM", name: "HOSPITAL_ITEM_NAME", comment: "医院项目名称", type: "VARCHAR", length: 2000, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "医院项目名称" },
      { id: "F_PRICE", name: "UNIT_PRICE", comment: "单价", type: "VARCHAR", length: 2000, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "单价" },
      { id: "F_QTY", name: "QUANTITY", comment: "数量", type: "DECIMAL", length: 500, decimal: 2, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "数量" },
      { id: "F_V_DESC", name: "VIOLATION_DESC", comment: "违规描述", type: "VARCHAR", length: 2000, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "违规描述" },
      { id: "F_V_AMT", name: "VIOLATION_AMOUNT", comment: "违规金额", type: "VARCHAR", length: 2000, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "违规金额" },
      { id: "F_ORDER_DEPT", name: "ORDER_DEPT", comment: "开单科室", type: "VARCHAR", length: 100, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: true, isFeedback: false, noUpdate: true, isShow: true, displayName: "开单科室", mappedStandardField: "ORDER_DEPT" },
      { id: "F_EXECUTE_DEPT", name: "EXECUTE_DEPT", comment: "执行科室", type: "VARCHAR", length: 100, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: true, isFeedback: false, noUpdate: true, isShow: true, displayName: "执行科室", mappedStandardField: "EXECUTE_DEPT" },
      { id: "F_DOC", name: "DOCTOR_NAME", comment: "医生", type: "VARCHAR", length: 2000, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "医生" },
      { id: "F_ADMIT", name: "ADMIT_DATE", comment: "入院日期", type: "VARCHAR", length: 2000, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "入院日期" },
      { id: "F_DISCHARGE", name: "DISCHARGE_DATE", comment: "出院日期", type: "DATETIME", length: 500, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "出院日期" },
      { id: "F_DAYS", name: "HOSPITAL_DAYS", comment: "住院天数", type: "NUMBER", length: 500, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "住院天数" },
      { id: "F_MED_TYPE", name: "MEDICAL_CATEGORY", comment: "医疗类别", type: "TEXT", length: 500, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "医疗类别" },
      { id: "F_FEE_DATE", name: "FEE_DATE", comment: "费用日期", type: "VARCHAR", length: 2000, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "费用日期" },
      { id: "F_HOSP_NO", name: "HOSPITAL_NO", comment: "住院号", type: "TEXT", length: 500, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "住院号" },
      { id: "F_APPEAL", name: "IS_APPEAL", comment: "是否申诉", type: "VARCHAR", length: 2000, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: true, isFeedback: true, noUpdate: false, isShow: true, displayName: "是否申诉", mappedStandardField: "IS_APPEAL" },
      { id: "F_REASON", name: "APPEAL_REASON", comment: "医院申诉意见", type: "VARCHAR", length: 2000, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: true, noUpdate: false, isShow: true, displayName: "医院申诉意见", mappedStandardField: "APPEAL_REASON" },
      { id: "F_REMARK", name: "REMARK", comment: "备注", type: "TEXT", length: 500, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "备注" },
      { id: "F_ATTACH", name: "APPEAL_ATTACHMENT", comment: "申诉附件", type: "VARCHAR", length: 2000, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: true, noUpdate: false, isShow: true, displayName: "申诉附件", mappedStandardField: "APPEAL_ATTACHMENT" },
      { id: "F_APPEAL_REMARK", name: "APPEAL_REMARK", comment: "申诉备注", type: "VARCHAR", length: 2000, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: true, noUpdate: true, isShow: true, displayName: "申诉备注", mappedStandardField: "APPEAL_REMARK" },
    ]
  },
  {
    id: "TPL_DED",
    name: "医保院内扣减",
    templateType: "医保明细下发",
    status: "ENABLED",
    dispatchRemark: "院内扣减公示",
    desc: "医保院内扣减台账。",
    creator: "管理员",
    taskCount: 2,
    createTime: "2024-01-20 10:00:00",
    fields: [
      { id: "F_DED_ID", name: "DEDUCTION_DETAIL_ID", comment: "扣减明细ID", type: "VARCHAR", length: 100, decimal: 0, isPrimaryKey: true, isNotNull: false, isRequired: false, isQueryable: true, isFeedback: false, noUpdate: true, isShow: true, displayName: "扣减明细ID" },
      { id: "F_IS_INCLUDED", name: "IS_INCLUDED_IN_DEDUCTION", comment: "是否纳入扣减", type: "VARCHAR", length: 10, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: true, isFeedback: false, noUpdate: false, isShow: true, displayName: "是否纳入扣减" },
      { id: "F_ORIGIN_TASK_ID", name: "ORIGIN_TASK_DETAIL_ID", comment: "原任务明细ID", type: "VARCHAR", length: 100, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "原任务明细ID" },
      { id: "F_DEPT", name: "DISPATCH_DEPT", comment: "下发科室", type: "VARCHAR", length: 100, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: true, isFeedback: false, noUpdate: true, isShow: true, displayName: "下发科室", mappedStandardField: "DISPATCH_DEPT" },
      { id: "F_SEQ", name: "SEQ_NO", comment: "序号", type: "VARCHAR", length: 100, decimal: 0, isPrimaryKey: false, isNotNull: true, isRequired: true, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "序号" },
      { id: "F_PERSON_CAT", name: "_PERSON_CATEGORY", comment: "人员类别", type: "VARCHAR", length: 50, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "人员类别" },
      { id: "F_IS_ONLINE", name: "_IS_ONLINE", comment: "线上/线下", type: "VARCHAR", length: 50, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "线上/线下" },
      { id: "F_HOSP_NO", name: "HOSPITAL_NO", comment: "住院号/门诊号", type: "VARCHAR", length: 50, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: true, isFeedback: false, noUpdate: true, isShow: true, displayName: "住院号/门诊号" },
      { id: "F_PATIENT", name: "PATIENT_NAME", comment: "患者姓名", type: "VARCHAR", length: 100, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: true, isFeedback: false, noUpdate: true, isShow: true, displayName: "患者姓名" },
      { id: "F_ID_CARD", name: "ID_CARD", comment: "证件号码", type: "VARCHAR", length: 50, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "证件号码" },
      { id: "F_ADMIT", name: "ADMIT_DATE", comment: "入院时间", type: "DATE", length: 0, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "入院时间" },
      { id: "F_DISCHARGE", name: "DISCHARGE_DATE", comment: "出院时间", type: "DATE", length: 0, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "出院时间" },
      { id: "F_MED_CAT", name: "MEDICAL_CATEGORY", comment: "医疗类别", type: "VARCHAR", length: 50, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "医疗类别" },
      { id: "F_PROJ", name: "PROJECT_NAME", comment: "扣款项目", type: "VARCHAR", length: 100, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "扣款项目" },
      { id: "F_V_AMT", name: "VIOLATION_AMOUNT", comment: "违规金额（单位：元）", type: "DECIMAL", length: 10, decimal: 2, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "违规金额（单位：元）" },
      { id: "F_V_DESC", name: "VIOLATION_DESC", comment: "扣减原因", type: "VARCHAR", length: 500, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "扣减原因" },
      { id: "F_REL_DEPT", name: "ORDER_DEPT", comment: "涉及科室", type: "VARCHAR", length: 100, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: true, isFeedback: false, noUpdate: true, isShow: true, displayName: "涉及科室" },
      { id: "F_REL_DOC", name: "DOCTOR_NAME", comment: "涉及医生", type: "VARCHAR", length: 100, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: true, isFeedback: false, noUpdate: true, isShow: true, displayName: "涉及医生" },
      { id: "F_DED_TARGET", name: "_DEDUCTION_TARGET", comment: "扣减科室或个人", type: "VARCHAR", length: 100, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "扣减科室或个人" },
      { id: "F_V_AMT2", name: "VIOLATION_AMOUNT_2", comment: "违规金额", type: "DECIMAL", length: 10, decimal: 2, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "违规金额" },
      { id: "F_DED_AMT", name: "_DEDUCTION_AMOUNT", comment: "扣减科室/个人金额", type: "DECIMAL", length: 10, decimal: 2, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "扣减科室/个人金额" },
      { id: "F_DED_MED", name: "_DEDUCTION_MED_COM", comment: "扣减金额（药费/耗材）", type: "DECIMAL", length: 10, decimal: 2, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "扣减金额（药费/耗材）" },
      { id: "F_DED_OTHER", name: "_DEDUCTION_OTHER", comment: "扣减金额（其它）", type: "DECIMAL", length: 10, decimal: 2, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "扣减金额（其它）" },
      { id: "F_PROJ_CLASS", name: "_PROJECT_CLASS", comment: "项目分类", type: "VARCHAR", length: 50, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "项目分类" },
      { id: "F_REMARK", name: "REMARK", comment: "备注", type: "VARCHAR", length: 500, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "备注" },
      { id: "F_APPEAL", name: "IS_APPEAL", comment: "是否申诉/同意扣减", type: "VARCHAR", length: 10, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: true, noUpdate: false, isShow: true, displayName: "是否申诉/同意扣减" },
      { id: "F_DATA_SRC", name: "_DATA_SOURCE", comment: "数据来源", type: "VARCHAR", length: 200, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "数据来源" },
    ]
  }
];

function generateGZRecords(month: string, isAiCompleted: boolean = false) {
    const records = [];
    const depts = ["内科", "外科"];
    const patientNames = ["李伟", "王芳", "张强", "刘洋", "陈静", "杨烁", "黄勇", "周杰", "吴凡", "赵丽", "徐宁", "孙亮"];
    
    for (let i = 0; i < 12; i++) {
        const caseType = i % 3; // 0: 申诉, 1: 不申诉, 2: 无法处理
        const isAppeal = caseType === 0;
        const isNoAppeal = caseType === 1;
        const isUnable = caseType === 2;
        
        const appealVal = isAppeal ? "申诉" : (isNoAppeal ? "不申诉" : "");
        // 申诉情况：申诉原因展示推理结论；不申诉与无法处理情况：申诉原因置空
        const appealReason = isAppeal 
            ? "经智能病历全量分析，患者入院主诉明确且临床生化检验指标相符，符合基本医保限定支付指征，具备合理诊疗依据。" 
            : "";
        const appealAttachment = isAppeal ? `${patientNames[i]}_住院小结及用药记录.pdf` : "";
        // 不申诉情况：申诉备注展示推理结论；无法处理：展示无法处理原因；申诉：展示建议备注
        const appealRemark = isUnable 
            ? "【无法处理】病历系统中未检索到该患者第3日手术麻醉记录单及影像PACS报告原件，关键佐证材料缺失，智能规则无法自动定性，需人工审核判定。" 
            : (isNoAppeal 
                ? "经医保规则库核对，该项目使用超出限定计费频次与单日推荐用量，病历中未查见抢救或特殊指征，违规事实清楚，建议接受核减。" 
                : "建议调取患者住院病程记录与生化检验单进行核验");

        const dateMonth = month.padStart(2, '0');
        // 专门设置孙七(i=2)开单科室为空，周八(i=3)执行科室为空，以便直观测试与验证切换空科室时的二次确认流程
        const orderDept = i === 2 ? "" : depts[i % 2];
        const execDept = i === 3 ? "" : depts[(i + 1) % 2];
        // 默认下发科室赋值逻辑：默认按照开单科室，如果开单科室为空取执行科室
        const dispatchDept = (orderDept && orderDept.trim()) ? orderDept : (execDept || "");
        
        records.push({
            id: `D_${month}_${i}`,
            data: { 
                DOCUMENT_NO: `DOC2024${dateMonth}${i.toString().padStart(3, '0')}`,
                HOSPITAL_NO: `ZY2024${dateMonth}${i.toString().padStart(3, '0')}`, 
                PATIENT_NAME: patientNames[i], 
                ID_CARD: `4401061970${dateMonth}01${1000 + i}`, 
                VISIT_NO: `VZ2024${dateMonth}${i.toString().padStart(3, '0')}`,
                ADMIT_DATE: `2024-${dateMonth}-01`, 
                DISCHARGE_DATE: `2024-${dateMonth}-10`, 
                MEDICAL_CATEGORY: "住院", 
                VIOLATION_AMOUNT: ((i + 1) * 110.5).toString(), 
                VIOLATION_DESC: "高频检查", 
                ORDER_DEPT: orderDept, 
                EXECUTE_DEPT: execDept,
                DOCTOR_NAME: i % 2 === 0 ? "赵医生" : "钱医生", 
                DISPATCH_DEPT: dispatchDept, 
                IS_APPEAL: isAiCompleted ? appealVal : "", 
                APPEAL_REASON: isAiCompleted ? appealReason : "", 
                APPEAL_ATTACHMENT: isAiCompleted ? appealAttachment : "", 
                APPEAL_REMARK: isAiCompleted ? appealRemark : "",
                REMARK: "",
                DISEASE_NAME: i % 2 === 0 ? "上呼吸道感染" : "高血压",
                HOSPITAL_ITEM_NAME: i % 2 === 0 ? "静脉采血" : "胸部CT",
                UNIT_PRICE: "110.5",
                QUANTITY: (i + 1),
                HOSPITAL_DAYS: "9",
                FEE_DATE: `2024-${dateMonth}-05`,
            }, 
            ...(isAiCompleted ? {
                aiResult: {
                    IS_APPEAL: appealVal,
                    APPEAL_REASON: appealReason,
                    APPEAL_ATTACHMENT: appealAttachment,
                    APPEAL_REMARK: appealRemark
                },
                isAiFilled: true,
                evidence: appealAttachment ? [appealAttachment] : [],
                fillStatus: appealVal ? 1 : 0,
                auditStatus: appealVal ? 1 : 0,
                submitter: "系统", 
                updateTime: `2024-${dateMonth}-15 14:00`,
            } : {
                isAiFilled: false,
                evidence: [],
                fillStatus: 0,
                auditStatus: 0,
                submitter: "-", 
                updateTime: "-", 
            }),
            dispatchStatus: "已下发" 
        });
    }
    return records;
}

function generateDEDRecords(month: string, isAiCompleted: boolean = false) {
    const records = [];
    const depts = ["内科", "外科"];
    const patientNames = ["王伟", "李芳", "张明", "刘燕", "陈强", "杨帆", "黄渤", "周迅", "吴京", "赵薇", "徐峥", "孙红雷"];
    
    for (let i = 0; i < 12; i++) {
        const isAppeal = i % 3 === 0;
        const isNoAppeal = i % 3 === 1;
        const appealVal = isAppeal ? "申诉" : (isNoAppeal ? "不申诉" : "");
        const dateMonth = month.padStart(2, '0');

        const _PERSON_CATEGORY = "广州医保";
        const _IS_ONLINE = "线下";
        
        const orderDept = depts[i % 2];
        const execDept = depts[(i + 1) % 2];
        const dispatchDept = (orderDept && orderDept.trim()) ? orderDept : (execDept || "");
        
        records.push({
            id: `DED_${month}_${i}`,
            data: { 
                SEQ_NO: (i + 1).toString(),
                HOSPITAL_NO: `ZY2024${dateMonth}${i.toString().padStart(3, '0')}`, 
                PATIENT_NAME: patientNames[i], 
                ID_CARD: `4401061970${dateMonth}01${2000 + i}`, 
                ADMIT_DATE: `2024-${dateMonth}-01`, 
                DISCHARGE_DATE: `2024-${dateMonth}-10`, 
                MEDICAL_CATEGORY: "住院", 
                PROJECT_NAME: i % 2 === 0 ? "血常规" : "CT", 
                VIOLATION_AMOUNT: (i + 1) * 110.5, 
                VIOLATION_DESC: "高频检查", 
                ORDER_DEPT: orderDept, 
                EXECUTE_DEPT: execDept, 
                DISPATCH_DEPT: dispatchDept, 
                DOCTOR_NAME: i % 2 === 0 ? "王大夫" : "李大夫", 
                IS_APPEAL: isAiCompleted ? appealVal : "", 
                REMARK: "",
                
                // --- 后台数据治理补充的业务字段 ---
                _PERSON_CATEGORY: _PERSON_CATEGORY,
                _IS_ONLINE: _IS_ONLINE,
                _DEDUCTION_TARGET: depts[i % 2], // 扣减科室或个人
                VIOLATION_AMOUNT_2: (i + 1) * 110.5, // 违规金额
                _DEDUCTION_AMOUNT: (i + 1) * 110.5, // 扣减科室金额
                _DEDUCTION_MED_COM: i % 2 === 0 ? 0 : 50, // 扣减金额(药耗)
                _DEDUCTION_OTHER: i % 2 === 0 ? (i + 1) * 110.5 : (i + 1) * 110.5 - 50, // 扣减金额(其他)
                _PROJECT_CLASS: i % 2 === 0 ? "诊疗项目" : "耗材",
                _DATA_SOURCE: `2024年${dateMonth}月医保院内扣减公示`
            }, 
            evidence: [], 
            fillStatus: isAiCompleted && appealVal ? 1 : 0,
            auditStatus: isAiCompleted && appealVal ? 1 : 0, 
            submitter: isAiCompleted ? "系统" : "-", 
            updateTime: isAiCompleted ? `2024-${dateMonth}-20 14:00` : "-", 
            dispatchStatus: "已下发" 
        });
    }
    return records;
}

function withSeedAi(record: any, scenario: AiDecision | "error", applyDraft: boolean) {
    const analysis = scenario === "error"
      ? buildErrorAnalysis()
      : buildScenarioAnalysis(scenario, contextFromRecord(record));
    if (!applyDraft) {
      const evidence = scenario === "APPEAL"
        ? collectAppealAttachments(analysis, Array.isArray(record.evidence) ? record.evidence : [])
        : (record.evidence || []);
      return { ...record, aiAnalysis: analysis, evidence };
    }
    return mergeAiFillRecord(record, analysis, false).record;
}

const ALL_MOCK_DETAILS: Record<string, any[]> = {
    "task_records_T_2024_01_GZ": generateGZRecords("1", true).map((r, i) => i % 3 === 0 ? { ...r, fillStatus: 4, auditStatus: 4 } : { ...r, fillStatus: 3, auditStatus: 3 }).map((r, i) => i === 11 ? { ...r, doNotIssue: true } : r).map((r, i) => {
      if (i === 0) return withSeedAi(r, "APPEAL", false);
      if (i === 1) return withSeedAi(r, "NO_APPEAL", false);
      if (i === 2) return withSeedAi(r, "UNABLE", false);
      return r;
    }),
    "task_records_T_2024_02_GZ": generateGZRecords("2", true).map((r, i) => i % 3 === 0 ? { ...r, fillStatus: 4, auditStatus: 4 } : { ...r, fillStatus: 3, auditStatus: 3 }).map((r, i) => i === 11 ? { ...r, doNotIssue: true } : r),
    "task_records_T_2024_03_GZ": generateGZRecords("3", true).map((r, i) => i % 3 === 0 ? { ...r, fillStatus: 4, auditStatus: 4 } : { ...r, fillStatus: 3, auditStatus: 3 }).map((r, i) => i === 11 ? { ...r, doNotIssue: true } : r),
    "task_records_T_2024_04_GZ": generateGZRecords("4", false).map((r, i) => {
      if (r.data.DISPATCH_DEPT === "内科") {
        return { ...r, fillStatus: 0, auditStatus: 0, submitter: "-", submitTime: "-", auditor: "-", auditTime: "-" };
      }
      const appeal = i % 2 === 0 ? "申诉" : "不申诉";
      const reason = i % 2 === 0 ? "经外科科室复核，患者术后指征明确，符合用药与检查规范。" : "";
      const remark = i % 2 === 0 ? "已调取住院小结，请医保办复核" : "经科室核对无误，该项目使用超出单日限额，确认接受核减。";
      const attachment = i % 2 === 0 ? `${r.data.PATIENT_NAME}_住院小结及用药记录.pdf` : "";
      return {
        ...r,
        fillStatus: 6,
        auditStatus: 6,
        manuallyEdited: true,
        statusBeforeSubmit: 2,
        submitSnapshot: { isAppeal: appeal, appealReason: reason, appealRemark: remark, attachment },
        submitter: "医保秘书",
        submitTime: "2024-04-15 14:00",
        data: { ...r.data, IS_APPEAL: appeal, APPEAL_REASON: reason, APPEAL_REMARK: remark, APPEAL_ATTACHMENT: attachment },
        evidence: attachment ? [attachment] : [],
      };
    }).map((r, i) => i === 11 ? { ...r, doNotIssue: true } : r),
    "task_records_T_2024_05_GZ": generateGZRecords("5", false).map((r, i) => r.data.DISPATCH_DEPT === "内科" ? {
      ...r,
      fillStatus: 2,
      auditStatus: 2,
      manuallyEdited: true,
      submitter: "医保秘书",
      submitTime: "2024-05-15 14:00",
      auditor: "-",
      auditTime: "-",
      data: {
        ...r.data,
        IS_APPEAL: i % 2 === 0 ? "申诉" : "不申诉",
        APPEAL_REASON: i % 2 === 0 ? "临床诊疗指征明确" : "",
        APPEAL_REMARK: i % 2 === 0 ? "" : "接受核减",
      }
    } : {
      ...r,
      fillStatus: 0,
      auditStatus: 0,
      submitter: "-",
      submitTime: "-",
      auditor: "-",
      auditTime: "-"
    }).map((r, i) => i === 11 ? { ...r, doNotIssue: true } : r).map((r, i) => {
      if (r.doNotIssue) return r;
      if (r.manuallyEdited) {
        if (i === 4) return withSeedAi(r, "NO_APPEAL", false);
        if (i === 6) return withSeedAi(r, "UNABLE", false);
        if (i === 8) return withSeedAi(r, "APPEAL", false);
        return r;
      }
      if (i === 1) return withSeedAi(r, "APPEAL", true);
      if (i === 3) return withSeedAi(r, "NO_APPEAL", true);
      if (i === 5) return withSeedAi(r, "UNABLE", true);
      if (i === 9) return withSeedAi(r, "error", false);
      return r;
    }),
    "task_records_T_2024_06_GZ": generateGZRecords("6", false).map((r) => ({ ...r, fillStatus: 0, auditStatus: 0, submitter: "-", submitTime: "-", auditor: "-", auditTime: "-" })).map((r, i) => i === 11 ? { ...r, doNotIssue: true } : r),
};

ALL_MOCK_DETAILS["task_records_T_2024_01_DED"] = generateDEDRecords("1", true).map((r, i) => i === 11 ? { ...r, doNotIssue: true } : r);
ALL_MOCK_DETAILS["task_records_T_2024_02_DED"] = generateDEDRecords("2", false).map((r, i) => i === 11 ? { ...r, doNotIssue: true } : r);
ALL_MOCK_DETAILS["task_records_T_MANUAL_DEFAULT_01"] = generateManualDeductionRecords("其他分类", "2024-03", 6);

const DEPT_ID_BY_NAME: Record<string, Task["departmentId"]> = {
  医保办: 1,
  外科: 3,
  内科: 4,
};

function notifyTasksUpdated() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("task_updated"));
}

function readTasks(): Task[] {
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.TASKS) || "null");
  return Array.isArray(stored) ? stored : INITIAL_TASKS.map((task) => ({ ...task }));
}

function writeTasks(tasks: Task[]) {
  localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
}

function childDepartmentName(task: Task): string {
  return task.departmentName || DEPARTMENTS[task.departmentId] || "";
}

export function isPublicityTask(task: { templateId?: string } | null | undefined): boolean {
  if (typeof localStorage === "undefined") return matchPublicityTask(task, []);
  const templates = JSON.parse(localStorage.getItem(STORAGE_KEYS.TEMPLATES) || "null") as ReviewTemplate[] | null;
  return matchPublicityTask(task, Array.isArray(templates) ? templates : []);
}

function isIndependentDeductionTask(task: Task | undefined): boolean {
  if (!task) return false;
  return Boolean(
    task.isManual ||
    task.isDeductionOnly ||
    task.templateId === "TPL_DED_CUSTOM" ||
    task.businessCategory === "其他分类"
  );
}

function resolveParentId(taskId: string, tasks = readTasks()): string {
  const task = tasks.find((item) => item.id === taskId);
  return task?.parentId || taskId;
}

type StoredDetail = DetailLike & { standardVisit?: Record<string, string> };

function readDetails(parentId: string): StoredDetail[] {
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.taskDetails(parentId)) || "null");
  if (Array.isArray(stored)) return stored;
  const seeded = ALL_MOCK_DETAILS[`task_records_${parentId}`];
  return Array.isArray(seeded) ? seeded.map((record) => ({ ...record })) : [];
}

function writeDetails(parentId: string, records: DetailLike[]) {
  localStorage.setItem(STORAGE_KEYS.taskDetails(parentId), JSON.stringify(records));
}

function ensureChild(tasks: Task[], parent: Task, department: string): Task {
  const existing = tasks.find((task) => task.parentId === parent.id && childDepartmentName(task) === department);
  if (existing) return existing;
  const departmentId = DEPT_ID_BY_NAME[department] ?? 1;
  const child: Task = {
    id: `${parent.id}_${departmentId}_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    name: `${parent.name} - ${department}`,
    year: parent.year,
    departmentId,
    departmentName: DEPT_ID_BY_NAME[department] ? undefined : department,
    templateId: parent.templateId,
    templateName: parent.templateName,
    status: "FILLING",
    creator: parent.creator,
    createTime: parent.createTime,
    updateTime: new Date().toLocaleString(),
    dueDate: parent.dueDate,
    parentId: parent.id,
    belongingMonth: parent.belongingMonth,
    readConfirmed: false,
  };
  tasks.push(child);
  return child;
}

function refreshTaskAggregate(taskId: string) {
  const tasks = readTasks();
  const parentId = resolveParentId(taskId, tasks);
  const parent = tasks.find((task) => task.id === parentId);
  if (!parent || parent.parentId) return;
  const stamp = new Date().toLocaleString();
  if (parent.status === "END") {
    tasks.forEach((task) => {
      if (task.parentId === parent.id) {
        task.status = "END";
        task.updateTime = stamp;
      }
    });
    writeTasks(tasks);
    notifyTasksUpdated();
    return;
  }
  if (parent.status === "CREATE") {
    notifyTasksUpdated();
    return;
  }
  const details = readDetails(parent.id);
  const names = effectiveDepartmentNames(details);
  const nextTasks = tasks.filter((task) => task.parentId !== parent.id || names.includes(childDepartmentName(task)));
  names.forEach((name) => ensureChild(nextTasks, parent, name));
  const currentParent = nextTasks.find((task) => task.id === parent.id);
  if (!currentParent) return;
  if (isPublicityTask(currentParent)) {
    const children = nextTasks.filter(task => task.parentId === currentParent.id);
    children.forEach(child => {
      child.status = child.readConfirmed ? "COMPLETE" : "FILLING";
      child.updateTime = stamp;
    });
    currentParent.status = isPublicityComplete(children.map(child => !!child.readConfirmed)) ? "COMPLETE" : "PUBLISH";
    currentParent.updateTime = stamp;
  } else {
    const subtaskStatuses = names.map((name) => {
      const deptDetails = details.filter((record) => String(record.data?.DISPATCH_DEPT ?? "").trim() === name);
      const status = deriveSubtaskStatus(deptDetails, false) ?? "FILLING";
      const child = nextTasks.find((task) => task.parentId === currentParent.id && childDepartmentName(task) === name);
      if (child) {
        child.status = status;
        child.updateTime = stamp;
      }
      return status;
    });
    currentParent.status = deriveMainTaskStatus({ status: currentParent.status, issued: true }, subtaskStatuses);
    currentParent.updateTime = stamp;
  }
  writeTasks(nextTasks);
  notifyTasksUpdated();
}

function replaceDetailsById(all: DetailLike[], updated: DetailLike[]): DetailLike[] {
  const byId = new Map(updated.map((record) => [record.id, record]));
  return all.map((record) => byId.get(record.id) ?? record);
}

function actorBlocked(role?: Role): string | null {
  if (role === "INSURANCE_ADMIN") return "医保管理员不能代提交或代撤回";
  return null;
}

const activeIntervals: Record<string, ReturnType<typeof setInterval>> = {};

function aiEligible(record: DetailLike) {
  return isEffectiveDetail(record) && !record.manuallyEdited && [0, 1, 51, 52].includes(Number(record.fillStatus));
}

function aiCompleted(record: DetailLike & { aiAnalysis?: { status?: string } }) {
  return record.aiAnalysis?.status === "success" || (!record.aiAnalysis && (record.isAiFilled || record.fillStatus === 1));
}

function stopAiTimer(taskId: string) {
  clearInterval(activeIntervals[taskId]);
  delete activeIntervals[taskId];
}

export interface VisitRematchSummary {
  total: number;
  matched: number;
  unmatched: number;
  changedDepartments: number;
  skippedTerminal: number;
}

function departmentResolver() {
  // Same defaults as MappingConfig, which lazily initializes these keys on first visit.
  const defaultRegular = [
    { sourceName: "心内", targetName: "心血管内科" }, { sourceName: "神外", targetName: "神经外科" },
    { sourceName: "普外", targetName: "普通外科" }, { sourceName: "呼吸", targetName: "呼吸内科" },
  ];
  const defaultSpecial = ["重症医学科", "妇产科", "儿科", "急诊医学科"].map(deptName => ({ deptName, isSpecial: true }));
  const regular = JSON.parse(localStorage.getItem("regular_mapping_rules_v5") || "null") as Array<{ sourceName: string; targetName: string }> | null;
  const special = JSON.parse(localStorage.getItem("special_mapping_rules_v3") || "null") as Array<{ deptName: string; isSpecial: boolean }> | null;
  return (data: DetailLike["data"], snapshot?: StoredDetail["standardVisit"]) => {
    const field = (key: string) => String(data?.[key] ?? "").trim() || snapshot?.[key]?.trim() || "";
    const source = field("ORDER_DEPT") || field("EXECUTE_DEPT");
    const target = (regular ?? defaultRegular).find(rule => rule.sourceName === source)?.targetName || source;
    const useDoctor = (special ?? defaultSpecial).some(rule => rule.isSpecial && (rule.deptName === source || rule.deptName === target));
    return useDoctor ? field("ORDER_DOC_DEPT") : target;
  };
}

export const mockApi = {
  getAIFillProgress: (taskId: string) => {
    const tasks = readTasks();
    const parentId = resolveParentId(taskId, tasks);
    const batch = tasks.find(task => task.id === parentId)?.aiBatch;
    const records = readDetails(parentId);
    // Keep the run's scope stable when a user fills a queued record manually.
    const ids = batch?.ids.filter(id => records.some(record => record.id === id && isEffectiveDetail(record))) || [];
    const completed = ids.filter(id => batch?.completedIds.includes(id)).length;
    return { visible: !!batch, total: ids.length, completed,
      active: !!batch?.running && Date.now() - batch.heartbeat < 2000 && completed < ids.length };
  },
  startAIFill: (taskId: string, restart = false) => {
    const tasks = readTasks();
    const parentId = resolveParentId(taskId, tasks);
    const parent = tasks.find(task => task.id === parentId);
    const reason = taskBusyReason(parentId);
    if (reason) return { ok: false, reason };
    if (!parent || parent.status === "END" || isPublicityTask(parent)) return { ok: false, reason: "当前任务不能 AI 填报" };
    const records = readDetails(parentId);
    const ids = records.filter(aiEligible).map(record => String(record.id));
    const previous = parent.aiBatch;
    const continuing = !restart && !!previous;
    const scope = continuing ? [...new Set([...previous.ids, ...ids])].filter(id => records.some(record => record.id === id && isEffectiveDetail(record))) : ids;
    const completedIds = restart ? [] : scope.filter(id => previous?.ids.includes(id) ? previous.completedIds.includes(id) : aiCompleted(records.find(record => record.id === id)!));
    const runId = `${Date.now()}-${Math.random()}`;
    parent.aiBatch = { runId, ids: scope, completedIds, running: completedIds.length < scope.length, heartbeat: Date.now() };
    writeTasks(tasks);
    stopAiTimer(parentId);
    if (parent.aiBatch.running) {
      activeIntervals[parentId] = setInterval(() => {
        const latestTasks = readTasks();
        const latest = latestTasks.find(task => task.id === parentId);
        const batch = latest?.aiBatch;
        if (!latest || latest.status === "END" || taskBusyReason(parentId) || !batch?.running || batch.runId !== runId) {
          stopAiTimer(parentId);
          return;
        }
        const current = readDetails(parentId);
        const id = batch.ids.find(id => !batch.completedIds.includes(id));
        const index = current.findIndex(record => record.id === id);
        if (index >= 0 && isEffectiveDetail(current[index])) {
          const record = current[index];
          const analysis = resolveTriggeredAnalysis(record);
          const merged = mergeAiFillRecord(record, analysis, false).record;
          // AI history is retained, but manual content and attachment lists win.
          if (record.manuallyEdited || !aiEligible(record)) merged.evidence = record.evidence;
          current[index] = merged;
          writeDetails(parentId, current);
          if (analysis.status === "error") batch.running = false;
          else batch.completedIds.push(id!);
        } else if (id) {
          batch.completedIds.push(id);
        }
        batch.heartbeat = Date.now();
        if (batch.completedIds.length >= batch.ids.length) batch.running = false;
        writeTasks(latestTasks);
        refreshTaskAggregate(parentId);
        if (!batch.running) stopAiTimer(parentId);
      }, 500);
    }
    notifyTasksUpdated();
    return { ok: true };
  },
  runSingleAiFill: (taskId: string, recordId: string) => {
    const busyReason = taskBusyReason(taskId);
    if (busyReason) return { ok: false as const, reason: busyReason };
    const tasks = readTasks();
    const parentId = resolveParentId(taskId, tasks);
    const parent = tasks.find((task) => task.id === parentId);
    if (!parent) return { ok: false as const, reason: "未找到任务" };
    if (parent.status === "END") return { ok: false as const, reason: "任务已结束，不能 AI 填报" };
    const details = readDetails(parentId);
    const index = details.findIndex((item) => item.id === recordId);
    if (index < 0) return { ok: false as const, reason: "未找到明细" };
    const current = details[index] as any;
    const analysis = resolveTriggeredAnalysis(current);
    const merged = mergeAiFillRecord(current, analysis, false);
    if (current.manuallyEdited || !aiEligible(current)) merged.record.evidence = current.evidence;
    details[index] = merged.record;
    writeDetails(parentId, details);
    refreshTaskAggregate(parentId);
    return { ok: true as const, record: merged.record, draftApplied: merged.draftApplied };
  },
  abortAIFill: (taskId: string) => {
    const tasks = readTasks();
    const parentId = resolveParentId(taskId, tasks);
    stopAiTimer(parentId);
    const batch = tasks.find(task => task.id === parentId)?.aiBatch;
    if (batch) batch.running = false;
    writeTasks(tasks);
    notifyTasksUpdated();
  },
  completeAIFill: () => {},
  resetData: () => {
    Object.keys(activeIntervals).forEach(stopAiTimer);
    readTasks().filter(task => !task.parentId && isTaskRematching(task.id)).forEach(task => setTaskRematching(task.id, false));
    const staleKeys: string[] = [];
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key) continue;
      if (
        key === STORAGE_KEYS.TASKS ||
        key === STORAGE_KEYS.RECORDS ||
        key === STORAGE_KEYS.TEMPLATES ||
        key.startsWith("task_records_")
      ) {
        staleKeys.push(key);
      }
    }
    staleKeys.forEach((key) => localStorage.removeItem(key));
    localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(INITIAL_TASKS));
    localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(INITIAL_REPORTS));
    localStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(INITIAL_TEMPLATES));
    Object.keys(ALL_MOCK_DETAILS).forEach((key) => {
      const taskId = key.replace("task_records_", "");
      localStorage.setItem(STORAGE_KEYS.taskDetails(taskId), JSON.stringify(ALL_MOCK_DETAILS[key]));
    });
    localStorage.setItem(STORAGE_KEYS.MOCK_DATA_VERSION, MOCK_DATA_VERSION);
    window.dispatchEvent(new Event("task_updated"));
  },

  getTasks: (page = 1, pageSize = 10, filters: any = {}): { data: Task[], total: number } => {
    let tasks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TASKS) || "null");
    
    if (!tasks) {
      tasks = INITIAL_TASKS;
      localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
      localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(INITIAL_REPORTS));
      localStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(INITIAL_TEMPLATES));
      Object.keys(ALL_MOCK_DETAILS).forEach(key => {
         const newKey = STORAGE_KEYS.taskDetails(key.replace("task_records_", ""));
         localStorage.setItem(newKey, JSON.stringify(ALL_MOCK_DETAILS[key]));
      });
    } else {
      tasks = tasks.filter((t: Task) => t.id !== "T_MANUAL_DEFAULT_01");
    }

    let filtered = [...tasks].sort((a, b) => new Date(b.createTime).getTime() - new Date(a.createTime).getTime());
    if (filters.name) {
      filtered = filtered.filter((t:any) => t.name.includes(filters.name));
    }
    if (filters.creator) {
      filtered = filtered.filter((t:any) => t.creator.includes(filters.creator));
    }
    if (filters.status) {
      filtered = filtered.filter((t:any) => t.status === filters.status);
    }
    if (filters.templateId) {
      filtered = filtered.filter((t:any) => t.templateId === filters.templateId);
    }

    const start = (page - 1) * pageSize;
    return {
      data: filtered.slice(start, start + pageSize),
      total: filtered.length
    };
  },

  getTaskById: (id: string): Task | null => {
    let tasks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TASKS) || "null");
    if (!tasks) tasks = INITIAL_TASKS;
    const task = tasks.find((t: Task) => t.id === id);
    if (!task) return null;
    
    return task;
  },

  getReviewRecords: (taskId?: string): ReviewRecord[] => {
    let records = JSON.parse(localStorage.getItem(STORAGE_KEYS.RECORDS) || "null");
    if (!records) records = INITIAL_REPORTS;
    if (taskId) {
      return records.filter((r: ReviewRecord) => r.taskId === taskId);
    }
    return records;
  },

  getTemplates: (search = "", status?: string, typeFilter?: string): ReviewTemplate[] => {
    let templates = JSON.parse(localStorage.getItem(STORAGE_KEYS.TEMPLATES) || "null");
    if (!templates) {
      templates = INITIAL_TEMPLATES;
    } else {
      // patch dispatchRemark for existing templates
      let modified = false;
      templates.forEach((t: ReviewTemplate) => {
        if (t.name === "医保院内扣减" && !("dispatchRemark" in t)) {
          t.dispatchRemark = "院内扣减公示";
          modified = true;
        }
        if (t.templateType === "医保审核反馈") {
          const orderField = t.fields.find(f => f.name === "ORDER_DEPT");
          if (orderField) {
            if (orderField.comment !== "开单科室" || orderField.displayName !== "开单科室") {
              orderField.comment = "开单科室";
              orderField.displayName = "开单科室";
              orderField.isQueryable = true;
              modified = true;
            }
          } else {
            t.fields.push({
              id: "F_ORDER_DEPT_" + t.id,
              name: "ORDER_DEPT",
              comment: "开单科室",
              type: "VARCHAR",
              length: 100,
              decimal: 0,
              isPrimaryKey: false,
              isNotNull: false,
              isRequired: false,
              isShow: true,
              displayName: "开单科室",
              isQueryable: true,
              isFeedback: false,
              noUpdate: true,
              mappedStandardField: "ORDER_DEPT"
            });
            modified = true;
          }

          const execField = t.fields.find(f => f.name === "EXECUTE_DEPT" || f.name === "EXEC_DEPT");
          if (!execField) {
            t.fields.push({
              id: "F_EXECUTE_DEPT_" + t.id,
              name: "EXECUTE_DEPT",
              comment: "执行科室",
              type: "VARCHAR",
              length: 100,
              decimal: 0,
              isPrimaryKey: false,
              isNotNull: false,
              isRequired: false,
              isShow: true,
              displayName: "执行科室",
              isQueryable: true,
              isFeedback: false,
              noUpdate: true,
              mappedStandardField: "EXECUTE_DEPT"
            });
            modified = true;
          }
        }
      });
      if (modified) {
        localStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(templates));
      }
    }
    let filtered = templates;
    if (search) filtered = filtered.filter((t: ReviewTemplate) => t.name.includes(search));
    if (status) filtered = filtered.filter((t: ReviewTemplate) => t.status === status);
    if (typeFilter) filtered = filtered.filter((t: ReviewTemplate) => t.templateType === typeFilter);
    return filtered;
  },

  saveTemplate: (template: ReviewTemplate) => {
    let templates = JSON.parse(localStorage.getItem(STORAGE_KEYS.TEMPLATES) || "null");
    if (!templates) templates = INITIAL_TEMPLATES;
    const index = templates.findIndex((t: ReviewTemplate) => t.id === template.id);
    if (index > -1) {
      templates[index] = template;
    } else {
      template.id = "TPL_" + Date.now();
      template.createTime = new Date().toLocaleString();
      templates.unshift(template);
    }
    localStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(templates));
  },
  deleteTemplates: (ids: string[] = []) => {
    let templates = JSON.parse(localStorage.getItem(STORAGE_KEYS.TEMPLATES) || "null");
    if (!templates) templates = INITIAL_TEMPLATES;
    const removing = new Set(ids);
    templates = templates.filter((template: ReviewTemplate) => !removing.has(template.id));
    localStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(templates));
  },

  updateTaskStatus: (taskId: string, status: TaskWorkflowStatus) => {
    if (taskBusyReason(taskId)) return false;
    const tasks = readTasks();
    const index = tasks.findIndex((task) => task.id === taskId);
    if (index < 0) return;
    const stamp = new Date().toLocaleString();
    tasks[index].status = status;
    tasks[index].updateTime = stamp;
    if (status === "END") {
      const parentId = tasks[index].parentId || taskId;
      tasks.forEach((task) => {
        if (task.id === parentId || task.parentId === parentId) {
          task.status = "END";
          task.updateTime = stamp;
        }
      });
    }
    writeTasks(tasks);
    if (status !== "END") refreshTaskAggregate(tasks[index].parentId || taskId);
    else notifyTasksUpdated();
  },

  getTaskDetailRecords: (taskId: string, includeDoNotIssue: boolean = true) => {
    let tasks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TASKS) || "null");
    let isSubtask = false;
    let parentId = null;
    let currentDeptName = null;
    if (tasks) {
      const t = tasks.find((t: Task) => t.id === taskId);
      if (t && t.parentId) {
        isSubtask = true;
        parentId = t.parentId;
        currentDeptName = DEPARTMENTS[t.departmentId] || t.name.split(" - ")[1];
      }
    }

    const realTaskId = isSubtask ? parentId : taskId;
    const key = STORAGE_KEYS.taskDetails(realTaskId);
    let data = JSON.parse(localStorage.getItem(key) || "null");

    if (!data && ALL_MOCK_DETAILS[`task_records_${realTaskId}`]) {
      data = ALL_MOCK_DETAILS[`task_records_${realTaskId}`];
      localStorage.setItem(key, JSON.stringify(data));
    }
    
    // If manual task has no records yet, auto-populate demo records
    if (!data || data.length === 0) {
      const task = tasks?.find((t: Task) => t.id === realTaskId);
      if (task && (task.isManual || task.isDeductionOnly || task.templateId === "TPL_DED_CUSTOM" || realTaskId.startsWith("T_CUSTOM_"))) {
        data = generateManualDeductionRecords(task.businessCategory || "手动新增", task.belongingMonth || "2026-09", 6);
        localStorage.setItem(key, JSON.stringify(data));
      }
    }

    if (!data) data = [];

    // Ensure all records have valid ORDER_DEPT, EXECUTE_DEPT, and default DISPATCH_DEPT (ORDER_DEPT || EXECUTE_DEPT)
    data.forEach((r: any, idx: number) => {
      if (r.data) {
        // 扩展系统字段: 扣减明细ID、是否纳入扣减、原任务明细ID、数据来源
        if (!r.data.DEDUCTION_DETAIL_ID) {
          r.data.DEDUCTION_DETAIL_ID = `DED_${realTaskId.replace(/[^a-zA-Z0-9]/g, "")}_${(1000 + idx).toString()}`;
        }
        if (r.data.IS_INCLUDED_IN_DEDUCTION === undefined) {
          r.data.IS_INCLUDED_IN_DEDUCTION = r.isRemoved ? "否" : "是";
        }
        if (r.data.ORIGIN_TASK_DETAIL_ID === undefined) {
          r.data.ORIGIN_TASK_DETAIL_ID = r.id || "";
        }
        if (!r.data._DATA_SOURCE) {
          r.data._DATA_SOURCE = "审核任务自动生成";
        }

        if (r.data.ORDER_DEPT === undefined) {
          if (r.data.科室 !== undefined) {
            r.data.ORDER_DEPT = r.data.科室;
          } else {
            r.data.ORDER_DEPT = idx === 2 ? "" : (idx % 2 === 0 ? "内科" : "外科");
          }
        }
        if (r.data.EXECUTE_DEPT === undefined) {
          r.data.EXECUTE_DEPT = idx === 3 ? "" : (idx % 2 === 0 ? "外科" : "内科");
        }
        // 默认下发科室赋值逻辑：默认按照开单科室，如果开单科室为空取执行科室
        if (r.data.DISPATCH_DEPT === undefined || (!r.manualDispatchCleared && (r.data.DISPATCH_DEPT === "" || r.data.DISPATCH_DEPT === null))) {
          const order = (r.data.ORDER_DEPT || r.data.开单科室 || "").trim();
          const exec = (r.data.EXECUTE_DEPT || r.data.执行科室 || "").trim();
          r.data.DISPATCH_DEPT = order || exec || "";
        }
      }
    });

    if (!includeDoNotIssue) {
      data = data.filter((d: any) => !d.doNotIssue);
    }

    if (isSubtask && currentDeptName) {
      return data.filter((d: any) => d.data.DISPATCH_DEPT === currentDeptName);
    }
    return data;
  },

  startVisitRematch: (taskId: string) => {
    const task = readTasks().find(task => task.id === taskId);
    const reason = taskBusyReason(taskId);
    if (reason) return { ok: false, reason };
    const template = mockApi.getTemplates().find(template => template.id === task?.templateId);
    if (!task || task.parentId || !["CREATE", "PUBLISH", "SUBMITTED"].includes(task.status) || template?.templateType !== "医保审核反馈") {
      return { ok: false, reason: "当前任务不能重新匹配就诊" };
    }
    if (!readDetails(taskId).some(record => !record.isRemoved)) {
      return { ok: false, reason: "当前任务暂无已导入数据，无法重新匹配就诊" };
    }
    mockApi.abortAIFill(taskId);
    setTaskRematching(taskId, true);
    return { ok: true };
  },

  completeVisitRematch: (taskId: string) => {
    const task = readTasks().find(task => task.id === taskId);
    if (!task || task.parentId || !["CREATE", "PUBLISH", "SUBMITTED"].includes(task.status) || !isTaskRematching(taskId)) {
      return { ok: false as const, reason: "当前任务不在重新匹配就诊状态" };
    }
    const template = mockApi.getTemplates().find(template => template.id === task.templateId);
    if (template?.templateType !== "医保审核反馈") return { ok: false as const, reason: "仅医保审核反馈任务支持匹配就诊" };
    const resolveDepartment = departmentResolver();
    const summary: VisitRematchSummary = { total: 0, matched: 0, unmatched: 0, changedDepartments: 0, skippedTerminal: 0 };
    const aliases: Record<string, string> = { ORDER_DEPT_NAME: "ORDER_DEPT", EXEC_DEPT_NAME: "EXECUTE_DEPT" };
    const protectedFields = new Set(["IS_APPEAL", "APPEAL_REASON", "APPEAL_ATTACHMENT", "APPEAL_REMARK"]);
    const next = readDetails(taskId).map((record, index) => {
      if (record.isRemoved) return record;
      summary.total += 1;
      if (isTerminalDetailStatus(record.fillStatus)) {
        summary.skippedTerminal += 1;
        return record;
      }
      // Deterministic synthetic lake response: every fifth row misses; no real patient lookup.
      const hit = index % 5 !== 4;
      const order = index % 3 === 0 ? "重症医学科" : index % 3 === 1 ? "" : "心内";
      const execute = "呼吸内科";
      const doctorDepartment = "普通外科";
      const standard: Record<string, string> = {
        ORDER_DEPT: order, EXECUTE_DEPT: execute, ORDER_DOC_DEPT: doctorDepartment,
        ORDER_DEPT_CODE: order === "重症医学科" ? "ICU_001" : order ? "TH_001" : "",
        EXEC_DEPT_CODE: "TD_001", ORDER_DOC_ID: `DEMO_DOC_${index + 1}`,
        ORDER_DOC_NAME: "演示医生", EXEC_DOC_ID: `DEMO_EXEC_${index + 1}`, EXEC_DOC_NAME: "演示医生",
        VISIT_ID: `DEMO_VISIT_${index + 1}`, VISIT_NO: `DEMO_VISIT_${index + 1}`,
        INOUT_NO: `DEMO_INOUT_${index + 1}`, HOSPITAL_NO: `DEMO_INOUT_${index + 1}`,
        PATIENT_UID: `DEMO_PATIENT_${index + 1}`, ID_CARD: "演示证件（脱敏）", INSURED_NAME: `演示患者${index + 1}`,
      };
      if (!hit) Object.keys(standard).forEach(key => { standard[key] = ""; });
      if (hit) summary.matched += 1;
      else summary.unmatched += 1;
      const department = resolveDepartment(standard);
      standard.DISPATCH_DEPT = department;
      // Standard-table snapshot and only explicitly linked dynamic columns are updated.
      const data = { ...record.data };
      template.fields.forEach(field => {
        const key = aliases[field.mappedStandardField || ""] || field.mappedStandardField;
        if (key && key in standard && !protectedFields.has(field.name) && !field.isFeedback) data[field.name] = standard[key];
      });
      const changed = department !== String(record.data?.DISPATCH_DEPT || "");
      const switched = changed ? switchDetailDepartment(record, department, false).record! : record;
      if (changed) summary.changedDepartments += 1;
      return { ...switched, data: { ...data, DISPATCH_DEPT: department }, manualDispatchCleared: !department,
        manualDepartmentSwitched: false, standardVisit: standard, visitMatched: hit };
    });
    writeDetails(taskId, next);
    refreshTaskAggregate(taskId);
    setTaskRematching(taskId, false);
    return { ok: true as const, summary };
  },

  dispatchTask: (taskId: string) => {
    if (taskBusyReason(taskId)) return false;
      const tasks = readTasks();
      const index = tasks.findIndex((task) => task.id === taskId);
      if (index > -1 && tasks[index].status === "CREATE") {
          tasks[index].status = "PUBLISH";
          tasks[index].updateTime = new Date().toLocaleString();
          writeTasks(tasks);
          refreshTaskAggregate(taskId);
          return true;
      }
      return false;
  },

  reissueTask: (taskId: string) => {
    const busyReason = taskBusyReason(taskId);
    if (busyReason) return { ok: false as const, reason: busyReason };
    const task = readTasks().find(item => item.id === taskId);
    if (!task || task.parentId || !["PUBLISH", "SUBMITTED"].includes(task.status) ||
        mockApi.getTemplates().find(item => item.id === task.templateId)?.templateType !== "医保审核反馈") {
      return { ok: false, reason: "当前任务不能重新下发" };
    }
    const resolveDepartment = departmentResolver();
    const next = readDetails(taskId).map(record => {
      if (record.isRemoved || record.manualDepartmentSwitched || isTerminalDetailStatus(record.fillStatus)) return record;
      const department = resolveDepartment(record.data, record.standardVisit);
      if (!department.trim() || department === record.data?.DISPATCH_DEPT) return record;
      return switchDetailDepartment(record, department, false).record!;
    });
    writeDetails(taskId, next);
    refreshTaskAggregate(taskId);
    return { ok: true };
  },

  saveTaskDetailRecord: (taskId: string, record: any) => {
    const busyReason = taskBusyReason(taskId);
    if (busyReason) return { ok: false as const, reason: busyReason };
    const tasks = readTasks();
    const parentId = resolveParentId(taskId, tasks);
    const parent = tasks.find((task) => task.id === parentId);
    const data = readDetails(parentId);
    const idx = data.findIndex((item) => item.id === record.id);
    if (idx < 0) return { ok: false, reason: "未找到明细" };
    if (parent?.status === "END" && !isIndependentDeductionTask(parent)) return { ok: false, reason: "任务已结束，不能修改明细" };
    if (isTerminalDetailStatus(data[idx].fillStatus) && JSON.stringify(data[idx].data) !== JSON.stringify(record.data)) {
      return { ok: false, reason: "审核通过或审核变更的明细已锁定，不能修改" };
    }
    data[idx] = record;
    writeDetails(parentId, data);
    refreshTaskAggregate(parentId);
    return { ok: true };
  },

  saveDetailDraft: (taskId: string, recordId: string, patch: DetailLike["data"], role?: Role) => {
    const blocked = actorBlocked(role);
    if (blocked) return { ok: false, reason: blocked };
    const busyReason = taskBusyReason(taskId);
    if (busyReason) return { ok: false as const, reason: busyReason };
    const tasks = readTasks();
    const parentId = resolveParentId(taskId, tasks);
    const parent = tasks.find((task) => task.id === parentId);
    const data = readDetails(parentId);
    const current = data.find((item) => item.id === recordId);
    if (!current) return { ok: false, reason: "未找到明细" };
    const result = saveDraft(current, patch, parent?.status === "END");
    if (!result.ok || !result.record) return { ok: false, reason: result.reason || "保存失败" };
    writeDetails(parentId, replaceDetailsById(data, [result.record]));
    refreshTaskAggregate(parentId);
    return { ok: true, record: result.record };
  },

  submitDepartmentRecords: (taskId: string, departmentNames: string[] | null, role?: Role) => {
    const blocked = actorBlocked(role);
    if (blocked) return { ok: false, reason: blocked };
    const busyReason = taskBusyReason(taskId);
    if (busyReason) return { ok: false as const, reason: busyReason };
    const tasks = readTasks();
    const parentId = resolveParentId(taskId, tasks);
    const parent = tasks.find((task) => task.id === parentId);
    if (!parent) return { ok: false, reason: "未找到任务" };
    if (parent.status === "END") return { ok: false, reason: "任务已结束，不能提交" };
    if (parent.status === "CREATE") return { ok: false, reason: "任务尚未下发，不能提交" };
    let details = readDetails(parentId);
    let departments = effectiveDepartmentNames(details);
    if (departmentNames) departments = departments.filter((name) => departmentNames.includes(name));
    if (departments.length === 0) return { ok: false, reason: "当前没有可提交的分管科室明细" };
    const failures: string[] = [];
    departments.forEach((name) => {
      const subset = details.filter((record) => String(record.data?.DISPATCH_DEPT ?? "").trim() === name);
      const result = submitDepartment(subset);
      if (!result.ok || !result.records) {
        failures.push(`${name}：${result.reason || "提交失败"}`);
        return;
      }
      details = replaceDetailsById(details, result.records);
    });
    if (failures.length < departments.length) {
      writeDetails(parentId, details);
      refreshTaskAggregate(parentId);
    }
    if (failures.length > 0) return { ok: false, reason: failures.join("；") };
    return { ok: true };
  },

  withdrawDepartmentRecords: (taskId: string, departmentNames: string[] | null, role?: Role) => {
    const blocked = actorBlocked(role);
    if (blocked) return { ok: false, reason: blocked };
    const busyReason = taskBusyReason(taskId);
    if (busyReason) return { ok: false as const, reason: busyReason };
    const tasks = readTasks();
    const parentId = resolveParentId(taskId, tasks);
    const parent = tasks.find((task) => task.id === parentId);
    if (!parent) return { ok: false, reason: "未找到任务" };
    if (parent.status === "END") return { ok: false, reason: "任务已结束，不能撤回" };
    let details = readDetails(parentId);
    let departments = effectiveDepartmentNames(details);
    if (departmentNames) departments = departments.filter((name) => departmentNames.includes(name));
    if (departments.length === 0) return { ok: false, reason: "当前没有可撤回的分管科室明细" };
    const failures: string[] = [];
    let changed = false;
    departments.forEach((name) => {
      const subset = details.filter((record) => String(record.data?.DISPATCH_DEPT ?? "").trim() === name);
      const result = withdrawDepartment(subset);
      if (!result.ok || !result.records) {
        failures.push(`${name}：${result.reason || "撤回失败"}`);
        return;
      }
      details = replaceDetailsById(details, result.records);
      changed = true;
    });
    if (changed) {
      writeDetails(parentId, details);
      refreshTaskAggregate(parentId);
    }
    if (failures.length > 0) return { ok: false, reason: failures.join("；") };
    return { ok: true };
  },

  auditDetailRecord: (
    taskId: string,
    recordId: string,
    nextData: DetailLike["data"],
    decision: "approve" | "reject",
    openedSnapshot?: BusinessSnapshot | null,
    reviewOpinion?: string,
  ) => {
    const busyReason = taskBusyReason(taskId);
    if (busyReason) return { ok: false as const, reason: busyReason };
    const tasks = readTasks();
    const parentId = resolveParentId(taskId, tasks);
    const parent = tasks.find((task) => task.id === parentId);
    if (!parent) return { ok: false, reason: "未找到任务" };
    const details = readDetails(parentId);
    const current = details.find((item) => item.id === recordId);
    if (!current || !isEffectiveDetail(current)) return { ok: false, reason: "未找到可审核的有效明细" };
    const result = auditDetail({
      record: current,
      nextData,
      decision,
      parentEnded: parent.status === "END",
      parentIssued: parent.status !== "CREATE",
      openedSnapshot,
    });
    if (!result.ok || !result.record) return { ok: false, reason: result.reason || "审核失败" };
    const saved = {
      ...result.record,
      reviewOpinion: reviewOpinion ?? result.record.reviewOpinion,
      evidence: String(result.record.data?.APPEAL_ATTACHMENT ?? "").split(", ").filter(Boolean),
    };
    writeDetails(parentId, replaceDetailsById(details, [saved]));
    refreshTaskAggregate(parentId);
    return { ok: true, record: saved };
  },

  switchTaskDetailDepartments: (taskId: string, updates: Array<{ id: string; department: string }>) => {
    const busyReason = taskBusyReason(taskId);
    if (busyReason) return { ok: false as const, reason: busyReason };
    const tasks = readTasks();
    const parentId = resolveParentId(taskId, tasks);
    const parent = tasks.find((task) => task.id === parentId);
    if (!parent) return { ok: false, reason: "未找到任务" };
    const details = readDetails(parentId);
    const selected = new Set(updates.map((item) => item.id));
    if (details.some((record) => selected.has(String(record.id)) && isTerminalDetailStatus(record.fillStatus))) {
      return { ok: false, reason: "勾选记录含审核通过或审核变更明细，不能切换科室" };
    }
    const next: DetailLike[] = [];
    for (const record of details) {
      const update = updates.find((item) => item.id === record.id);
      if (!update) {
        next.push(record);
        continue;
      }
      const result = switchDetailDepartment(record, update.department, parent.status === "END");
      if (!result.ok || !result.record) return { ok: false, reason: result.reason || "切换科室失败" };
      next.push({ ...result.record, manualDepartmentSwitched: true });
    }
    writeDetails(parentId, next);
    refreshTaskAggregate(parentId);
    return { ok: true };
  },

  canConfirmDepartmentRead: (task: Task, role: Role, visible: string[] | null) => {
    if (!isPublicityTask(task) || task.status === "END" || task.status === "COMPLETE") return false;
    if (role === "SYSTEM_ADMIN") return true;
    if (role === "INSURANCE_ADMIN" || !visible?.length) return false;
    const children = readTasks().filter(child => child.parentId === task.id);
    return effectiveDepartmentNames(readDetails(task.id)).some(name =>
      visible.includes(name) && !children.some(child =>
        childDepartmentName(child) === name && (child.readConfirmed || child.status === "COMPLETE")
      )
    );
  },

  confirmDepartmentRead: (taskId: string, departmentNames: string[] | null, role?: Role) => {
    const blocked = actorBlocked(role);
    if (blocked) return { ok: false, reason: blocked };
    const busyReason = taskBusyReason(taskId);
    if (busyReason) return { ok: false as const, reason: busyReason };
    const tasks = readTasks();
    const parentId = resolveParentId(taskId, tasks);
    const parent = tasks.find((task) => task.id === parentId);
    if (!parent) return { ok: false, reason: "未找到任务" };
    if (!isPublicityTask(parent)) return { ok: false, reason: "仅医保明细下发任务需要已读确认" };
    if (parent.status === "END") return { ok: false, reason: "任务已结束" };
    if (parent.status === "CREATE") return { ok: false, reason: "任务尚未下发" };
    const details = readDetails(parentId);
    let departments = effectiveDepartmentNames(details);
    if (departmentNames) departments = departments.filter((name) => departmentNames.includes(name));
    if (departments.length === 0) return { ok: false, reason: "当前没有可确认的分管科室" };
    departments.forEach((name) => {
      const child = ensureChild(tasks, parent, name);
      child.readConfirmed = true;
    });
    writeTasks(tasks);
    refreshTaskAggregate(parentId);
    const refreshed = readTasks().find((task) => task.id === parentId);
    return { ok: true, completed: refreshed?.status === "COMPLETE", ended: false };
  },
  toggleDoNotIssue: (taskId: string, ids: string[], doNotIssue: boolean) => {
    const busyReason = taskBusyReason(taskId);
    if (busyReason) return { ok: false as const, reason: busyReason };
    const tasks = readTasks();
    const parentId = resolveParentId(taskId, tasks);
    const parent = tasks.find((task) => task.id === parentId);
    if (!parent) return { ok: false, reason: "未找到任务" };
    if (parent.status === "END") return { ok: false, reason: "任务已结束，不能修改下发标记" };
    const data = readDetails(parentId);
    if (data.some((record) => ids.includes(String(record.id)) && isTerminalDetailStatus(record.fillStatus))) {
      return { ok: false, reason: "审核通过或审核变更的明细不能标记不下发或恢复下发" };
    }
    writeDetails(parentId, data.map((record) => ids.includes(String(record.id)) ? { ...record, doNotIssue } : record));
    refreshTaskAggregate(parentId);
    return { ok: true };
  },
  deleteTaskDetailRecords: (taskId: string, ids: string[]) => {
    const busyReason = taskBusyReason(taskId);
    if (busyReason) return { ok: false as const, reason: busyReason };
    const tasks = readTasks();
    const parentId = resolveParentId(taskId, tasks);
    const parent = tasks.find((task) => task.id === parentId);
    if (parent?.status === "END") return { ok: false, reason: "任务已结束，不能删除明细" };
    const data = readDetails(parentId);
    if (data.some((record) => ids.includes(String(record.id)) && isTerminalDetailStatus(record.fillStatus))) {
      return { ok: false, reason: "含审核通过或审核变更的明细，不能删除" };
    }
    const removing = new Set(ids);
    writeDetails(parentId, data.filter((record) => !removing.has(String(record.id))));
    refreshTaskAggregate(parentId);
    return { ok: true };
  },

  deleteTask: (taskId: string) => {
    if (taskBusyReason(taskId, true)) return false;
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.TASKS) || "null") as Task[] | null;
    if (!stored) return;
    const removedIds = new Set<string>();
    const collect = (id: string) => {
      if (removedIds.has(id)) return;
      removedIds.add(id);
      stored.filter((task) => task.parentId === id).forEach((child) => collect(child.id));
    };
    collect(taskId);
    const tasks = stored.filter((task) => !removedIds.has(task.id));
    localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
    removedIds.forEach(id => setTaskRematching(id, false));
    clearTaskDeductionSources([...removedIds]);
    removedIds.forEach((id) => localStorage.removeItem(STORAGE_KEYS.taskDetails(id)));
    const records = JSON.parse(localStorage.getItem(STORAGE_KEYS.RECORDS) || "null") as ReviewRecord[] | null;
    if (Array.isArray(records)) {
      localStorage.setItem(
        STORAGE_KEYS.RECORDS,
        JSON.stringify(records.filter((record) => !removedIds.has(record.taskId)))
      );
    }
    window.dispatchEvent(new Event("task_updated"));
  },

  createTask: (input: {
    name: string;
    dueDate: string;
    templateId: string;
    templateName: string;
    departmentId: Task["departmentId"];
    belongingMonth?: string;
    creator?: string;
  }) => {
    if (!localStorage.getItem(STORAGE_KEYS.TASKS)) {
      mockApi.getTasks(1, 1);
    }
    const tasks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TASKS) || "[]") as Task[];
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, "0");
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const newTask: Task = {
      id: "T" + Date.now(),
      name: input.name,
      year: input.belongingMonth?.split("-")[0] || String(now.getFullYear()),
      departmentId: input.departmentId,
      templateId: input.templateId,
      templateName: input.templateName,
      status: "CREATE",
      creator: input.creator || "当前用户",
      createTime: stamp,
      updateTime: stamp,
      dueDate: input.dueDate,
      belongingMonth: input.belongingMonth,
    };
    tasks.push(newTask);
    localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
    window.dispatchEvent(new Event("task_updated"));
    return newTask;
  },

  endTask: (taskId: string) => {
    if (taskBusyReason(taskId, true)) return false;
    const tasks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TASKS) || "null") as Task[] | null;
    if (!tasks) return false;
    const stamp = new Date().toLocaleString();
    let updated = false;
    tasks.forEach((task) => {
      if (task.id === taskId || task.parentId === taskId) {
        task.status = "END";
        task.updateTime = stamp;
        updated = true;
      }
    });
    if (!updated) return false;
    localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
    tasks.filter(task => task.id === taskId || task.parentId === taskId)
      .forEach(task => setTaskRematching(task.id, false));
    const ended = tasks.find((task) => task.id === taskId);
    collectDeductionsForEndedFeedbackTask(ended?.parentId || taskId);
    window.dispatchEvent(new Event("task_updated"));
    return true;
  },

  syncTaskStatus: (taskId: string, deptId?: string | null) => {
    void deptId;
    refreshTaskAggregate(taskId);
  },

  addTask: (taskName: string, templateId: string, businessCategory?: string, belongingMonth?: string, isManual?: boolean, isDeductionOnly?: boolean) => {
    let tasks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TASKS) || "null");
    if (!tasks) tasks = INITIAL_TASKS;
    const newTask: Task = {
        id: "T_CUSTOM_" + Date.now() + "_" + Math.floor(Math.random() * 10000),
        name: taskName,
        year: belongingMonth ? belongingMonth.split("-")[0] : new Date().getFullYear().toString(),
        departmentId: 1,
        templateId,
        templateName: templateId === "TPL_DED" ? "医保院内扣减" : (templateId === "TPL_GZ_YB" ? "广州医保（线下）反馈" : "自定义"),
        status: "END",
        creator: "当前用户",
        createTime: new Date().toLocaleString(),
        updateTime: new Date().toLocaleString(),
        dueDate: new Date().toLocaleDateString(),
        businessCategory,
        belongingMonth,
        isManual,
        isDeductionOnly
    };
    tasks.unshift(newTask);
    localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
    notifyTasksUpdated();
    return newTask;
  },

  updateTaskDetails: (taskId: string, newRecords: DetailLike[]) => {
    const tasks = readTasks();
    const parentId = resolveParentId(taskId, tasks);
    const parent = tasks.find((task) => task.id === parentId);
    if (parent?.status === "END" && !isIndependentDeductionTask(parent)) return { ok: false, reason: "任务已结束，不能导入更新" };
    const existing = readDetails(parentId);
    const incoming = new Map(newRecords.map((record) => [String(record.id), record]));
    const merged = existing.map((record) => {
      const next = incoming.get(String(record.id));
      if (!next || isTerminalDetailStatus(record.fillStatus)) return record;
      return next;
    });
    newRecords.forEach((record) => {
      if (!existing.some((item) => String(item.id) === String(record.id))) merged.push(record);
    });
    writeDetails(parentId, merged);
    refreshTaskAggregate(parentId);
    return { ok: true };
  }
};
