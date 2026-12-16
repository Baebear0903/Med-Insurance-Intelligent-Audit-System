/**
 * 智能体 V2.0 单条 AI 分析结果（纯函数与脱敏示例）。
 * 结构以 PROJECT-MAP.md 第 4.2 节为准。
 */
import { applyAiResult, type DetailLike } from "./auditStateMachine";

export type AiDecision = "APPEAL" | "NO_APPEAL" | "UNABLE";
export type AiAnalysisStatus = "idle" | "loading" | "success" | "error";
export type EvidenceView = "document" | "query";
export type ProjectIdentityTag = "原始下发项目" | "模型识别项目";
export type ReasoningStepStatus = "pass" | "fail" | "missing";

export interface PaymentRequirements {
  limitedPaymentCondition?: string;
  excludedContent?: string;
  itemConnotation?: string;
  itemDescription?: string;
  categoryNotes?: string;
}

export interface AiProjectCard {
  itemCode: string;
  itemName: string;
  identityTag: ProjectIdentityTag;
  hospitalItemName?: string;
  chargeTime?: string;
  executeTime?: string;
  quantity?: number | string;
  amount?: number | string;
  paymentRequirements?: PaymentRequirements;
}

export interface MedicalDocumentRef {
  fileName: string;
  docTitle: string;
  docContent: string;
}

export interface AiEvidencePoint {
  id: string;
  title: string;
  content: string;
  sourceName: string;
  queryResult: string;
  medicalDocument?: MedicalDocumentRef;
}

export interface AiReasoningStep {
  step: number;
  title: string;
  status: ReasoningStepStatus;
  detail: string;
}

export interface AiAnalysisResult {
  status: AiAnalysisStatus;
  errorMessage?: string;
  decision?: AiDecision;
  appealRemark?: string;
  violationAnalysis?: {
    canonicalRuleName: string;
    ruleDefinition: string;
    currentAuditIssue: string;
  };
  projects?: AiProjectCard[];
  evidencePoints?: AiEvidencePoint[];
  reasoningSteps?: AiReasoningStep[];
}

export interface AiRecordContext {
  patientName: string;
  visitDate: string;
  itemName: string;
  itemCode?: string;
  hospitalItemName?: string;
  chargeTime?: string;
  executeTime?: string;
  quantity?: number | string;
  amount?: number | string;
  violationDesc?: string;
}

export interface VisiblePaymentRequirement {
  key: keyof PaymentRequirements;
  label: string;
  value: string;
}

export type AiFillRecord = DetailLike & {
  evidence?: string[];
  aiAnalysis?: AiAnalysisResult;
  aiResult?: unknown;
};

const PAYMENT_FIELDS: Array<{ key: keyof PaymentRequirements; label: string }> = [
  { key: "limitedPaymentCondition", label: "限定支付条件" },
  { key: "excludedContent", label: "项目除外内容" },
  { key: "itemConnotation", label: "项目内涵" },
  { key: "itemDescription", label: "项目说明" },
  { key: "categoryNotes", label: "本类说明" },
];

const FILE_NAME_PATTERN = /^.+_\d{8}_.+\.[A-Za-z0-9]+$/;

export function medicalDocumentFileName(
  patientName: string,
  visitDate: string,
  sourceName: string,
  extension = "pdf",
): string {
  const name = patientName.replace(/_/g, "").trim() || "张某";
  const digits = visitDate.replace(/\D/g, "");
  const date = (digits + "00000000").slice(0, 8);
  const source = sourceName.replace(/_/g, "").trim() || "门诊病历";
  const ext = extension.replace(/^\./, "").trim() || "pdf";
  const fileName = `${name}_${date}_${source}.${ext}`;
  if (!FILE_NAME_PATTERN.test(fileName)) {
    return `张某_20261201_门诊病历.pdf`;
  }
  return fileName;
}

