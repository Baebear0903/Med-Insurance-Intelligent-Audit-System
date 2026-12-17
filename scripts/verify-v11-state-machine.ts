import {
  applyAiResult,
  auditDetail,
  canBatchApprove,
  captureSnapshot,
  deriveMainTaskStatus,
  deriveSubtaskStatus,
  effectiveDepartmentNames,
  isDetailFillComplete,
  saveDraft,
  isPublicityComplete,
  submitDepartment,
  switchDetailDepartment,
  withdrawDepartment,
  type DetailLike,
} from "../src/lib/auditStateMachine.ts";

let failed = 0;

function assert(condition: boolean, message: string) {
  if (!condition) {
    failed += 1;
    console.error(`FAIL ${message}`);
    return;
  }
  console.log(`PASS ${message}`);
}

function detail(partial: DetailLike): DetailLike {
  return {
    id: partial.id ?? "D1",
    isRemoved: false,
    doNotIssue: false,
    fillStatus: 0,
    ...partial,
    data: { IS_APPEAL: "", APPEAL_REASON: "", ...(partial.data ?? {}) },
  };
}

console.log("1. 明细 7 态与填报完整性");
assert(isDetailFillComplete(detail({ data: {} })) === false, "未选择是否申诉时不完整");
assert(isDetailFillComplete(detail({ data: { IS_APPEAL: "申诉", APPEAL_REASON: "  " } })) === false, "申诉但理由为空时不完整");
assert(isDetailFillComplete(detail({ data: { IS_APPEAL: "申诉", APPEAL_REASON: "指征明确" } })) === true, "申诉且理由非空时完整");
assert(isDetailFillComplete(detail({ data: { IS_APPEAL: "不申诉", APPEAL_REASON: "" } })) === true, "不申诉无需理由");
const incompleteAi = applyAiResult(detail({ fillStatus: 0 }), { IS_APPEAL: "", APPEAL_REASON: "" }, false);
assert(incompleteAi.fillStatus === 0, "AI 产出不完整时保持未填报");
const completeAi = applyAiResult(detail({ fillStatus: 0 }), { IS_APPEAL: "不申诉" }, false);
assert(completeAi.fillStatus === 1 && completeAi.isAiFilled === true, "完整 AI 产出进入 AI填报");
const manualKept = applyAiResult(detail({ fillStatus: 2, manuallyEdited: true, data: { IS_APPEAL: "申诉", APPEAL_REASON: "人工" } }), { IS_APPEAL: "不申诉" }, false);
assert(manualKept.fillStatus === 2 && manualKept.data?.IS_APPEAL === "申诉", "人工填报不被晚到 AI 覆盖");

console.log("2. 科室子任务与主任务聚合");
const removed = detail({ id: "removed", isRemoved: true, fillStatus: 3 });
const skipped = detail({ id: "skip", doNotIssue: true, fillStatus: 3 });
assert(deriveSubtaskStatus([removed, skipped], false) === null, "仅有软删和标记不下发时科室不进入子任务");
assert(deriveSubtaskStatus([detail({ fillStatus: 3 })], true) === "END", "主任务已结束时子任务为已结束");
assert(deriveSubtaskStatus([detail({ fillStatus: 5 }), detail({ fillStatus: 0 })], false) === "REJECTED", "存在驳回优先于未填报");
assert(deriveSubtaskStatus([detail({ fillStatus: 0 }), detail({ fillStatus: 6 })], false) === "FILLING", "存在未填报时为填报中");
assert(deriveSubtaskStatus([detail({ fillStatus: 6 }), detail({ fillStatus: 3 })], false) === "SUBMITTED", "存在待审核时为已提交");
assert(deriveSubtaskStatus([detail({ fillStatus: 3 }), detail({ fillStatus: 4 })], false) === "COMPLETE", "全部终态时为审核完成");
assert(deriveMainTaskStatus({ manuallyEnded: true, status: "PUBLISH" }, ["FILLING"]) === "END", "人工结束优先");
assert(deriveMainTaskStatus({ status: "CREATE" }, ["COMPLETE"]) === "CREATE", "尚未下发保持待下发");
assert(deriveMainTaskStatus({ status: "PUBLISH", issued: true }, []) === "PUBLISH", "已下发但无有效子任务为填报中");
assert(deriveMainTaskStatus({ status: "PUBLISH", issued: true }, ["REJECTED", "COMPLETE"]) === "PUBLISH", "存在已驳回时主任务为填报中");
assert(deriveMainTaskStatus({ status: "PUBLISH", issued: true }, ["COMPLETE", "COMPLETE"]) === "COMPLETE", "全部审核完成");
assert(deriveMainTaskStatus({ status: "PUBLISH", issued: true }, ["SUBMITTED", "COMPLETE"]) === "SUBMITTED", "已提交与审核完成混合为已提交");

