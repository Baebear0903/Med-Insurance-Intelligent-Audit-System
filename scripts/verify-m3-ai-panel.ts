import {
  buildErrorAnalysis,
  buildScenarioAnalysis,
  canTriggerSingleAiFill,
  collectAppealAttachments,
  getDefaultEvidenceView,
  getVisiblePaymentRequirements,
  scenarioForRecord,
  type AiAnalysisResult,
} from "../src/lib/aiAnalysisMock.ts";

let failed = 0;
const events: string[] = [];

function assert(condition: boolean, message: string) {
  if (!condition) {
    failed += 1;
    console.error(`FAIL ${message}`);
    return;
  }
  console.log(`PASS ${message}`);
}

function installBrowserShim() {
  const map = new Map<string, string>();
  const order: string[] = [];
  const storage = {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      if (!map.has(key)) order.push(key);
      map.set(key, String(value));
    },
    removeItem(key: string) {
      map.delete(key);
      const index = order.indexOf(key);
      if (index >= 0) order.splice(index, 1);
    },
    clear() {
      map.clear();
      order.length = 0;
    },
    key(index: number) {
      return order[index] ?? null;
    },
    get length() {
      return order.length;
    },
  };
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true, writable: true });
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: storage,
      dispatchEvent(event: Event) {
        events.push(event.type);
        return true;
      },
      addEventListener() {},
      removeEventListener() {},
    },
    configurable: true,
    writable: true,
  });
}

function fileNames(analysis: AiAnalysisResult) {
  return (analysis.evidencePoints ?? [])
    .map((point) => point.medicalDocument?.fileName)
    .filter((name): name is string => Boolean(name));
}

console.log("1. 申诉附件命名、去重与反向结论");
const appeal = buildScenarioAnalysis("APPEAL", {
  patientName: "张某",
  visitDate: "20261201",
  itemName: "静脉采血",
});
const appealFiles = fileNames(appeal);
assert(appeal.status === "success" && appeal.decision === "APPEAL", "申诉示例为成功的 APPEAL");
assert(appealFiles.includes("张某_20261201_门诊病历.pdf"), "申诉文书使用姓名_就诊时间_数据来源名称");
assert(appealFiles.every((name) => /^.+_\d{8}_.+\.[A-Za-z0-9]+$/.test(name)), "文书文件名符合约定格式");
assert((appeal.evidencePoints ?? []).some((point) => point.medicalDocument) && (appeal.evidencePoints ?? []).some((point) => !point.medicalDocument), "申诉示例同时包含文书证据点与纯查询证据点");
assert((appeal.projects ?? []).some((project) => project.identityTag === "原始下发项目") && (appeal.projects ?? []).some((project) => project.identityTag === "模型识别项目"), "项目卡片包含两种身份标签");

const existing = ["已有说明.pdf", "张某_20261201_门诊病历.pdf"];
const merged = collectAppealAttachments(appeal, existing);
assert(merged.filter((name) => name === "张某_20261201_门诊病历.pdf").length === 1, "已存在的同名文书不重复挂载");
assert(merged[0] === "已有说明.pdf" && merged.includes("张某_20261201_门诊病历.pdf"), "新文书追加到已有附件之后");
assert(existing.length === 2, "汇总函数不改写调用方原数组");

const noAppeal = buildScenarioAnalysis("NO_APPEAL", { patientName: "李某", visitDate: "20240501", itemName: "胸部CT" });
const unable = buildScenarioAnalysis("UNABLE", { patientName: "王某", visitDate: "20240502", itemName: "静脉采血" });
const errored = buildErrorAnalysis();
const planted: AiAnalysisResult = {
  ...noAppeal,
  evidencePoints: [{
    id: "rogue",
    title: "不应挂载",
    content: "不申诉即使带文书也不自动添加",
    sourceName: "门诊病历",
    queryResult: "查询",
    medicalDocument: { fileName: "李某_20240501_门诊病历.pdf", docTitle: "门诊病历", docContent: "演示" },
  }],
};
assert(collectAppealAttachments(noAppeal, ["原件.pdf"]).join("|") === "原件.pdf", "不申诉不自动添加病历文书");
assert(collectAppealAttachments(planted, ["原件.pdf"]).join("|") === "原件.pdf", "不申诉即使证据点带文书也不添加");
assert(collectAppealAttachments(unable, ["原件.pdf"]).join("|") === "原件.pdf", "无法判断不自动添加病历文书");
assert(collectAppealAttachments(errored, ["原件.pdf"]).join("|") === "原件.pdf", "分析失败不自动添加病历文书");
assert(unable.appealRemark === "AI未找到相关病历数据，无法判断", "无法判断展示指定文案");
assert(Boolean(noAppeal.violationAnalysis?.currentAuditIssue) && Boolean(noAppeal.projects?.length) && Boolean(noAppeal.evidencePoints?.length) && Boolean(noAppeal.reasoningSteps?.length), "不申诉示例包含完整五段内容");