export function contextFromRecord(record: { data?: Record<string, unknown> } | Record<string, unknown> | null | undefined): AiRecordContext {
  const source = (record ?? {}) as { data?: Record<string, unknown> };
  const data = (source.data ?? (record as Record<string, unknown>) ?? {}) as Record<string, unknown>;
  const rawDate = String(data.ADMIT_DATE || data.DISCHARGE_DATE || data.FEE_DATE || "20240501");
  const digits = rawDate.replace(/\D/g, "");
  const visitDate = digits.length >= 8 ? digits.slice(0, 8) : "20240501";
  const itemName = String(data.HOSPITAL_ITEM_NAME || data.PROJECT_NAME || "静脉采血");
  return {
    patientName: String(data.PATIENT_NAME || "张某"),
    visitDate,
    itemName,
    itemCode: String(data.ITEM_CODE || data.PROJECT_CODE || "ZL0001"),
    hospitalItemName: itemName,
    chargeTime: String(data.FEE_DATE || data.ADMIT_DATE || ""),
    executeTime: String(data.EXECUTE_TIME || data.FEE_DATE || data.ADMIT_DATE || ""),
    quantity: (data.QUANTITY as number | string | undefined) ?? 1,
    amount: (data.VIOLATION_AMOUNT as number | string | undefined) ?? "",
    violationDesc: String(data.VIOLATION_DESC || "限定条件不符"),
  };
}

export function scenarioForRecord(recordId: string): AiDecision {
  let hash = 0;
  for (const char of recordId || "APPEAL") hash = (hash + char.charCodeAt(0)) % 997;
  const scenarios: AiDecision[] = ["APPEAL", "NO_APPEAL", "UNABLE"];
  return scenarios[hash % 3];
}

export function isInitialErrorDemo(recordId: string | undefined): boolean {
  return Boolean(recordId && /_9$/.test(recordId));
}

export function buildErrorAnalysis(): AiAnalysisResult {
  return {
    status: "error",
    errorMessage: "AI 分析暂时失败，未生成结果。请稍后再次点击「AI 填报」重试。",
  };
}