console.log("3. 直审、禁直驳与终态锁");
const blank = detail({ id: "blank", fillStatus: 0, data: { IS_APPEAL: "", APPEAL_REASON: "" } });
const directIncomplete = auditDetail({ record: blank, nextData: { IS_APPEAL: "申诉", APPEAL_REASON: "" }, decision: "approve", parentEnded: false, parentIssued: true });
assert(directIncomplete.ok === false, "未填报未补齐不能直审");
const directZero = auditDetail({ record: blank, nextData: { IS_APPEAL: "申诉", APPEAL_REASON: "补齐" }, decision: "approve", parentEnded: false, parentIssued: true });
assert(directZero.ok === true && directZero.record?.fillStatus === 4, "未填报补齐后固定审核变更");
const aiRecord = detail({ id: "ai", fillStatus: 1, isAiFilled: true, data: { IS_APPEAL: "不申诉", APPEAL_REASON: "" } });
const directSame = auditDetail({ record: aiRecord, nextData: aiRecord.data, decision: "approve", parentEnded: false, parentIssued: true, openedSnapshot: captureSnapshot(aiRecord) });
assert(directSame.ok === true && directSame.record?.fillStatus === 3, "AI填报未改内容直审为审核通过");
const directChanged = auditDetail({ record: aiRecord, nextData: { IS_APPEAL: "申诉", APPEAL_REASON: "改了" }, decision: "approve", parentEnded: false, parentIssued: true, openedSnapshot: captureSnapshot(aiRecord) });
assert(directChanged.ok === true && directChanged.record?.fillStatus === 4, "直审改动内容为审核变更");
const directReject = auditDetail({ record: aiRecord, decision: "reject", parentEnded: false, parentIssued: true });
assert(directReject.ok === false && aiRecord.fillStatus === 1, "不能对未提交明细直接驳回");
const locked = detail({ fillStatus: 3, data: { IS_APPEAL: "不申诉" } });
assert(auditDetail({ record: locked, decision: "approve", parentEnded: false, parentIssued: true }).ok === false, "审核通过不能再审");
assert(auditDetail({ record: detail({ fillStatus: 4 }), decision: "reject", parentEnded: false, parentIssued: true }).ok === false, "审核变更不能驳回");
const pending = detail({
  fillStatus: 6,
  statusBeforeSubmit: 2,
  submitSnapshot: { isAppeal: "申诉", appealReason: "原理由", appealRemark: "", attachment: "" },
  data: { IS_APPEAL: "申诉", APPEAL_REASON: "原理由" },
});
const normalPass = auditDetail({ record: pending, nextData: pending.data, decision: "approve", parentEnded: false, parentIssued: true });
assert(normalPass.ok === true && normalPass.record?.fillStatus === 3, "待审核按提交快照未改则审核通过");
const normalReject = auditDetail({ record: pending, decision: "reject", parentEnded: false, parentIssued: true });
assert(normalReject.ok === true && normalReject.record?.fillStatus === 5, "待审核可以驳回");
assert(canBatchApprove(detail({ fillStatus: 0 }), false) === false, "批量通过不含未填报");
assert(canBatchApprove(detail({ fillStatus: 2, data: { IS_APPEAL: "不申诉" } }), false) === true, "批量通过允许完整已填报");

