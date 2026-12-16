import { TASK_STATUS, AUDIT_STATUS, FILL_STATUS, DEPARTMENTS } from "./constants";
import { generateManualDeductionRecords } from "./manualDeductionHelper";

export const STORAGE_KEYS = {
  MOCK_DATA_VERSION: "mock_data_version",
  TASKS: "tasks_v27",
  RECORDS: "records_v26",
  TEMPLATES: "templates_v26",
  taskDetails: (taskId: string) => `task_records_v26_${taskId}`,
} as const;

const MOCK_DATA_VERSION = "v34";

if (typeof window !== 'undefined') {
  if (localStorage.getItem(STORAGE_KEYS.MOCK_DATA_VERSION) !== MOCK_DATA_VERSION) {
      localStorage.clear();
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
  status: keyof typeof TASK_STATUS;
  creator: string;
  createTime: string;
  updateTime: string;
  dueDate: string;
  parentId?: string;
  isAIFilling?: boolean;
  aiFillProgress?: number;
  aiFillTotal?: number;
  businessCategory?: string;
  belongingMonth?: string; // Format: YYYY-MM
  isManual?: boolean;
  isDeductionOnly?: boolean;
}

export interface ReviewRecord {
  id: string;
  taskId: string;
  auditStatus: keyof typeof AUDIT_STATUS;
  fillStatus: keyof typeof FILL_STATUS;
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
  { id: "T_2024_02_DED_0", parentId: "T_2024_02_DED", name: "2024年02月医保院内扣减 - 外科", year: "2024", departmentId: 3, templateId: "TPL_DED", templateName: "医保院内扣减", belongingMonth: "2024-02", status: "END", creator: "管理员", createTime: "2024-02-20 09:00", updateTime: "2024-02-22 09:00", dueDate: "2024-02-28" },
  { id: "T_2024_02_DED_1", parentId: "T_2024_02_DED", name: "2024年02月医保院内扣减 - 内科", year: "2024", departmentId: 4, templateId: "TPL_DED", templateName: "医保院内扣减", belongingMonth: "2024-02", status: "PUBLISH", creator: "管理员", createTime: "2024-02-20 09:00", updateTime: "2024-02-20 09:00", dueDate: "2024-02-28" },

  { id: "T_2024_03_GZ", name: "2024年03月广州医保线下反馈核查", year: "2024", departmentId: 1, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-03", status: "END", creator: "管理员", createTime: "2024-03-01 09:00", updateTime: "2024-03-10 09:00", dueDate: "2024-03-31" },
  { id: "T_2024_03_GZ_0", parentId: "T_2024_03_GZ", name: "2024年03月广州医保线下反馈核查 - 外科", year: "2024", departmentId: 3, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-03", status: "END", creator: "管理员", createTime: "2024-03-01 09:00", updateTime: "2024-03-10 09:00", dueDate: "2024-03-31" },
  { id: "T_2024_03_GZ_1", parentId: "T_2024_03_GZ", name: "2024年03月广州医保线下反馈核查 - 内科", year: "2024", departmentId: 4, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-03", status: "END", creator: "管理员", createTime: "2024-03-01 09:00", updateTime: "2024-03-10 09:00", dueDate: "2024-03-31" },
  
  { id: "T_2024_04_GZ", name: "2024年04月广州医保线下反馈核查", year: "2024", departmentId: 1, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-04", status: "PUBLISH", creator: "管理员", createTime: "2024-04-01 09:00", updateTime: "2024-04-10 09:00", dueDate: "2024-04-30" },
  { id: "T_2024_04_GZ_0", parentId: "T_2024_04_GZ", name: "2024年04月广州医保线下反馈核查 - 外科", year: "2024", departmentId: 3, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-04", status: "SUBMITTED", creator: "管理员", createTime: "2024-04-01 09:00", updateTime: "2024-04-10 09:00", dueDate: "2024-04-30" },
  { id: "T_2024_04_GZ_1", parentId: "T_2024_04_GZ", name: "2024年04月广州医保线下反馈核查 - 内科", year: "2024", departmentId: 4, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-04", status: "PUBLISH", creator: "管理员", createTime: "2024-04-01 09:00", updateTime: "2024-04-10 09:00", dueDate: "2024-04-30" },
  
  { id: "T_2024_05_GZ", name: "2024年05月广州医保线下反馈核查", year: "2024", departmentId: 1, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-05", status: "PUBLISH", creator: "管理员", createTime: "2024-05-01 09:00", updateTime: "2024-05-10 09:00", dueDate: "2024-05-31" },
  { id: "T_2024_05_GZ_0", parentId: "T_2024_05_GZ", name: "2024年05月广州医保线下反馈核查 - 外科", year: "2024", departmentId: 3, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-05", status: "PUBLISH", creator: "管理员", createTime: "2024-05-01 09:00", updateTime: "2024-05-10 09:00", dueDate: "2024-05-31" },
  { id: "T_2024_05_GZ_1", parentId: "T_2024_05_GZ", name: "2024年05月广州医保线下反馈核查 - 内科", year: "2024", departmentId: 4, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-05", status: "PUBLISH", creator: "管理员", createTime: "2024-05-01 09:00", updateTime: "2024-05-10 09:00", dueDate: "2024-05-31" },
  
  { id: "T_2024_06_GZ", name: "2024年06月广州医保线下反馈核查", year: "2024", departmentId: 1, templateId: "TPL_GZ_YB", templateName: "广州医保（线下）反馈", belongingMonth: "2024-06", status: "CREATE", creator: "管理员", createTime: "2024-06-01 09:00", updateTime: "2024-06-10 09:00", dueDate: "2024-06-30" },
];

const INITIAL_REPORTS: ReviewRecord[] = INITIAL_TASKS.filter(t => t.parentId).map(t => ({
    id: "R_" + t.id,
    taskId: t.id,
    auditStatus: t.status === "END" ? 1 : (t.status === "SUBMITTED" ? 8 : 7) as any,
    fillStatus: t.status === "END" ? 2 : (t.status === "SUBMITTED" ? 1 : 0),
    submitter: t.status === "END" || t.status === "SUBMITTED" ? "专管员" : "-",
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
      { id: "F_DAYS", name: "HOSPITAL_DAYS", comment: "住院天数", type: "DATETIME", length: 500, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "住院天数" },
      { id: "F_MED_TYPE", name: "MEDICAL_CATEGORY", comment: "医疗类别", type: "DATETIME", length: 500, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "医疗类别" },
      { id: "F_FEE_DATE", name: "FEE_DATE", comment: "费用日期", type: "VARCHAR", length: 2000, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "费用日期" },
      { id: "F_HOSP_NO", name: "HOSPITAL_NO", comment: "住院号", type: "DECIMAL", length: 500, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "住院号" },
      { id: "F_APPEAL", name: "IS_APPEAL", comment: "是否申诉", type: "VARCHAR", length: 2000, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: true, isFeedback: true, noUpdate: false, isShow: true, displayName: "是否申诉", mappedStandardField: "IS_APPEAL" },
      { id: "F_REASON", name: "APPEAL_REASON", comment: "医院申诉意见", type: "VARCHAR", length: 2000, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: true, noUpdate: false, isShow: true, displayName: "医院申诉意见", mappedStandardField: "APPEAL_REASON" },
      { id: "F_REMARK", name: "REMARK", comment: "备注", type: "DECIMAL", length: 500, decimal: 0, isPrimaryKey: false, isNotNull: false, isRequired: false, isQueryable: false, isFeedback: false, noUpdate: true, isShow: true, displayName: "备注" },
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
                fillStatus: 2, 
                auditStatus: 1, 
                submitter: "系统", 
                updateTime: `2024-${dateMonth}-15 14:00`,
            } : {
                isAiFilled: false,
                evidence: [],
                fillStatus: 0, 
                auditStatus: 7, 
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
            fillStatus: isAiCompleted ? 2 : 0, 
            auditStatus: isAiCompleted ? 1 : 7, 
            submitter: isAiCompleted ? "系统" : "-", 
            updateTime: isAiCompleted ? `2024-${dateMonth}-20 14:00` : "-", 
            dispatchStatus: "已下发" 
        });
    }
    return records;
}

const ALL_MOCK_DETAILS: Record<string, any[]> = {
    "task_records_T_2024_01_GZ": generateGZRecords("1", true).map((r, i) => i % 3 === 0 ? { ...r, fillStatus: 6, auditStatus: 9 } : r).map((r, i) => i === 11 ? { ...r, doNotIssue: true } : r),
    "task_records_T_2024_02_GZ": generateGZRecords("2", true).map((r, i) => i % 3 === 0 ? { ...r, fillStatus: 6, auditStatus: 9 } : r).map((r, i) => i === 11 ? { ...r, doNotIssue: true } : r),
    "task_records_T_2024_03_GZ": generateGZRecords("3", true).map((r, i) => i % 3 === 0 ? { ...r, fillStatus: 6, auditStatus: 9 } : r).map((r, i) => i === 11 ? { ...r, doNotIssue: true } : r),
    "task_records_T_2024_04_GZ": generateGZRecords("4", false).map((r, i) => r.data.DISPATCH_DEPT === "内科" ? { 
      ...r, 
      fillStatus: 0, 
      auditStatus: 7, 
      submitter: "-", 
      submitTime: "-", 
      auditor: "-", 
      auditTime: "-" 
    } : { 
      ...r, 
      fillStatus: 8, 
      auditStatus: 8, 
      submitter: "专管员", 
      submitTime: "2024-04-15 14:00",
      data: {
        ...r.data,
        IS_APPEAL: i % 2 === 0 ? "申诉" : "不申诉",
        APPEAL_REASON: i % 2 === 0 ? "经外科科室复核，患者术后指征明确，符合用药与检查规范。" : "",
        APPEAL_REMARK: i % 2 === 0 ? "已调取住院小结，请医保办复核" : "经科室核对无误，该项目使用超出单日限额，确认接受核减。",
        APPEAL_ATTACHMENT: i % 2 === 0 ? `${r.data.PATIENT_NAME}_住院小结及用药记录.pdf` : ""
      },
      evidence: i % 2 === 0 ? [`${r.data.PATIENT_NAME}_住院小结及用药记录.pdf`] : []
    }).map((r, i) => i === 11 ? { ...r, doNotIssue: true } : r),
    "task_records_T_2024_05_GZ": generateGZRecords("5", false).map((r, i) => r.data.DISPATCH_DEPT === "内科" ? { 
      ...r, 
      fillStatus: 1, 
      auditStatus: 8, 
      submitter: "专管员", 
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
      auditStatus: 7, 
      submitter: "-", 
      submitTime: "-", 
      auditor: "-", 
      auditTime: "-" 
    }).map((r, i) => i === 11 ? { ...r, doNotIssue: true } : r),
    "task_records_T_2024_06_GZ": generateGZRecords("6", false).map((r) => ({ ...r, fillStatus: 0, auditStatus: 7, submitter: "-", submitTime: "-", auditor: "-", auditTime: "-" })).map((r, i) => i === 11 ? { ...r, doNotIssue: true } : r),
};

ALL_MOCK_DETAILS["task_records_T_2024_01_DED"] = generateDEDRecords("1", true).map((r, i) => i === 11 ? { ...r, doNotIssue: true } : r);
ALL_MOCK_DETAILS["task_records_T_2024_02_DED"] = generateDEDRecords("2", false).map((r, i) => i === 11 ? { ...r, doNotIssue: true } : r);
ALL_MOCK_DETAILS["task_records_T_MANUAL_DEFAULT_01"] = generateManualDeductionRecords("其他分类", "2024-03", 6);

function applyDerivedParentStatus(task: Task, tasks: Task[]) {
  if (task.parentId) return;
  const children = tasks.filter((item) => item.parentId === task.id);
  if (children.length === 0) return;

  const allEnd = children.every((child) => child.status === "END");
  const allCompleteOrEnd = children.every((child) => child.status === "COMPLETE" || child.status === "END");
  const allSubmittedOrEnd = children.every((child) => child.status === "SUBMITTED" || child.status === "END");

  if (allEnd) {
    task.status = "END";
  } else if (allCompleteOrEnd && children.some((child) => child.status === "COMPLETE")) {
    task.status = "COMPLETE";
  } else if (allSubmittedOrEnd) {
    task.status = "SUBMITTED";
  } else if (task.status !== "PUBLISH") {
    task.status = "PUBLISH";
  }
}

let activeIntervals: Record<string, NodeJS.Timeout> = {};

export const mockApi = {
  startAIFill: (taskId: string, restart = true) => {
    let tasks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TASKS) || "null");
    let isSubtask = false;
    let parentId = null;
    if (tasks) {
      const t = tasks.find((t: Task) => t.id === taskId);
      if (t && t.parentId) {
        isSubtask = true;
        parentId = t.parentId;
      }
    }
    const realTaskId = isSubtask ? parentId : taskId;
    const key = STORAGE_KEYS.taskDetails(realTaskId);
    let data = JSON.parse(localStorage.getItem(key) || "null");
    if (data) {
      if (restart) {
        // First, set everything to AI_FILLING except those already AI_FILLED if restart is false but here we set all if restart
        data = data.map((d: any) => ({
          ...d,
          fillStatus: 51
        }));
      } else {
         // It's a continue
         data = data.map((d: any) => ({
          ...d,
          fillStatus: d.fillStatus === 5 ? 5 : 51
        }));
      }
      localStorage.setItem(key, JSON.stringify(data));
      window.dispatchEvent(new Event("task_updated"));
      
      if (activeIntervals[key]) {
        clearInterval(activeIntervals[key]);
      }

      // Gradually complete them
      let index = 0;
      activeIntervals[key] = setInterval(() => {
        let currentData = JSON.parse(localStorage.getItem(key) || "null");
        if (!currentData) {
          clearInterval(activeIntervals[key]);
          delete activeIntervals[key];
          return;
        }
        
        let modified = false;
        // Find next item to fill (actually filling AI_FILLING ones)
        let found = false;
        for (let i = index; i < currentData.length; i++) {
          if (currentData[i].fillStatus === 51) {
            const d = currentData[i];
            const patient = d.data.PATIENT_NAME || "";
            const outDate = d.data.DISCHARGE_DATE || "";
            const proj = d.data.HOSPITAL_ITEM_NAME || d.data.PROJECT_NAME || "";
    
            const caseType = i % 3; // 0: 申诉, 1: 不申诉, 2: 无法处理
            const isAppeal = caseType === 0;
            const isNoAppeal = caseType === 1;
            const isUnable = caseType === 2;
            
            const appealVal = isAppeal ? "申诉" : (isNoAppeal ? "不申诉" : "");
            // 申诉情况：申诉原因展示推理结论；不申诉与无法处理情况：申诉原因置空
            const appealReason = isAppeal 
                ? "经智能病历全量分析，患者入院主诉明确且临床生化检验指标相符，符合基本医保限定支付指征，具备合理诊疗依据。" 
                : "";
            const appealAttachment = isAppeal ? `${patient}_${outDate}_${proj}_住院小结及用药记录.pdf` : "";
            // 不申诉情况：申诉备注展示推理结论；无法处理：展示无法处理原因；申诉：展示建议备注
            const appealRemark = isUnable 
                ? "【无法处理】病历系统中未检索到该患者第3日手术麻醉记录单及影像PACS报告原件，关键佐证材料缺失，智能规则无法自动定性，需人工审核判定。" 
                : (isNoAppeal 
                    ? "经医保规则库核对，该项目使用超出限定计费频次与单日推荐用量，病历中未查见抢救或特殊指征，违规事实清楚，建议接受核减。" 
                    : "建议调取患者住院病程记录与生化检验单进行核验");
    
            currentData[i] = {
              ...d,
              fillStatus: 5,
              isAiFilled: true,
              data: {
                ...d.data,
                IS_APPEAL: appealVal,
                APPEAL_REASON: appealReason,
                APPEAL_ATTACHMENT: appealAttachment,
                APPEAL_REMARK: appealRemark
              },
              aiResult: {
                IS_APPEAL: appealVal,
                APPEAL_REASON: appealReason,
                APPEAL_ATTACHMENT: appealAttachment,
                APPEAL_REMARK: appealRemark
              },
              evidence: appealAttachment ? [appealAttachment] : []
            };
            modified = true;
            found = true;
            // update index to next
            index = i + 1;
            break;
          }
        }
        
        if (modified) {
          localStorage.setItem(key, JSON.stringify(currentData));
          window.dispatchEvent(new Event("task_updated"));
        }
        
        if (!found || index >= currentData.length) {
          clearInterval(activeIntervals[key]);
          delete activeIntervals[key];
        }
      }, 500); // every 500ms fill one record
    }
  },
  abortAIFill: (taskId: string) => {
    let tasks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TASKS) || "null");
    let isSubtask = false;
    let parentId = null;
    if (tasks) {
      const t = tasks.find((t: Task) => t.id === taskId);
      if (t && t.parentId) {
        isSubtask = true;
        parentId = t.parentId;
      }
    }
    const realTaskId = isSubtask ? parentId : taskId;
    const key = STORAGE_KEYS.taskDetails(realTaskId);
    
    if (activeIntervals[key]) {
      clearInterval(activeIntervals[key]);
      delete activeIntervals[key];
    }
    
    let data = JSON.parse(localStorage.getItem(key) || "null");
    if (data) {
      data = data.map((d: any) => {
        if (d.fillStatus === 51) {
           return { ...d, fillStatus: 52 };
        }
        return d;
      });
      localStorage.setItem(key, JSON.stringify(data));
      window.dispatchEvent(new Event("task_updated"));
    }
  },
  completeAIFill: () => {},
  resetData: () => {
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

    tasks.forEach((task: Task) => {
      applyDerivedParentStatus(task, tasks);
    });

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
    
    applyDerivedParentStatus(task, tasks);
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

  updateTaskStatus: (taskId: string, status: keyof typeof TASK_STATUS) => {
    let tasks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TASKS) || "null");
    if (!tasks) return;
    const index = tasks.findIndex((t: Task) => t.id === taskId);
    if (index > -1) {
      tasks[index].status = status;
      tasks[index].updateTime = new Date().toLocaleString();
      
      // Propagate BACK and CANCELLATION to children
      if (status === "BACK" || status === "CANCELLATION") {
        tasks.forEach((t: Task) => {
           if (t.parentId === taskId) {
               t.status = status;
               t.updateTime = tasks[index].updateTime;
           }
        });
      }

      localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
      
      // For deductions, update parent if all children are END
      if (tasks[index].parentId && status === "END") {
          const parentId = tasks[index].parentId;
          const siblings = tasks.filter((t:Task) => t.parentId === parentId);
          if (siblings.every((t:Task) => t.status === "END")) {
              const parentIdx = tasks.findIndex((t:Task) => t.id === parentId);
              if (parentIdx > -1) {
                  tasks[parentIdx].status = "END";
                  tasks[parentIdx].updateTime = new Date().toLocaleString();
                  localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
              }
          }
      }
    }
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
      return data.filter((d: any) => d.data.DISPATCH_DEPT === currentDeptName || d.data.DISPATCH_DEPT === currentDeptName?.replace("专管员", ""));
    }
    return data;
  },

  dispatchTask: (taskId: string) => {
      // Just mock returning true for deduction tasks if they are dispatched
      let tasks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TASKS) || "null");
      if (!tasks) return false;
      const index = tasks.findIndex((t: Task) => t.id === taskId);
      if (index > -1 && tasks[index].status === "CREATE") {
          tasks[index].status = "PUBLISH";
          localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
          return true;
      }
      return false;
  },

  saveTaskDetailRecord: (taskId: string, record: any) => {
    let tasks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TASKS) || "null");
    let isSubtask = false;
    let parentId = null;
    if (tasks) {
      const t = tasks.find((t: Task) => t.id === taskId);
      if (t && t.parentId) {
        isSubtask = true;
        parentId = t.parentId;
      }
    }
    const realTaskId = isSubtask ? parentId : taskId;
    const key = STORAGE_KEYS.taskDetails(realTaskId);
    let data = JSON.parse(localStorage.getItem(key) || "null");
    if (!data) return;
    const idx = data.findIndex((d: any) => d.id === record.id);
    if (idx > -1) {
      data[idx] = record;
      localStorage.setItem(key, JSON.stringify(data));
    }
  },
  toggleDoNotIssue: (taskId: string, ids: string[], doNotIssue: boolean) => {
    let tasks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TASKS) || "null");
    let isSubtask = false;
    let parentId = null;
    if (tasks) {
      const t = tasks.find((t: Task) => t.id === taskId);
      if (t && t.parentId) {
        isSubtask = true;
        parentId = t.parentId;
      }
    }
    const realTaskId = isSubtask ? parentId : taskId;
    const key = STORAGE_KEYS.taskDetails(realTaskId);
    let data = JSON.parse(localStorage.getItem(key) || "null");
    if (!data) return;
    data = data.map((d: any) => {
      if (ids.includes(d.id)) {
        return { ...d, doNotIssue };
      }
      return d;
    });
    localStorage.setItem(key, JSON.stringify(data));
    window.dispatchEvent(new Event("task_updated"));
  },
  deleteTaskDetailRecords: (taskId: string, ids: string[]) => {
    const tasks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TASKS) || "null") as Task[] | null;
    let realTaskId = taskId;
    if (tasks) {
      const task = tasks.find((item) => item.id === taskId);
      if (task?.parentId) realTaskId = task.parentId;
    }
    const key = STORAGE_KEYS.taskDetails(realTaskId);
    let data = JSON.parse(localStorage.getItem(key) || "null");
    if (!data && ALL_MOCK_DETAILS[`task_records_${realTaskId}`]) {
      data = ALL_MOCK_DETAILS[`task_records_${realTaskId}`];
    }
    if (!Array.isArray(data)) return;
    const removing = new Set(ids);
    localStorage.setItem(key, JSON.stringify(data.filter((record: { id: string }) => !removing.has(record.id))));
    window.dispatchEvent(new Event("task_updated"));
  },

  deleteTask: (taskId: string) => {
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
    window.dispatchEvent(new Event("task_updated"));
    return true;
  },

  syncTaskStatus: (taskId: string, deptId?: string | null) => {
    const tasks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TASKS) || "null") as Task[] | null;
    if (!tasks) return;
    const deptRef = deptId && deptId !== "all" ? parseInt(deptId, 10) : null;
    const deptName = deptRef ? DEPARTMENTS[deptRef as keyof typeof DEPARTMENTS] : null;
    const subtask = deptRef ? tasks.find((task) => task.parentId === taskId && task.departmentId === deptRef) : null;
    const allDetails = mockApi.getTaskDetailRecords(taskId, false);
    const stamp = new Date().toLocaleString();

    if (subtask && deptName) {
      const subtaskDetails = allDetails.filter((record: any) => record.data.DISPATCH_DEPT === deptName || record.data.DISPATCH_DEPT === `${deptName}专管员`);
      const subtaskAllAudited = subtaskDetails.every((record: any) => record.auditStatus === 1 || record.auditStatus === 9);
      if (subtaskAllAudited && subtaskDetails.length > 0) {
        const index = tasks.findIndex((task) => task.id === subtask.id);
        if (index > -1) {
          tasks[index].status = "COMPLETE";
          tasks[index].updateTime = stamp;
        }
      }
    }

    const allAudited = allDetails.every((record: any) => record.auditStatus === 1 || record.auditStatus === 9);
    if (allAudited && allDetails.length > 0) {
      const parentIndex = tasks.findIndex((task) => task.id === taskId);
      if (parentIndex > -1) {
        tasks[parentIndex].status = "COMPLETE";
        tasks[parentIndex].updateTime = stamp;
      }
      tasks.forEach((task, index) => {
        if (task.parentId === taskId) {
          tasks[index].status = "COMPLETE";
          tasks[index].updateTime = stamp;
        }
      });
    }

    localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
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
    return newTask;
  },

  updateTaskDetails: (taskId: string, newRecords: any[]) => {
    const key = STORAGE_KEYS.taskDetails(taskId);
    localStorage.setItem(key, JSON.stringify(newRecords));
    window.dispatchEvent(new Event("task_updated"));
  }
};
