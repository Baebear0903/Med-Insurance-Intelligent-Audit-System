import React from "react";
import { AiAnalysisPanel } from "@/src/components/AiAnalysisPanel";
import type { AiAnalysisResult } from "@/src/lib/aiAnalysisMock";

interface AiReasoningCardProps {
  record: { aiAnalysis?: AiAnalysisResult | null } | null;
  defaultExpanded?: boolean;
  onPreviewFile?: (fileName: string) => void;
  className?: string;
}

/** 兼容旧引用，展示已迁移到右侧 AiAnalysisPanel。 */
export const AiReasoningCard: React.FC<AiReasoningCardProps> = ({
  record,
  onPreviewFile,
  className,
}) => {
  if (!record) return null;
  return (
    <AiAnalysisPanel
      analysis={record.aiAnalysis}
      className={className}
      onPreviewFile={onPreviewFile ? (fileName) => onPreviewFile(fileName) : undefined}
    />
  );
};
