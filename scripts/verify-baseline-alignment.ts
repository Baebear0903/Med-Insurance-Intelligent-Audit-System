import assert from "node:assert/strict";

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

const { mockApi: api, STORAGE_KEYS: keys } = await import("../src/lib/mockData.ts");
const { fillFilter, initialFillFilter, isPendingFill, deriveSubtaskStatus } = await import("../src/lib/auditStateMachine.ts");
const { isTaskRematching, setTaskRematching, setTaskParsing } = await import("../src/lib/taskParsingStore.ts");
const { detailStatusLabel } = await import("../src/lib/constants.ts");

const id = "DEMO";
const row = (id: string, fillStatus: number, department = "原科室") => ({
  id, fillStatus, data: { DISPATCH_DEPT: department, ORDER_DEPT: "心内", IS_APPEAL: "不申诉" },
  standardVisit: { VISIT_ID: "DEMO" },
});
function seed(status: string, details: unknown[], templateId = "TPL_GZ_YB") {
  memory.setItem(keys.TASKS, JSON.stringify([{ id, name: id, status, templateId, aiBatch: { running: true } }]));
  memory.setItem(keys.taskDetails(id), JSON.stringify(details));
}
const tasks = () => JSON.parse(memory.getItem(keys.TASKS)!);
const records = () => JSON.parse(memory.getItem(keys.taskDetails(id))!);

seed("PUBLISH", [row("a", 0, "甲科"), row("b", 0, "乙科"),
  { ...row("c", 0), doNotIssue: true }, { ...row("d", 0), isRemoved: true }], "TPL_DED");
const canRead = (names: string[]) => api.canConfirmDepartmentRead(tasks()[0], "SECRETARY_SURGERY", names);
assert.ok(canRead(["甲科"]));
assert.equal(api.confirmDepartmentRead(id, ["甲科"]).completed, false);
assert.equal(canRead(["甲科"]), false);
assert.equal(canRead(["甲科", "原科室"]), false);
assert.ok(canRead(["甲科", "乙科"]));
assert.ok(api.canConfirmDepartmentRead(tasks()[0], "SYSTEM_ADMIN", null));
assert.equal(api.canConfirmDepartmentRead(tasks()[0], "INSURANCE_ADMIN", null), false);
assert.deepEqual(tasks().map(t => t.status), ["PUBLISH", "COMPLETE", "FILLING"]);
assert.deepEqual(api.confirmDepartmentRead(id, ["乙科"]), { ok: true, completed: true, ended: false });
assert.deepEqual(tasks().map(t => t.status), ["COMPLETE", "COMPLETE", "COMPLETE"]);
assert.equal(api.canConfirmDepartmentRead(tasks()[0], "SYSTEM_ADMIN", null), false);
assert.equal(api.endTask(id), true);
assert.equal(api.canConfirmDepartmentRead(tasks()[0], "SYSTEM_ADMIN", null), false);
assert.deepEqual(tasks().map(t => t.status), ["END", "END", "END"]);
assert.equal(api.switchTaskDetailDepartments(id, [{ id: "a", department: "乙科" }]).ok, false);
console.log("通过：公示部分已读、全部已读、人工结束、结束后禁止切科");

const rows = [0, 1, 2, 3, 4, 5, 6].map(code => row(String(code), code));
assert.deepEqual(rows.filter(isPendingFill).map(r => r.fillStatus), [0, 1, 2, 5]);
assert.equal(isPendingFill({ ...rows[0], isRemoved: true }), false);
assert.equal(isPendingFill({ ...rows[1], doNotIssue: true }), false);
for (const status of ["FILLING", "PUBLISH", "REJECTED", "SUBMITTED", "COMPLETE", "END"]) {
  assert.deepEqual(initialFillFilter(status), { statuses: [], pendingOnly: ["FILLING", "PUBLISH", "REJECTED"].includes(status) });
}
assert.equal(initialFillFilter(deriveSubtaskStatus([rows[6]], false)).pendingOnly, false);
assert.equal(initialFillFilter(deriveSubtaskStatus([rows[5]], false)).pendingOnly, true);
const matchByFilter = (filter: { statuses: string[]; pendingOnly: boolean }) =>
  rows.filter(r => (!filter.pendingOnly || isPendingFill(r))
    && (filter.statuses.length === 0 || filter.statuses.includes(detailStatusLabel(Number(r.fillStatus)))));
