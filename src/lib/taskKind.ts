export interface PublicityTaskRef {
  templateId?: string;
}

export interface PublicityTemplateRef {
  id: string;
  templateType?: string;
}

/** 医保明细下发（含院内扣减公示模板 TPL_DED）视为公示任务。 */
export function isPublicityTask(
  task: PublicityTaskRef | null | undefined,
  templates: PublicityTemplateRef[] = [],
): boolean {
  if (!task?.templateId) return false;
  if (task.templateId === "TPL_DED") return true;
  const template = templates.find((item) => item.id === task.templateId);
  return template?.templateType === "医保明细下发";
}