export function buildScenarioAnalysis(decision: AiDecision, context: AiRecordContext): AiAnalysisResult {
  const patient = context.patientName.replace(/_/g, "").trim() || "张某";
  const visitDate = context.visitDate;
  const visitText = visitDate.length === 8 ? `${visitDate.slice(0, 4)}-${visitDate.slice(4, 6)}-${visitDate.slice(6, 8)}` : visitDate;
  const itemName = context.itemName || "静脉采血";
  const chargeTime = context.chargeTime || visitText;
  const executeTime = context.executeTime || visitText;
  const quantity = context.quantity ?? 1;
  const amount = context.amount ?? "";

  if (decision === "APPEAL") {
    const outpatientFile = medicalDocumentFileName(patient, visitDate, "门诊病历", "pdf");
    return {
      status: "success",
      decision: "APPEAL",
      appealRemark: "病历记载与限定支付条件相符，建议发起申诉。",
      violationAnalysis: {
        canonicalRuleName: "限适应症支付",
        ruleDefinition: "该项目仅在病历记载明确适应症、医嘱执行记录与收费明细能够相互印证时纳入支付。",
        currentAuditIssue: `${patient}于${visitText}收费项目「${itemName}」被标记为${context.violationDesc || "限定条件不符"}，但门诊病历已记载相应适应症。`,
      },
      projects: [
        {
          itemCode: context.itemCode || "ZL0001",
          itemName,
          identityTag: "原始下发项目",
          hospitalItemName: context.hospitalItemName || itemName,
          chargeTime,
          executeTime,
          quantity,
          amount,
          paymentRequirements: {
            limitedPaymentCondition: "限有明确临床适应症并在病历中记载。",
            excludedContent: "单纯健康体检、无医嘱的重复检测不纳入支付。",
            itemConnotation: "含样本采集、检测与结果报告。",
            itemDescription: "按次计价，须与当次就诊医嘱对应。",
            categoryNotes: "本类说明：检验类项目需能回溯到当次就诊文书，不得跨就诊补记。",
          },
        },
        {
          itemCode: "JY250307001",
          itemName: "血清肌酐测定",
          identityTag: "模型识别项目",
          hospitalItemName: "肾功能组合-肌酐",
          chargeTime,
          executeTime,
          quantity: 1,
          amount: "28.00",
          paymentRequirements: {
            limitedPaymentCondition: "",
            excludedContent: " ",
            itemConnotation: "化学法或酶法测定血清肌酐。",
            itemDescription: "",
            categoryNotes: "本类说明：作为当次诊疗的辅助核验证据，不单独构成申诉理由。",
          },
        },
        {
          itemCode: "HC331500019",
          itemName: "一次性使用输液器",
          identityTag: "模型识别项目",
          hospitalItemName: "输液器",
          chargeTime,
          executeTime,
          quantity: 1,
          amount: "1.50",
          paymentRequirements: {
            limitedPaymentCondition: "",
            excludedContent: "",
            itemConnotation: "",
            itemDescription: "",
            categoryNotes: "",
          },
        },
      ],
      evidencePoints: [
        {
          id: "ep-outpatient-note",
          title: "当次门诊病历记载适应症",
          content: `${visitText} 门诊病历主诉与诊断支持「${itemName}」的使用指征。`,
          sourceName: "门诊病历",
          queryResult: `就诊时间 ${visitText}\n科室记录：主诉不适，医嘱开立「${itemName}」。\n结构化诊断：与收费项目对应。`,
          medicalDocument: {
            fileName: outpatientFile,
            docTitle: "门诊病历",
            docContent: [
              `姓名：${patient}`,
              `就诊时间：${visitText}`,
              "主诉：不适 2 日。",
              `现病史：接诊医师记载需要实施「${itemName}」，并说明临床指征。`,
              "诊断：演示用脱敏诊断。",
              "医嘱：按规范执行，收费与医嘱一致。",
              "（虚构演示文书，不含真实就诊信息）",
            ].join("\n"),
          },
        },
        {
          id: "ep-fee-query",
          title: "费用明细与医嘱时间对齐",
          content: "收费时间、执行时间与医嘱开立时间处于同一次就诊。",
          sourceName: "费用明细查询",
          queryResult: `项目：${itemName}\n收费时间：${chargeTime}\n执行时间：${executeTime}\n数量：${quantity}\n金额：${amount || "-"}\n查询结论：未发现跨就诊拆分计费。`,
        },
      ],
      reasoningSteps: [
        { step: 1, title: "核对下发项目与院内项目", status: "pass", detail: `原始下发项目「${itemName}」可对应到院内收费名称。` },
        { step: 2, title: "核对适应症文书", status: "pass", detail: "门诊病历记载了与收费项目一致的临床指征。" },
        { step: 3, title: "核对费用与执行时间", status: "pass", detail: "收费、执行与医嘱处于同一次就诊，未见拆分。" },
        { step: 4, title: "形成申诉建议", status: "pass", detail: "证据链完整，建议申诉，并挂载门诊病历作为佐证。" },
      ],
    };
  }

  if (decision === "NO_APPEAL") {
    return {
      status: "success",
      decision: "NO_APPEAL",
      appealRemark: "计费次数超出限定标准，且未见豁免记录，不建议申诉。",
      violationAnalysis: {
        canonicalRuleName: "单日计价频次限制",
        ruleDefinition: "同一自然日内该项目计价次数不得超过目录限定次数，抢救或特殊情形须有单独记录。",
        currentAuditIssue: `${patient}于${visitText}的「${itemName}」计价次数高于单日限定，病历中未见抢救或特殊情形说明。`,
      },
      projects: [
        {
          itemCode: context.itemCode || "ZL0002",
          itemName,
          identityTag: "原始下发项目",
          hospitalItemName: context.hospitalItemName || itemName,
          chargeTime,
          executeTime,
          quantity,
          amount,
          paymentRequirements: {
            limitedPaymentCondition: "同一自然日不超过目录限定次数。",
            excludedContent: "超出限定次数且无特殊情形记录的部分。",
            itemConnotation: "按次提供的诊疗或检验服务。",
            itemDescription: "超限部分不予支付。",
            categoryNotes: "本类说明：豁免须在病程或抢救记录中单独记载。",
          },
        },
      ],
      evidencePoints: [
        {
          id: "ep-frequency",
          title: "单日计价次数",
          content: "费用查询显示当日计价次数已超过限定。",
          sourceName: "费用明细查询",
          queryResult: `患者：${patient}\n就诊时间：${visitText}\n项目：${itemName}\n当日计价次数：超出限定\n特殊情形记录：未查见`,
        },
      ],
      reasoningSteps: [
        { step: 1, title: "提取计价次数", status: "pass", detail: "已定位到当次就诊的计价记录。" },
        { step: 2, title: "对照目录频次", status: "fail", detail: "当日次数高于限定标准。" },
        { step: 3, title: "查找豁免记录", status: "missing", detail: "未查见抢救或特殊情形说明。" },
        { step: 4, title: "形成建议", status: "fail", detail: "不建议申诉，且不挂载病历文书。" },
      ],
    };
  }

  return {
    status: "success",
    decision: "UNABLE",
    appealRemark: "AI未找到相关病历数据，无法判断",
    violationAnalysis: {
      canonicalRuleName: "限适应症支付",
      ruleDefinition: "缺少当次病历原文时，不能仅凭收费记录判断是否符合支付条件。",
      currentAuditIssue: `${patient}于${visitText}的「${itemName}」缺少可核验的病历数据，无法判断是否符合支付条件。`,
    },
    projects: [
      {
        itemCode: context.itemCode || "ZL0003",
        itemName,
        identityTag: "原始下发项目",
        hospitalItemName: context.hospitalItemName || itemName,
        chargeTime,
        executeTime,
        quantity,
        amount,
        paymentRequirements: {
          limitedPaymentCondition: "需有当次病历记载方可判断。",
          itemConnotation: "项目内涵依赖病历原文，本次未能提取。",
        },
      },
    ],
    evidencePoints: [
      {
        id: "ep-missing-note",
        title: "病历检索无结果",
        content: "按就诊时间与姓名检索，未返回可核验的病历数据。",
        sourceName: "病历索引查询",
        queryResult: `患者：${patient}\n就诊时间：${visitText}\n检索范围：门诊病历、病程记录\n返回：无匹配文书`,
      },
    ],
    reasoningSteps: [
      { step: 1, title: "检索就诊索引", status: "pass", detail: "收费记录可以定位到一次就诊。" },
      { step: 2, title: "调取病历数据", status: "missing", detail: "未找到相关病历数据。" },
      { step: 3, title: "停止判断", status: "missing", detail: "缺少文书，不能给出申诉或不申诉结论。" },
    ],
  };
}

