/**
 * V1.1 管理员直审状态机（纯函数）。
 * 口径以 docs/specs/audit-state-machine-v1.1.md 为准。
 */

export type DetailStatus = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type SubtaskStatus = "END" | "REJECTED" | "FILLING" | "SUBMITTED" | "COMPLETE";
export type MainTaskStatus = "CREATE" | "PUBLISH" | "SUBMITTED" | "COMPLETE" | "END";
export type AuditDecision = "approve" | "reject";

export interface BusinessSnapshot {
  isAppeal: "" | "申诉" | "不申诉";
  appealReason: string;
  appealRemark: string;
  attachment: string;
}

export interface DetailLike {
  id?: string;
  isRemoved?: boolean;
  doNotIssue?: boolean;
  fillStatus?: number;
  auditStatus?: number;
  statusBeforeSubmit?: DetailStatus | null;
  submitSnapshot?: BusinessSnapshot | null;
  isAiFilled?: boolean;
  manuallyEdited?: boolean;
  manualDispatchCleared?: boolean;
  manualDepartmentSwitched?: boolean;
  reviewOpinion?: string;
  evidence?: string[];
  data?: {
    IS_APPEAL?: string;
    APPEAL_REASON?: string;
    APPEAL_REMARK?: string;
    APPEAL_ATTACHMENT?: string;
    DISPATCH_DEPT?: string;
    [key: string]: unknown;
  };
}

export interface MainTaskInput {
  status?: string;
  issued?: boolean;
  manuallyEnded?: boolean;
}

export interface OperationResult<T> {
  ok: boolean;
  reason?: string;
  incompleteCount?: number;
  record?: T;
  records?: T[];
}

const DETAIL_STATUSES: DetailStatus[] = [0, 1, 2, 3, 4, 5, 6];

export function canonicalDetailStatus(status: unknown): DetailStatus | null {
  const value = Number(status);
  if (value === 51 || value === 52) return 0;
  return DETAIL_STATUSES.includes(value as DetailStatus) ? (value as DetailStatus) : null;
}

export function isTerminalDetailStatus(status: unknown): boolean {
  const canonical = canonicalDetailStatus(status);
  return canonical === 3 || canonical === 4;
}

export function isEffectiveDetail(record: DetailLike | null | undefined): boolean {
  if (!record) return false;
  if (record.isRemoved) return false;
  if (record.doNotIssue) return false;
  return true;
}

export function normalizeAppeal(value: unknown): "" | "申诉" | "不申诉" {
  const text = String(value ?? "").trim();
  if (text === "申诉" || text === "是") return "申诉";
  if (text === "不申诉" || text === "否") return "不申诉";
  return "";
}

export function isDetailFillComplete(record: DetailLike | null | undefined): boolean {
  if (!record) return false;
  const appeal = normalizeAppeal(record.data?.IS_APPEAL);
  if (!appeal) return false;
  if (appeal === "申诉") return String(record.data?.APPEAL_REASON ?? "").trim().length > 0;
  return true;
}

export function captureSnapshot(record: DetailLike | null | undefined): BusinessSnapshot {
  const data = record?.data ?? {};
  return {
    isAppeal: normalizeAppeal(data.IS_APPEAL),
    appealReason: String(data.APPEAL_REASON ?? "").trim(),
    appealRemark: String(data.APPEAL_REMARK ?? "").trim(),
    attachment: String(data.APPEAL_ATTACHMENT ?? "").trim(),
  };
}

export function snapshotsEqual(left: BusinessSnapshot, right: BusinessSnapshot): boolean {
  return left.isAppeal === right.isAppeal
    && left.appealReason === right.appealReason
    && left.appealRemark === right.appealRemark
    && left.attachment === right.attachment;
}

function cloneDetail<T extends DetailLike>(record: T): T {
  return {
    ...record,
    data: record.data ? { ...record.data } : record.data,
    submitSnapshot: record.submitSnapshot ? { ...record.submitSnapshot } : record.submitSnapshot,
  };
}

function withStatus<T extends DetailLike>(record: T, status: DetailStatus): T {
  return { ...record, fillStatus: status, auditStatus: status };
}

export function classifyUnsubmitted(record: DetailLike): 0 | 1 | 2 {
  if (!isDetailFillComplete(record)) return 0;
  if (record.isAiFilled && !record.manuallyEdited) return 1;
  return 2;
}

export function deriveSubtaskStatus(details: DetailLike[], parentEnded: boolean): SubtaskStatus | null {
  const effective = details.filter((record) => isEffectiveDetail(record));
  if (effective.length === 0) return null;
  if (parentEnded) return "END";
  const statuses = effective.map((record) => canonicalDetailStatus(record.fillStatus) ?? 0);
  if (statuses.some((status) => status === 5)) return "REJECTED";
  if (statuses.some((status) => status === 0 || status === 1 || status === 2)) return "FILLING";
  if (statuses.some((status) => status === 6)) return "SUBMITTED";
  if (statuses.every((status) => status === 3 || status === 4)) return "COMPLETE";
  return "FILLING";
}