const multi = fillFilter([detailStatusLabel(5), detailStatusLabel(6)]);
assert.deepEqual(multi, { statuses: ["审核驳回", "待审核"], pendingOnly: false });
assert.deepEqual(matchByFilter(multi).map(r => r.fillStatus), [5, 6]);
assert.deepEqual(fillFilter(true), { statuses: [], pendingOnly: true });
assert.deepEqual(fillFilter(false), fillFilter([]));
assert.deepEqual(matchByFilter(fillFilter([])).map(r => r.fillStatus), [0, 1, 2, 3, 4, 5, 6]);
console.log("通过：待处理四态、有效范围、角色视角默认值、多选筛选和状态互斥");

seed("CREATE", [{ ...rows[0], isRemoved: true }]);
assert.equal(api.startVisitRematch(id).reason, "当前任务暂无已导入数据，无法重新匹配就诊");
seed("CREATE", rows);
assert.equal(api.reissueTask(id).ok, false);
assert.ok(api.startVisitRematch(id).ok && api.completeVisitRematch(id).ok);
assert.equal(tasks().length, 1);
assert.equal(tasks()[0].status, "CREATE");
console.log("通过：待下发仅允许匹配，拒绝无有效导入数据");

for (const status of ["PUBLISH", "SUBMITTED"]) {
  const pending = { ...rows[6], submitSnapshot: { isAppeal: "不申诉" } };
  const details = [
    { ...rows[0], manualDepartmentSwitched: true, data: { ...rows[0].data, DISPATCH_DEPT: "手工科" } },
    pending, rows[3], rows[4], { ...rows[2], isRemoved: true },
    { ...pending, id: "same", data: { ...pending.data, DISPATCH_DEPT: "心血管内科" } },
    { ...rows[5], data: { ...rows[5].data, ORDER_DEPT: "", EXECUTE_DEPT: "重症医学科", ORDER_DOC_DEPT: "医生科" } },
  ];
  if (status === "SUBMITTED") {
    // 已提交任务的有效明细仅含待审核与终态。
    details[0].fillStatus = 6;
    details[6].fillStatus = 6;
  }
  seed(status, details);
  api.syncTaskStatus(id);
  assert.equal(tasks()[0].status, status);
  setTaskParsing(id, true);
  assert.ok(!api.reissueTask(id).ok && !api.startVisitRematch(id).ok);
  setTaskParsing(id, false);
  assert.ok(api.reissueTask(id).ok);
  const after = records();
  assert.ok(!isTaskRematching(id) && tasks()[0].aiBatch.running);
  assert.deepEqual(after.map(r => r.standardVisit), details.map(r => r.standardVisit));
  for (const i of [0, 2, 3, 4, 5]) assert.deepEqual(after[i], details[i]);
  assert.equal(after[1].data.DISPATCH_DEPT, "心血管内科");
  assert.equal(after[1].fillStatus, 2);
  assert.equal(after[1].submitSnapshot, null);
  assert.equal(after[6].data.DISPATCH_DEPT, "医生科");
  assert.equal(after[6].fillStatus, status === "SUBMITTED" ? 2 : 5);
  assert.equal(tasks()[0].status, "PUBLISH");

  seed(status, details);
  assert.ok(api.startVisitRematch(id).ok);
  assert.ok(isTaskRematching(id) && !tasks()[0].aiBatch.running);
  assert.ok(!api.reissueTask(id).ok && !api.startVisitRematch(id).ok);
  assert.ok(api.completeVisitRematch(id).ok && !isTaskRematching(id));
  assert.equal(records()[0].manualDepartmentSwitched, false);
  assert.equal(records()[0].data.DISPATCH_DEPT, "普通外科");
  for (const i of [2, 3, 4]) assert.deepEqual(records()[i], details[i]);
  console.log("通过：" + status + " 纯重发、重匹配、锁、AI、切科退回、终态与快照保护");
}