export function resolveTriggeredAnalysis(record: AiFillRecord): AiAnalysisResult {
  const context = contextFromRecord(record);
  if (record.aiAnalysis?.status === "error") {
    return buildScenarioAnalysis(scenarioForRecord(String(record.id || "")), context);
  }
  if (!record.aiAnalysis && isInitialErrorDemo(record.id)) {
    return buildErrorAnalysis();
  }
  const decision = record.aiAnalysis?.status === "success" && record.aiAnalysis.decision
    ? record.aiAnalysis.decision
    : scenarioForRecord(String(record.id || ""));
  return buildScenarioAnalysis(decision, context);
}

export function collectAppealAttachments(
  aiAnalysis: AiAnalysisResult | null | undefined,
  existingEvidence: string[] = [],
): string[] {
  const merged = existingEvidence.filter((name) => typeof name === "string" && name.trim().length > 0);
  if (!aiAnalysis || aiAnalysis.status !== "success" || aiAnalysis.decision !== "APPEAL") {
    return merged;
  }
  for (const point of aiAnalysis.evidencePoints ?? []) {
    const fileName = point.medicalDocument?.fileName?.trim();
    if (fileName && !merged.includes(fileName)) merged.push(fileName);
  }
  return merged;
}

export function getDefaultEvidenceView(evidencePoint: { medicalDocument?: MedicalDocumentRef | null }): EvidenceView {
  return evidencePoint.medicalDocument ? "document" : "query";
}

