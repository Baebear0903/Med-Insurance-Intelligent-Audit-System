import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Bot,
  Check,
  FileText,
  ListTree,
  Loader2,
  PanelRightClose,
  PanelRightOpen,
  ScrollText,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/src/components/ui/Button";
import { cn } from "@/src/lib/utils";
import {
  getDefaultEvidenceView,
  getVisiblePaymentRequirements,
  type AiAnalysisResult,
  type AiEvidencePoint,
  type EvidenceView,
} from "@/src/lib/aiAnalysisMock";

export function hasAiPanelContent(analysis?: { status?: string } | null): boolean {
  return analysis?.status === "success" || analysis?.status === "error" || analysis?.status === "loading";
}

function openLocalPreview(fileName: string, content: string) {
  const blob = new Blob([`${fileName}\n\n${content}`], { type: "text/plain;charset=utf-8" });
  window.open(URL.createObjectURL(blob), "_blank");
}

function decisionBadge(decision: AiAnalysisResult["decision"]) {
  if (decision === "APPEAL") {
    return { label: "AI建议申诉", className: "bg-emerald-600", icon: <Check className="w-3.5 h-3.5" /> };
  }
  if (decision === "NO_APPEAL") {
    return { label: "AI建议不申诉", className: "bg-slate-600", icon: <X className="w-3.5 h-3.5" /> };
  }
  if (decision === "UNABLE") {
    return {
      label: "AI未找到相关病历数据，无法判断",
      className: "bg-[#f97316]",
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    };
  }
  return null;
}

const STEP_TONE: Record<string, string> = {
  pass: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  fail: "bg-rose-50 text-rose-700 border border-rose-200",
  missing: "bg-amber-50 text-amber-700 border border-amber-200",
};

const STEP_LABEL: Record<string, string> = {
  pass: "通过",
  fail: "不符",
  missing: "缺失",
};

function SectionTitle({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-2">
      <span className="text-slate-500">{icon}</span>
      <h4 className="m-0 text-sm font-bold text-slate-800">{children}</h4>
    </div>
  );
}

function EvidencePointCard({
  point,
  onPreviewFile,
}: {
  point: AiEvidencePoint;
  onPreviewFile?: (fileName: string, content: string) => void;
}) {
  const [view, setView] = useState<EvidenceView>(getDefaultEvidenceView(point));
  useEffect(() => {
    setView(getDefaultEvidenceView(point));
  }, [point]);

  const hasDocument = Boolean(point.medicalDocument);
  const showDocument = hasDocument && view === "document";

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="m-0 text-sm font-semibold text-slate-800">{point.title}</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">{point.content}</p>
          <p className="mt-2 text-[11px] text-slate-400">数据来源：{point.sourceName}</p>
        </div>
        {hasDocument && (
          <div className="inline-flex shrink-0 rounded-lg border border-slate-200 p-0.5">
            <button
              type="button"
              className={cn(
                "rounded-md px-2 py-1 text-[11px] font-medium",
                view === "document" ? "bg-slate-800 text-white" : "text-slate-600 hover:bg-slate-50",
              )}
              onClick={() => setView("document")}
            >
              病历文书
            </button>
            <button
              type="button"
              className={cn(
                "rounded-md px-2 py-1 text-[11px] font-medium",
                view === "query" ? "bg-slate-800 text-white" : "text-slate-600 hover:bg-slate-50",
              )}
              onClick={() => setView("query")}
            >
              查询结果
            </button>
          </div>
        )}
      </div>
      {showDocument && point.medicalDocument ? (
        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <FileText className="h-4 w-4 shrink-0 text-slate-500" />
              <span className="truncate text-xs font-semibold text-slate-800">{point.medicalDocument.docTitle}</span>
            </div>
            <button
              type="button"
              className="shrink-0 text-xs font-medium text-blue-600 hover:underline"
              onClick={() => {
                const fileName = point.medicalDocument?.fileName || "病历文书.txt";
                const content = point.medicalDocument?.docContent || "";
                if (onPreviewFile) onPreviewFile(fileName, content);
                else openLocalPreview(fileName, content);
              }}
            >
              预览
            </button>
          </div>
          <p className="mt-1 truncate text-[11px] text-slate-400">{point.medicalDocument.fileName}</p>
          <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700">{point.medicalDocument.docContent}</pre>
        </div>
      ) : (
        <pre className="mt-3 whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 font-sans text-xs leading-relaxed text-slate-700">{point.queryResult}</pre>
      )}
    </article>
  );
}