for (const status of ["PUBLISH", "SUBMITTED"]) {
  const first = row("special", status === "SUBMITTED" ? 6 : 0, "普通外科");
  seed(status, [first]);
  assert.ok(api.startVisitRematch(id).ok);
  assert.ok(api.completeVisitRematch(id).ok);
  const matched = records()[0];
  assert.equal(tasks()[0].status, status);
  assert.equal(matched.data.ORDER_DEPT, "重症医学科");
  assert.ok(!matched.data.ORDER_DOC_DEPT);
  assert.equal(matched.standardVisit.ORDER_DOC_DEPT, "普通外科");
  assert.equal(matched.data.DISPATCH_DEPT, "普通外科");
  assert.ok(api.reissueTask(id).ok);
  assert.equal(records()[0].data.DISPATCH_DEPT, "普通外科");
  assert.equal(api.getTaskDetailRecords(id)[0].data.DISPATCH_DEPT, "普通外科");
  assert.deepEqual(records()[0], matched);
  console.log("通过：" + status + " 真实重匹配后直接纯重发保留特殊映射与原状态");
}

const noSource = { id: "none", fillStatus: 6, data: { DISPATCH_DEPT: "原科室" }, submitSnapshot: { isAppeal: "申诉" } };
const noDoctor = { ...noSource, id: "missing", data: { ...noSource.data, ORDER_DEPT: "重症医学科" } };
seed("PUBLISH", [
  noSource, noDoctor,
  { id: "blank", fillStatus: 0, data: { ORDER_DEPT: " ", ORDER_DOC_DEPT: "" },
    standardVisit: { ORDER_DEPT: "重症医学科", ORDER_DOC_DEPT: "普通外科" } },
  { id: "execute", fillStatus: 0, data: { EXECUTE_DEPT: "" }, standardVisit: { EXECUTE_DEPT: "心内" } },
  { id: "priority", fillStatus: 0, data: { ORDER_DEPT: "儿科", ORDER_DOC_DEPT: "医生科" },
    standardVisit: { ORDER_DEPT: "心内", ORDER_DOC_DEPT: "普通外科" } },
]);
assert.ok(api.reissueTask(id).ok);
assert.deepEqual(records().slice(0, 2), [noSource, noDoctor]);
assert.deepEqual(records().slice(2).map(r => r.data.DISPATCH_DEPT), ["普通外科", "心血管内科", "医生科"]);
assert.ok(api.startVisitRematch(id).ok && api.completeVisitRematch(id).ok);
const miss = records()[4];
assert.equal(miss.data.DISPATCH_DEPT, "");
assert.equal(miss.manualDispatchCleared, true);
assert.equal(miss.manualDepartmentSwitched, false);
console.log("通过：来源缺失保留科室与提交快照，空值回退、非空优先、强刷新未命中置空");

seed("PUBLISH", [rows[0], rows[1], rows[2], rows[5]]);
api.syncTaskStatus(id);
assert.equal(tasks()[1].departmentName, "原科室");
assert.ok(api.switchTaskDetailDepartments(id, [{ id: "0", department: "手工科" }]).ok);
assert.equal(records()[0].manualDepartmentSwitched, true);
memory.setItem("regular_mapping_rules_v5", JSON.stringify([{ sourceName: "心内", targetName: "新科室" }]));
assert.ok(api.reissueTask(id).ok);
assert.deepEqual(records().map(r => r.fillStatus), [0, 1, 2, 5]);
assert.deepEqual(records().map(r => r.data.DISPATCH_DEPT), ["手工科", "新科室", "新科室", "新科室"]);
assert.deepEqual(tasks().slice(1).map(t => t.departmentName), ["手工科", "新科室"]);
console.log("通过：手工切科持久化、配置映射、空科室移出");

for (const [status, template] of [["COMPLETE", "TPL_GZ_YB"], ["END", "TPL_GZ_YB"], ["PUBLISH", "TPL_DED"]]) {
  seed(status, rows, template);
  assert.ok(!api.reissueTask(id).ok && !api.startVisitRematch(id).ok);
  setTaskRematching(id, true);
  assert.equal(api.completeVisitRematch(id).ok, false);
  setTaskRematching(id, false);
  assert.deepEqual(records(), rows);
}
console.log("通过：审核完成、已结束和明细下发拒绝重发与重匹配，全部断言通过");