export function getVisiblePaymentRequirements(req?: PaymentRequirements | null): VisiblePaymentRequirement[] {
  if (!req) return [];
  return PAYMENT_FIELDS.flatMap((field) => {
    const value = String(req[field.key] ?? "").trim();
    return value ? [{ key: field.key, label: field.label, value }] : [];
  });
}

export function canTriggerSingleAiFill(role: string, taskStatus: string): boolean {
  const management = role === "SYSTEM_ADMIN" || role === "INSURANCE_ADMIN";
  return management && taskStatus !== "END";
}

export function listRecordEvidence(record: { data?: { APPEAL_ATTACHMENT?: unknown }; evidence?: unknown } | null | undefined): string[] {
  const raw = record?.data?.APPEAL_ATTACHMENT;
  const fromField = typeof raw === "string"
    ? raw.split(/,\s*/).map((item) => item.trim()).filter(Boolean)
    : [];
  const fromList = Array.isArray(record?.evidence)
    ? record.evidence.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
  const merged: string[] = [];
  for (const name of [...fromField, ...fromList]) {
    if (!merged.includes(name)) merged.push(name);
  }
  return merged;
}

export function findMedicalDocument(analysis: AiAnalysisResult | null | undefined, fileName: string): MedicalDocumentRef | undefined {
  return analysis?.evidencePoints?.find((point) => point.medicalDocument?.fileName === fileName)?.medicalDocument;
}

function legacyFieldsFromAnalysis(analysis: AiAnalysisResult, evidence: string[]): DetailLike["data"] {
  if (analysis.decision === "APPEAL") {
    return {
      IS_APPEAL: "申诉",
      APPEAL_REASON: analysis.violationAnalysis?.currentAuditIssue || "建议申诉",
      APPEAL_REMARK: analysis.appealRemark || "",
      APPEAL_ATTACHMENT: evidence.join(", "),
    };
  }
  if (analysis.decision === "NO_APPEAL") {
    return {
      IS_APPEAL: "不申诉",
      APPEAL_REASON: "",
      APPEAL_REMARK: analysis.appealRemark || "",
    };
  }
  return {
    IS_APPEAL: "",
    APPEAL_REASON: "",
    APPEAL_REMARK: analysis.appealRemark || "AI未找到相关病历数据，无法判断",
  };
}

export function mergeAiFillRecord<T extends AiFillRecord>(
  record: T,
  analysis: AiAnalysisResult,
  parentEnded: boolean,
): { record: T; draftApplied: boolean } {
  const existing = Array.isArray(record.evidence) ? [...record.evidence] : [];
  if (analysis.status !== "success") {
    return {
      draftApplied: false,
      record: { ...record, aiAnalysis: analysis, evidence: existing },
    };
  }
  const evidence = collectAppealAttachments(analysis, existing);
  const aiData = legacyFieldsFromAnalysis(analysis, evidence);
  const applied = applyAiResult(record, aiData, parentEnded);
  return {
    draftApplied: applied !== record,
    record: {
      ...applied,
      aiAnalysis: analysis,
      aiResult: aiData,
      evidence,
    },
  };
}