export function deriveMainTaskStatus(task: MainTaskInput, subtaskStatuses: Array<SubtaskStatus | null>): MainTaskStatus {
  if (task.manuallyEnded || task.status === "END") return "END";
  const issued = task.issued ?? task.status !== "CREATE";
  if (!issued) return "CREATE";
  const present = subtaskStatuses.filter((status): status is SubtaskStatus => status !== null);
  if (present.length === 0 || present.some((status) => status === "FILLING" || status === "REJECTED")) {
    return "PUBLISH";
  }
  if (present.every((status) => status === "COMPLETE")) return "COMPLETE";
  if (present.every((status) => status === "SUBMITTED" || status === "COMPLETE") && present.some((status) => status === "SUBMITTED")) {
    return "SUBMITTED";
  }
  return "PUBLISH";
}

export function departmentNameOf(record: DetailLike): string {
  return String(record.data?.DISPATCH_DEPT ?? "").trim();
}

export function effectiveDepartmentNames(records: DetailLike[]): string[] {
  const names: string[] = [];
  records.forEach((record) => {
    if (!isEffectiveDetail(record)) return;
    const name = departmentNameOf(record);
    if (name && !names.includes(name)) names.push(name);
  });
  return names;
}

export function saveDraft<T extends DetailLike>(record: T, patch: DetailLike["data"], parentEnded: boolean): OperationResult<T> {
  if (parentEnded) return { ok: false, reason: "任务已结束，不能修改明细" };
  const status = canonicalDetailStatus(record.fillStatus) ?? 0;
  if (status === 3 || status === 4) return { ok: false, reason: "审核通过或审核变更的明细已锁定，不能修改" };
  if (status === 6) return { ok: false, reason: "待审核明细请先撤回后再修改" };
  const next = cloneDetail(record);
  next.data = { ...(next.data ?? {}), ...(patch ?? {}) };
  next.manuallyEdited = true;
  if (status === 5) {
    return { ok: true, record: withStatus(next, 5) };
  }
  const filled = isDetailFillComplete(next) ? 2 : 0;
  return { ok: true, record: withStatus(next, filled) };
}

export function applyAiResult<T extends DetailLike>(record: T, aiData: DetailLike["data"], parentEnded: boolean): T {
  if (parentEnded) return record;
  const status = canonicalDetailStatus(record.fillStatus) ?? 0;
  if (record.manuallyEdited || status === 2 || status === 3 || status === 4 || status === 5 || status === 6) {
    return record;
  }
  const next = cloneDetail(record);
  next.data = { ...(next.data ?? {}), ...(aiData ?? {}) };
  next.isAiFilled = true;
  next.manuallyEdited = false;
  const filled: DetailStatus = isDetailFillComplete(next) ? 1 : 0;
  return withStatus(next, filled);
}

export function submitDepartment<T extends DetailLike>(records: T[]): OperationResult<T> {
  const cloned = records.map((record) => cloneDetail(record));
  let incompleteCount = 0;
  cloned.forEach((record) => {
    if (!isEffectiveDetail(record)) return;
    const status = canonicalDetailStatus(record.fillStatus) ?? 0;
    if (status === 0 || ((status === 1 || status === 2 || status === 5) && !isDetailFillComplete(record))) {
      incompleteCount += 1;
    }
  });
  if (incompleteCount > 0) {
    return {
      ok: false,
      incompleteCount,
      reason: `有 ${incompleteCount} 条明细未完善，整科无法提交`,
    };
  }
  const updated = cloned.map((record) => {
    if (!isEffectiveDetail(record)) return record;
    const status = canonicalDetailStatus(record.fillStatus);
    if (status !== 1 && status !== 2 && status !== 5) return record;
    return {
      ...withStatus(record, 6),
      statusBeforeSubmit: status,
      submitSnapshot: captureSnapshot(record),
    };
  });
  return { ok: true, records: updated };
}

export function withdrawDepartment<T extends DetailLike>(records: T[]): OperationResult<T> {
  const blocked = records.some((record) => isEffectiveDetail(record) && (canonicalDetailStatus(record.fillStatus) ?? 0) === 5);
  if (blocked) return { ok: false, reason: "本科室存在审核驳回明细，全科禁止撤回" };
  const updated = records.map((record) => {
    const next = cloneDetail(record);
    if (!isEffectiveDetail(next) || (canonicalDetailStatus(next.fillStatus) ?? 0) !== 6) return next;
    const previous = next.statusBeforeSubmit;
    const restored: DetailStatus = previous === 1 || previous === 2 || previous === 5
      ? previous
      : classifyUnsubmitted(next);
    return {
      ...withStatus(next, restored),
      statusBeforeSubmit: null,
      submitSnapshot: null,
    };
  });
  return { ok: true, records: updated };
}