console.log("2. 证据点默认视图与支付要求");
const withDocument = appeal.evidencePoints!.find((point) => point.medicalDocument)!;
const queryOnly = appeal.evidencePoints!.find((point) => !point.medicalDocument)!;
assert(getDefaultEvidenceView(withDocument) === "document", "有文书的证据点默认展示病历文书");
assert(getDefaultEvidenceView(queryOnly) === "query", "无文书的证据点默认展示查询结果");
const visible = getVisiblePaymentRequirements({
  limitedPaymentCondition: "",
  excludedContent: "除外内容",
  itemConnotation: "   ",
  itemDescription: "项目说明正文",
  categoryNotes: "本类说明节选",
});
assert(visible.map((item) => item.label).join("、") === "项目除外内容、项目说明、本类说明", "支付要求只保留非空项且顺序固定");
assert(getVisiblePaymentRequirements({
  limitedPaymentCondition: "条件",
  excludedContent: "除外",
  itemConnotation: "内涵",
  itemDescription: "说明",
  categoryNotes: "本类",
}).map((item) => item.label).join("、") === "限定支付条件、项目除外内容、项目内涵、项目说明、本类说明", "五项都有值时按固定顺序输出");
assert(getVisiblePaymentRequirements({ limitedPaymentCondition: " ", excludedContent: "" }).length === 0, "支付要求全部为空时不输出");

console.log("3. 单条 AI 填报权限");
assert(canTriggerSingleAiFill("SYSTEM_ADMIN", "PUBLISH") === true, "系统管理员在未结束任务可以触发");
assert(canTriggerSingleAiFill("INSURANCE_ADMIN", "SUBMITTED") === true, "医保管理员在未结束任务可以触发");
assert(canTriggerSingleAiFill("SYSTEM_ADMIN", "END") === false, "已结束任务不能触发");
assert(canTriggerSingleAiFill("INSURANCE_ADMIN", "END") === false, "医保管理员在已结束任务不能触发");
assert(canTriggerSingleAiFill("SECRETARY_SURGERY", "PUBLISH") === false, "外科医保秘书不能触发");
assert(canTriggerSingleAiFill("SECRETARY_INTERNAL", "COMPLETE") === false, "内科医保秘书不能触发");

installBrowserShim();
const mock = await import("../src/lib/mockData.ts");
mock.mockApi.resetData();

function readStored(taskId: string) {
  const key = mock.STORAGE_KEYS.taskDetails(taskId);
  return JSON.parse(localStorage.getItem(key) || "[]") as Array<any>;
}

console.log("4. 已结束、人工意见与待审核不被覆盖");
const endedBefore = JSON.stringify(readStored("T_2024_01_GZ"));
const endedEvents = events.length;
const ended = mock.mockApi.runSingleAiFill("T_2024_01_GZ", readStored("T_2024_01_GZ")[0].id);
assert(ended.ok === false, "已结束任务拒绝单条 AI 填报");
assert(JSON.stringify(readStored("T_2024_01_GZ")) === endedBefore, "拒绝时不改写已结束任务明细");
assert(events.length === endedEvents, "拒绝时不派发更新事件");

const manual = readStored("T_2024_05_GZ").find((record) => record.manuallyEdited);
assert(Boolean(manual), "演示种子中存在人工填报明细");
const manualReason = manual.data.APPEAL_REASON;
const manualAppeal = manual.data.IS_APPEAL;
const manualRemark = manual.data.APPEAL_REMARK;
const manualStatus = manual.fillStatus;
const manualAttachment = manual.data.APPEAL_ATTACHMENT;
const manualResult = mock.mockApi.runSingleAiFill("T_2024_05_GZ", manual.id);
const manualAfter = readStored("T_2024_05_GZ").find((record) => record.id === manual.id);
assert(manualResult.ok === true && manualResult.draftApplied === false, "人工填报明细仍会保存 AI 结果且不套用底稿");
assert(manualAfter.data.IS_APPEAL === manualAppeal && manualAfter.data.APPEAL_REASON === manualReason && manualAfter.data.APPEAL_REMARK === manualRemark, "人工填报意见不被覆盖");
assert(manualAfter.fillStatus === manualStatus && manualAfter.data.APPEAL_ATTACHMENT === manualAttachment, "人工填报状态与原附件字段保持不变");
assert(Boolean(manualAfter.aiAnalysis), "人工填报明细仍写入独立的 AI 分析结果");

