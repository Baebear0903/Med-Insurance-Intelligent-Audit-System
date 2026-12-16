export const ROLES = {
  SYSTEM_ADMIN: "系统管理员",
  INSURANCE_ADMIN: "医保管理员",
  SECRETARY_SURGERY: "外科医保秘书",
  SECRETARY_INTERNAL: "内科医保秘书",
} as const;

export type Role = keyof typeof ROLES;

export function isManagementRole(role: Role): boolean {
  return role === "SYSTEM_ADMIN" || role === "INSURANCE_ADMIN";
}

export function isSecretaryRole(role: Role): boolean {
  return role === "SECRETARY_SURGERY" || role === "SECRETARY_INTERNAL";
}

export const TASK_STATUS = {
  CREATE: "待下发",
  PUBLISH: "填报中",
  SUBMITTED: "已提交",
  COMPLETE: "审核完成",
  END: "已结束",
} as const;

export type MainTaskStatus = keyof typeof TASK_STATUS;

export const SUBTASK_STATUS = {
  END: "已结束",
  REJECTED: "已驳回",
  FILLING: "填报中",
  SUBMITTED: "已提交",
  COMPLETE: "审核完成",
} as const;

export type SubtaskStatus = keyof typeof SUBTASK_STATUS;
export type TaskWorkflowStatus = MainTaskStatus | SubtaskStatus;

export const DETAIL_STATUS = {
  0: "未填报",
  1: "AI填报",
  2: "已填报",
  3: "审核通过",
  4: "审核变更",
  5: "审核驳回",
  6: "待审核",
} as const;

export type DetailStatus = keyof typeof DETAIL_STATUS;

export const FILL_STATUS = DETAIL_STATUS;
export const AUDIT_STATUS = DETAIL_STATUS;
export const DEPARTMENT_TASK_STATUS = SUBTASK_STATUS;

export const AI_FILL_RUNNING = 51;
export const AI_FILL_PAUSED = 52;

export function detailStatusLabel(status: number): string {
  if (status === AI_FILL_RUNNING) return "AI填报中";
  if (status === AI_FILL_PAUSED) return "AI已暂停";
  return DETAIL_STATUS[status as DetailStatus] ?? "未填报";
}

export function detailStatusTone(status: number): "success" | "warning" | "error" | "info" | "default" {
  if (status === 3 || status === 2) return "success";
  if (status === 4 || status === 6) return "warning";
  if (status === 5) return "error";
  if (status === 1) return "info";
  return "default";
}

export function workflowStatusLabel(status: string): string {
  if (status in TASK_STATUS) return TASK_STATUS[status as MainTaskStatus];
  if (status in SUBTASK_STATUS) return SUBTASK_STATUS[status as SubtaskStatus];
  return status || "填报中";
}

export function workflowStatusTone(status: string): "success" | "warning" | "error" | "info" | "default" {
  if (status === "COMPLETE" || status === "END") return "success";
  if (status === "SUBMITTED") return "info";
  if (status === "REJECTED") return "error";
  if (status === "PUBLISH" || status === "FILLING") return "warning";
  return "default";
}

export const DEPARTMENTS = {
  1: "医保办",
  3: "外科",
  4: "内科",
} as const;

const managementRoles: Role[] = ["SYSTEM_ADMIN", "INSURANCE_ADMIN"];
const fillRoles: Role[] = ["SYSTEM_ADMIN", "SECRETARY_SURGERY", "SECRETARY_INTERNAL"];
const allRoles: Role[] = ["SYSTEM_ADMIN", "INSURANCE_ADMIN", "SECRETARY_SURGERY", "SECRETARY_INTERNAL"];

export const visibleMenuItems = [
  {
    path: "/task-management/task-list/index",
    label: "任务列表",
    icon: "ClipboardList",
    iconColor: "text-blue-500",
    roles: managementRoles,
  },
  {
    path: "/task-fill-report/departments/index",
    label: "任务填报",
    icon: "FileEdit",
    iconColor: "text-orange-500",
    roles: fillRoles,
  },
  {
    path: "/data-review/index",
    label: "数据审核",
    icon: "CheckSquare",
    iconColor: "text-indigo-500",
    roles: managementRoles,
  },
  {
    path: "/deduction-management/index",
    label: "院内扣减管理",
    icon: "Calculator",
    iconColor: "text-red-500",
    roles: managementRoles,
  },
  {
    label: "医保知识",
    icon: "BookMarked",
    iconColor: "text-blue-600",
    roles: managementRoles,
    children: [
      {
        path: "/knowledge/medical-rules/index",
        label: "医保规则",
        roles: managementRoles,
      },
    ],
  },
  {
    path: "/operateIns/index",
    label: "操作指引",
    icon: "BookOpen",
    iconColor: "text-green-500",
    roles: allRoles,
  },
  {
    label: "配置中心",
    icon: "Settings",
    iconColor: "text-slate-500",
    roles: managementRoles,
    children: [
      {
        path: "/review-template/index",
        label: "审核模板配置",
        roles: managementRoles,
      },
      {
        path: "/intelligent-fill/index",
        label: "策略中心",
        roles: managementRoles,
      },
      {
        path: "/medical-secretary-config/index",
        label: "医保秘书配置",
        roles: managementRoles,
      },
      {
        path: "/mapping-config/index",
        label: "科室映射配置",
        roles: managementRoles,
      },
      {
        path: "/insurance-category-config/index",
        label: "业务分类配置",
        roles: managementRoles,
      },
    ],
  },
];

export const hiddenRoutes = [
  "/task-management/task-list/issue-data/index",
  "/task-management/task-list/data-query/index",
  "/task-management/task-list/import-records/index",
  "/task-fill-report/departments/fill-report/index",
  "/task-fill-report/departments/fill-report/charge-details",
  "/data-review/audit/index",
  "/data-review/historical-data/index",
  "/review-template/add-review-template/index",
  "/deduction-management/task-details/index",
  "/deduction-management/import-records/index",
];

export const activeMenuMap: Record<string, string> = {
  "/task-management/task-list/issue-data/index": "/task-management/task-list/index",
  "/task-management/task-list/data-query/index": "/task-management/task-list/index",
  "/task-management/task-list/import-records/index": "/task-management/task-list/index",
  "/task-fill-report/departments/fill-report/index": "/task-fill-report/departments/index",
  "/task-fill-report/departments/fill-report/charge-details": "/task-fill-report/departments/index",
  "/data-review/audit/index": "/data-review/index",
  "/data-review/historical-data/index": "/data-review/index",
  "/review-template/add-review-template/index": "/review-template/index",
  "/deduction-management/task-details/index": "/deduction-management/index",
  "/deduction-management/import-records/index": "/deduction-management/index",
};