console.log("4. 驳回草稿、原子提交与精准撤回");
const rejected = detail({ fillStatus: 5, data: { IS_APPEAL: "申诉", APPEAL_REASON: "旧理由" } });
const draft = saveDraft(rejected, { APPEAL_REASON: "新草稿" }, false);
assert(draft.ok === true && draft.record?.fillStatus === 5 && draft.record.data?.APPEAL_REASON === "新草稿", "驳回保存草稿保持审核驳回");
const department = [
  detail({ id: "a", fillStatus: 2, data: { IS_APPEAL: "申诉", APPEAL_REASON: "完整" } }),
  detail({ id: "b", fillStatus: 0, data: {} }),
];
const blockedSubmit = submitDepartment(department);
assert(blockedSubmit.ok === false && (blockedSubmit.incompleteCount ?? 0) > 0, "存在未填报时整科提交失败");
const ready = [
  detail({ id: "a", fillStatus: 1, isAiFilled: true, data: { IS_APPEAL: "不申诉" } }),
  detail({ id: "b", fillStatus: 5, data: { IS_APPEAL: "申诉", APPEAL_REASON: "重提" } }),
  detail({ id: "c", fillStatus: 6, statusBeforeSubmit: 2, data: { IS_APPEAL: "不申诉" } }),
  detail({ id: "d", fillStatus: 3, data: { IS_APPEAL: "不申诉" } }),
];
const submitted = submitDepartment(ready);
const submittedA = submitted.records?.find((record) => record.id === "a");
const submittedB = submitted.records?.find((record) => record.id === "b");
const submittedC = submitted.records?.find((record) => record.id === "c");
const submittedD = submitted.records?.find((record) => record.id === "d");
assert(submitted.ok === true && submittedA?.fillStatus === 6 && submittedA.statusBeforeSubmit === 1, "提交记录进入待审核前的原状态");
assert(submittedB?.fillStatus === 6 && submittedB.statusBeforeSubmit === 5, "驳回重提记录原状态");
assert(submittedC?.fillStatus === 6 && submittedD?.fillStatus === 3, "已有待审核和终态不受提交影响");
const withReject = [
  detail({ id: "pending", fillStatus: 6, statusBeforeSubmit: 2, data: { IS_APPEAL: "不申诉" } }),
  detail({ id: "reject", fillStatus: 5, data: { IS_APPEAL: "申诉", APPEAL_REASON: "仍驳回" } }),
];
assert(withdrawDepartment(withReject).ok === false, "存在驳回时全科禁止撤回");
const withdrawable = [
  detail({ id: "from-ai", fillStatus: 6, statusBeforeSubmit: 1, isAiFilled: true, data: { IS_APPEAL: "不申诉" } }),
  detail({ id: "from-manual", fillStatus: 6, statusBeforeSubmit: 2, manuallyEdited: true, data: { IS_APPEAL: "申诉", APPEAL_REASON: "人工" } }),
  detail({ id: "from-reject", fillStatus: 6, statusBeforeSubmit: 5, data: { IS_APPEAL: "申诉", APPEAL_REASON: "驳回后" } }),
  detail({ id: "locked", fillStatus: 4, data: { IS_APPEAL: "不申诉" } }),
];
const withdrawn = withdrawDepartment(withdrawable);
assert(withdrawn.records?.find((record) => record.id === "from-ai")?.fillStatus === 1, "撤回还原 AI填报");
assert(withdrawn.records?.find((record) => record.id === "from-manual")?.fillStatus === 2, "撤回还原已填报");
assert(withdrawn.records?.find((record) => record.id === "from-reject")?.fillStatus === 5, "撤回还原审核驳回");
assert(withdrawn.records?.find((record) => record.id === "locked")?.fillStatus === 4, "撤回不影响审核变更");
assert(withdrawn.records?.find((record) => record.id === "from-ai")?.submitSnapshot == null, "撤回清空提交快照");

console.log("5. 切科退回、终态禁切与空科室移出");
const moved = switchDetailDepartment(detail({
  fillStatus: 6,
  isAiFilled: true,
  statusBeforeSubmit: 1,
  submitSnapshot: captureSnapshot(detail({ data: { IS_APPEAL: "不申诉" } })),
  data: { IS_APPEAL: "不申诉", DISPATCH_DEPT: "外科" },
}), "内科", false);
assert(moved.ok === true && moved.record?.fillStatus === 1 && moved.record?.data?.DISPATCH_DEPT === "内科" && moved.record?.submitSnapshot == null, "待审核切科退回未提交并清空快照");
const terminalMove = switchDetailDepartment(detail({ fillStatus: 3, data: { DISPATCH_DEPT: "外科", IS_APPEAL: "不申诉" } }), "内科", false);
assert(terminalMove.ok === false, "终态禁止切换科室");
const before = [
  detail({ id: "s1", fillStatus: 2, data: { DISPATCH_DEPT: "外科", IS_APPEAL: "不申诉" } }),
  detail({ id: "s2", fillStatus: 0, data: { DISPATCH_DEPT: "内科" } }),
];
const afterSwitch = switchDetailDepartment(before[0], "内科", false);
const after = [afterSwitch.record!, before[1]];
assert(afterSwitch.ok === true && !effectiveDepartmentNames(after).includes("外科"), "有效明细被切走后原科室退出子任务集合");
assert(deriveSubtaskStatus(after.filter((record) => record.data?.DISPATCH_DEPT === "外科"), false) === null, "空科室不判审核完成");

console.log("6. 公示任务审核完成后由管理员人工结束");
assert(isPublicityComplete([true, true]) === true, "全部有效科室已读后达成审核完成，待管理员结束");
assert(isPublicityComplete([true, false]) === false, "仍有未读科室时未完成");
assert(isPublicityComplete([]) === false, "没有有效科室时未完成");

if (failed > 0) {
  console.error(`未通过 ${failed} 项`);
  process.exit(1);
}
console.log("全部断言通过");