const june = readStored("T_2024_06_GZ");
const pending = june.find((record) => !String(record.id).endsWith("_9"));
pending.fillStatus = 6;
pending.auditStatus = 6;
pending.manuallyEdited = false;
pending.data.IS_APPEAL = "申诉";
pending.data.APPEAL_REASON = "待审核意见";
pending.data.APPEAL_REMARK = "原备注";
localStorage.setItem(mock.STORAGE_KEYS.taskDetails("T_2024_06_GZ"), JSON.stringify(june));
const pendingResult = mock.mockApi.runSingleAiFill("T_2024_06_GZ", pending.id);
const pendingAfter = readStored("T_2024_06_GZ").find((record) => record.id === pending.id);
assert(pendingResult.ok === true && pendingResult.draftApplied === false, "待审核明细不套用 AI 底稿");
assert(pendingAfter.fillStatus === 6 && pendingAfter.data.APPEAL_REASON === "待审核意见" && pendingAfter.data.APPEAL_REMARK === "原备注", "待审核意见不被覆盖");

console.log("5. 单条触发的申诉挂载、反向结论与报错重试");
const fresh = readStored("T_2024_06_GZ");
const byScenario = (decision: "APPEAL" | "NO_APPEAL" | "UNABLE") => fresh.find((record) => (
  record.id !== pending.id
  && !String(record.id).endsWith("_9")
  && scenarioForRecord(record.id) === decision
  && !record.aiAnalysis
));
const appealRecord = byScenario("APPEAL");
const noAppealRecord = byScenario("NO_APPEAL");
const unableRecord = byScenario("UNABLE");
assert(Boolean(appealRecord && noAppealRecord && unableRecord), "六月种子能覆盖申诉、不申诉和无法判断三种触发");

events.length = 0;
const appealRun = mock.mockApi.runSingleAiFill("T_2024_06_GZ", appealRecord.id);
const appealStored = readStored("T_2024_06_GZ").find((record) => record.id === appealRecord.id);
const mounted = (appealStored.evidence ?? []).filter((name: string) => /^.+_\d{8}_.+\.[A-Za-z0-9]+$/.test(name));
assert(appealRun.ok === true && appealRun.draftApplied === true, "未填报明细套用 AI 底稿");
assert(appealStored.data.IS_APPEAL === "申诉" && appealStored.fillStatus === 1, "申诉底稿写入是否申诉并进入 AI填报");
assert(mounted.length > 0, "申诉结论自动挂载符合命名的病历文书");
assert(events.includes("task_updated"), "成功触发后派发 task_updated");
const appealAgain = mock.mockApi.runSingleAiFill("T_2024_06_GZ", appealRecord.id);
const appealStoredAgain = readStored("T_2024_06_GZ").find((record) => record.id === appealRecord.id);
assert(appealAgain.ok === true, "可再次触发 AI 填报");
assert((appealStoredAgain.evidence ?? []).filter((name: string) => name === mounted[0]).length === 1, "再次触发不会重复挂载同一文书");

const noAppealBefore = (noAppealRecord.evidence ?? []).length;
const noAppealRun = mock.mockApi.runSingleAiFill("T_2024_06_GZ", noAppealRecord.id);
const noAppealStored = readStored("T_2024_06_GZ").find((record) => record.id === noAppealRecord.id);
assert(noAppealRun.ok === true && noAppealStored.aiAnalysis.decision === "NO_APPEAL", "不申诉结论被持久化");
assert((noAppealStored.evidence ?? []).length === noAppealBefore, "不申诉不新增病历文书");

const unableBefore = (unableRecord.evidence ?? []).length;
const unableRun = mock.mockApi.runSingleAiFill("T_2024_06_GZ", unableRecord.id);
const unableStored = readStored("T_2024_06_GZ").find((record) => record.id === unableRecord.id);
assert(unableRun.ok === true && unableStored.aiAnalysis.decision === "UNABLE", "无法判断结论被持久化");
assert((unableStored.evidence ?? []).length === unableBefore && !unableStored.data.APPEAL_ATTACHMENT, "无法判断不新增病历文书");

const errorRecord = fresh.find((record) => String(record.id).endsWith("_9"));
const errorRun = mock.mockApi.runSingleAiFill("T_2024_06_GZ", errorRecord.id);
const errorStored = readStored("T_2024_06_GZ").find((record) => record.id === errorRecord.id);
assert(errorRun.ok === true && errorStored.aiAnalysis.status === "error" && errorRun.draftApplied === false, "指定明细首次触发进入报错态");
assert(!errorStored.data.IS_APPEAL && (errorStored.evidence ?? []).length === 0, "报错态不改底稿也不挂载文书");
const recovered = mock.mockApi.runSingleAiFill("T_2024_06_GZ", errorRecord.id);
const recoveredStored = readStored("T_2024_06_GZ").find((record) => record.id === errorRecord.id);
assert(recovered.ok === true && recoveredStored.aiAnalysis.status === "success", "报错后再次触发恢复为正常结果");

if (failed > 0) {
  console.error(`未通过 ${failed} 项`);
  process.exit(1);
}
console.log("全部断言通过");