export function auditDetail<T extends DetailLike>(args: {
  record: T;
  nextData?: DetailLike["data"];
  decision: AuditDecision;
  parentEnded: boolean;
  parentIssued: boolean;
  openedSnapshot?: BusinessSnapshot | null;
}): OperationResult<T> {
  if (args.parentEnded) return { ok: false, reason: "任务已结束，不能审核" };
  if (!args.parentIssued) return { ok: false, reason: "任务尚未下发，不能审核" };
  const status = canonicalDetailStatus(args.record.fillStatus) ?? 0;
  if (status === 3 || status === 4) return { ok: false, reason: "终态明细已锁定，不能再审或驳回" };
  const next = cloneDetail(args.record);
  if (args.nextData) next.data = { ...(next.data ?? {}), ...args.nextData };

  if (args.decision === "reject") {
    if (status !== 6) return { ok: false, reason: "未提交或已驳回的明细不能直接驳回" };
    return { ok: true, record: withStatus(next, 5) };
  }

  if (status === 6) {
    const baseline = args.record.submitSnapshot ?? captureSnapshot(args.record);
    const changed = !snapshotsEqual(baseline, captureSnapshot(next));
    return { ok: true, record: withStatus(next, changed ? 4 : 3) };
  }

  if (status === 0 || status === 1 || status === 2 || status === 5) {
    if (!isDetailFillComplete(next)) return { ok: false, reason: "直接审核前须补齐是否申诉；申诉时申诉理由不能为空" };
    if (status === 0) return { ok: true, record: withStatus(next, 4) };
    const baseline = args.openedSnapshot ?? captureSnapshot(args.record);
    const changed = !snapshotsEqual(baseline, captureSnapshot(next));
    return { ok: true, record: withStatus(next, changed ? 4 : 3) };
  }

  return { ok: false, reason: "当前状态不能审核" };
}

export function canBatchApprove(record: DetailLike, parentEnded: boolean): boolean {
  if (parentEnded || !isEffectiveDetail(record)) return false;
  const status = canonicalDetailStatus(record.fillStatus) ?? 0;
  if (status !== 1 && status !== 2 && status !== 5 && status !== 6) return false;
  return isDetailFillComplete(record);
}

export function switchDetailDepartment<T extends DetailLike>(record: T, nextDepartment: string, parentEnded: boolean): OperationResult<T> {
  if (parentEnded) return { ok: false, reason: "任务已结束，不能切换科室" };
  const status = canonicalDetailStatus(record.fillStatus) ?? 0;
  if (status === 3 || status === 4) return { ok: false, reason: "审核通过或审核变更的明细不能切换科室" };
  const next = cloneDetail(record);
  next.data = { ...(next.data ?? {}), DISPATCH_DEPT: nextDepartment };
  if (!nextDepartment.trim()) next.manualDispatchCleared = true;
  else delete next.manualDispatchCleared;
  if (status === 6) {
    const restored = classifyUnsubmitted(record);
    return {
      ok: true,
      record: {
        ...withStatus(next, restored),
        statusBeforeSubmit: null,
        submitSnapshot: null,
      },
    };
  }
  return { ok: true, record: next };
}

export function canOverwriteByImport(record: DetailLike, parentEnded: boolean): boolean {
  if (parentEnded) return false;
  return !isTerminalDetailStatus(record.fillStatus);
}

export function applyImportedContent<T extends DetailLike>(
  record: T,
  row: DetailLike["data"],
  parentEnded: boolean,
): OperationResult<T> {
  if (!canOverwriteByImport(record, parentEnded)) {
    return { ok: false, reason: "审核通过或审核变更的明细不能被导入覆盖或删除", record };
  }
  const status = canonicalDetailStatus(record.fillStatus) ?? 0;
  const next = cloneDetail(record);
  next.data = { ...(next.data ?? {}), ...(row ?? {}) };
  next.manuallyEdited = true;
  if (status === 5) return { ok: true, record: withStatus(next, 5) };
  if (status === 6) {
    return {
      ok: true,
      record: {
        ...withStatus(next, 6),
        submitSnapshot: captureSnapshot(next),
      },
    };
  }
  const filled: DetailStatus = isDetailFillComplete(next) ? 2 : 0;
  return { ok: true, record: withStatus(next, filled) };
}

export function isPublicityComplete(readFlags: boolean[]): boolean {
  return readFlags.length > 0 && readFlags.every(Boolean);
}

export interface FillFilterState {
  statuses: string[];
  pendingOnly: boolean;
}

export function fillFilter(choice: boolean | string[]): FillFilterState {
  return typeof choice === "boolean"
    ? { statuses: [], pendingOnly: choice }
    : { statuses: choice.filter(Boolean), pendingOnly: false };
}

export function initialFillFilter(status: string | null): FillFilterState {
  return fillFilter(status === "FILLING" || status === "PUBLISH" || status === "REJECTED");
}

export function isPendingFill(record: DetailLike) {
  return isEffectiveDetail(record) && [0, 1, 2, 5].includes(Number(record.fillStatus));
}