export function AiAnalysisPanel({
  analysis,
  idleHint = "暂无 AI 分析结果。",
  onPreviewFile,
  className,
}: {
  analysis?: AiAnalysisResult | null;
  idleHint?: string;
  onPreviewFile?: (fileName: string, content: string) => void;
  className?: string;
}) {
  const status = analysis?.status ?? "idle";

  if (status === "loading") {
    return (
      <div className={cn("flex h-full min-h-[240px] flex-col items-center justify-center gap-3 bg-white p-8 text-sm text-slate-500", className)}>
        <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
        <p className="m-0">分析中...</p>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className={cn("bg-white p-5", className)}>
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm leading-relaxed text-rose-700">
          {analysis?.errorMessage || "AI 分析失败，请稍后重试。"}
        </div>
      </div>
    );
  }

  if (status !== "success" || !analysis) {
    return (
      <div className={cn("flex h-full min-h-[240px] items-center justify-center bg-white p-8 text-center text-sm leading-relaxed text-slate-500", className)}>
        {idleHint}
      </div>
    );
  }

  const badge = decisionBadge(analysis.decision);

  return (
    <div className={cn("bg-white", className)}>
      <section className="border-b border-slate-200 px-5 py-4">
        <SectionTitle icon={<Bot className="h-4 w-4" />}>AI 结果展示</SectionTitle>
        {badge && (
          <span className={cn("inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium text-white", badge.className)}>
            {badge.icon}
            <span>{badge.label}</span>
          </span>
        )}
        <div className="mt-3">
          <p className="m-0 text-xs font-medium text-slate-500">申诉意见/备注</p>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{analysis.appealRemark || "-"}</p>
        </div>
      </section>

      <section className="border-b border-slate-200 px-5 py-4">
        <SectionTitle icon={<ScrollText className="h-4 w-4" />}>违规分析</SectionTitle>
        <dl className="space-y-3 text-sm">
          <div>
            <dt className="text-xs font-medium text-slate-500">标准规则名称</dt>
            <dd className="mt-1 text-slate-800">{analysis.violationAnalysis?.canonicalRuleName || "-"}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">规则解释</dt>
            <dd className="mt-1 leading-relaxed text-slate-700">{analysis.violationAnalysis?.ruleDefinition || "-"}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">本次审核问题</dt>
            <dd className="mt-1 leading-relaxed text-slate-700">{analysis.violationAnalysis?.currentAuditIssue || "-"}</dd>
          </div>
        </dl>
      </section>

      <section className="border-b border-slate-200 px-5 py-4">
        <SectionTitle icon={<ListTree className="h-4 w-4" />}>项目分析</SectionTitle>
        <div className="space-y-3">
          {(analysis.projects ?? []).map((project, index) => {
            const requirements = getVisiblePaymentRequirements(project.paymentRequirements);
            return (
              <article key={`${project.itemCode}-${index}`} className="rounded-xl border border-slate-200 p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-slate-500">{project.itemCode}</span>
                  <span className="text-sm font-semibold text-slate-800">{project.itemName}</span>
                  <span className="inline-flex items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                    {project.identityTag}
                  </span>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                  <div>
                    <dt className="text-slate-400">医院项目名称</dt>
                    <dd className="mt-0.5 text-slate-700">{project.hospitalItemName || "-"}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">收费时间</dt>
                    <dd className="mt-0.5 text-slate-700">{project.chargeTime || "-"}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">执行时间</dt>
                    <dd className="mt-0.5 text-slate-700">{project.executeTime || "-"}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">数量 / 金额</dt>
                    <dd className="mt-0.5 text-slate-700">{project.quantity ?? "-"} / {project.amount || "-"}</dd>
                  </div>
                </dl>
                {requirements.length > 0 && (
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    <p className="m-0 text-xs font-medium text-slate-500">项目支付要求</p>
                    <dl className="mt-2 space-y-2">
                      {requirements.map((item) => (
                        <div key={item.key}>
                          <dt className="text-[11px] text-slate-400">{item.label}</dt>
                          <dd className="mt-0.5 text-xs leading-relaxed text-slate-700">{item.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              </article>
            );
          })}
          {(analysis.projects ?? []).length === 0 && <p className="m-0 text-sm text-slate-400">暂无项目卡片</p>}
        </div>
      </section>

      <section className="border-b border-slate-200 px-5 py-4">
        <SectionTitle icon={<Search className="h-4 w-4" />}>证据点分析</SectionTitle>
        <div className="space-y-3">
          {(analysis.evidencePoints ?? []).map((point) => (
            <div key={point.id}>
              <EvidencePointCard point={point} onPreviewFile={onPreviewFile} />
            </div>
          ))}
          {(analysis.evidencePoints ?? []).length === 0 && <p className="m-0 text-sm text-slate-400">暂无证据点</p>}
        </div>
      </section>

      <section className="px-5 py-4">
        <SectionTitle icon={<ListTree className="h-4 w-4" />}>分析过程</SectionTitle>
        <ol className="space-y-3">
          {(analysis.reasoningSteps ?? []).map((step) => (
            <li key={step.step} className="flex gap-3">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600">{step.step}</span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-slate-800">{step.title}</span>
                  <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-medium", STEP_TONE[step.status] || STEP_TONE.missing)}>
                    {STEP_LABEL[step.status] || step.status}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

export function AiDrawerActions({
  showFill,
  fillDisabled,
  filling,
  expanded,
  onFill,
  onToggle,
  toggleNoun,
  fillDisabledReason,
}: {
  showFill: boolean;
  fillDisabled: boolean;
  filling: boolean;
  expanded: boolean;
  onFill?: () => void;
  onToggle: () => void;
  toggleNoun: "分析" | "结果";
  fillDisabledReason?: string;
}) {
  const toggleTitle = expanded ? `收起 AI ${toggleNoun}` : `展开 AI ${toggleNoun}`;
  return (
    <>
      {showFill && (
        <span title={fillDisabled ? (fillDisabledReason || "当前不能 AI 填报") : "AI 填报"} className="mr-1 inline-flex">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={fillDisabled || filling}
            onClick={onFill}
          >
            AI 填报
          </Button>
        </span>
      )}
      <button
        type="button"
        title={toggleTitle}
        aria-label={toggleTitle}
        onClick={onToggle}
        className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
      >
        {expanded ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
      </button>
    </>
  );
}

export function AiSplitBody({
  expanded,
  left,
  footer,
  analysis,
  loading,
  idleHint,
  onPreviewFile,
}: {
  expanded: boolean;
  left: React.ReactNode;
  footer?: React.ReactNode;
  analysis?: AiAnalysisResult | null;
  loading?: boolean;
  idleHint?: string;
  onPreviewFile?: (fileName: string, content: string) => void;
}) {
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-white">
      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 overflow-y-auto">{left}</div>
        {expanded && (
          <div className="w-[440px] max-w-[48%] shrink-0 overflow-y-auto border-l border-slate-200 bg-white">
            <AiAnalysisPanel
              analysis={loading ? { status: "loading" } : analysis}
              idleHint={idleHint}
              onPreviewFile={onPreviewFile}
            />
          </div>
        )}
      </div>
      {footer}
    </div>
  );
}
