export type RuleLifecycleStatus = "DRAFT" | "PUBLISHED" | "DISABLED";

export interface MedicalRuleCategory {
  id: string;
  code: string;
  name: string;
  definition: string;
  sharedAnalysisMethod: string;
  status: RuleLifecycleStatus;
  updatedAt: string;
  publishedAt?: string;
  disabledAt?: string;
  draftRevision?: {
    name: string;
    definition: string;
    sharedAnalysisMethod: string;
  };
}

export interface MedicalRule {
  id: string;
  code: string;
  name: string;
  categoryId: string;
  description: string;
  analysisMethod: string;
  version: string;
  status: RuleLifecycleStatus;
  updatedAt: string;
  publishedAt?: string;
  disabledAt?: string;
  draftRevision?: {
    name: string;
    categoryId: string;
    description: string;
    analysisMethod: string;
  };
}

export interface RuleLibraryStats {
  totalRules: number;
  totalCategories: number;
  publishedRules: number;
  draftRules: number;
}

export interface CategoryInput {
  name: string;
  definition: string;
  sharedAnalysisMethod: string;
}

export interface RuleInput {
  name: string;
  categoryId: string;
  description: string;
  analysisMethod: string;
}

export interface FieldErrors {
  name?: string;
  categoryId?: string;
  definition?: string;
  description?: string;
  sharedAnalysisMethod?: string;
  analysisMethod?: string;
  form?: string;
}

export type OpResult<T> =
  | { ok: true; data: T }
  | { ok: false; errors: FieldErrors; message: string };

export const RULE_NAME_MAX = 255;
export const RULE_DESCRIPTION_MAX = 500;
export const RULE_METHOD_MAX = 1000;
export const CATEGORY_NAME_MAX = 255;
export const CATEGORY_DEFINITION_MAX = 500;
export const CATEGORY_METHOD_MAX = 1000;
export const RULE_VERSION_MAX = 32;
export const INITIAL_RULE_VERSION = "V1.0";

export const RULE_STATUS_LABEL: Record<RuleLifecycleStatus, string> = {
  DRAFT: "草稿",
  PUBLISHED: "已发布",
  DISABLED: "已停用",
};

export const MEDICAL_RULES_STORAGE_KEY = "medical_rules_v1";
export const MEDICAL_RULE_CATEGORIES_STORAGE_KEY = "medical_rule_categories_v1";

export const SEED_MEDICAL_RULE_CATEGORIES: MedicalRuleCategory[] = [
  {
    id: "cat-c001",
    code: "C001",
    name: "重复收费",
    definition: "同一次就诊或结算中，对已包含在其他项目内涵里的费用再次单独收取。",
    sharedAnalysisMethod: "1. 核对被重复收取的项目是否已包含在其他收费项目内涵中。\n2. 比对同一次就诊的收费明细、数量和计价单位。\n3. 确认没有除外说明时，仍被单独计费。",
    status: "PUBLISHED",
    updatedAt: "2026-10-08T09:00:00",
    publishedAt: "2026-10-08T09:00:00",
  },
  {
    id: "cat-c002",
    code: "C002",
    name: "限定支付",
    definition: "药品或诊疗项目超出限定支付条件、除外内容后仍纳入医保支付。",
    sharedAnalysisMethod: "1. 对照限定支付条件、除外内容和项目内涵。\n2. 核对本次诊断、医嘱与收费明细是否匹配。\n3. 确认超出条件的部分是否仍被纳入支付。",
    status: "PUBLISHED",
    updatedAt: "2026-10-12T09:00:00",
    publishedAt: "2026-10-12T09:00:00",
  },
  {
    id: "cat-c003",
    code: "C003",
    name: "适应症用药",
    definition: "药品使用与诊断、适应症、剂量或疗程要求不一致。",
    sharedAnalysisMethod: "1. 核对药品适应症与本次诊断是否一致。\n2. 检查单次剂量、给药途径和疗程天数。\n3. 确认缺少依据时仍发生的药品收费。",
    status: "PUBLISHED",
    updatedAt: "2026-12-11T10:20:00",
    publishedAt: "2026-10-18T09:00:00",
    draftRevision: {
      name: "适应症与疗程用药",
      definition: "修订稿：药品使用与诊断、适应症、剂量或疗程不一致。此修订尚未发布。",
      sharedAnalysisMethod: "1. 核对适应症、剂量和疗程。\n2. 发布前不覆盖当前类型定义。\n3. 确认后再替换生效内容。",
    },
  },
  {
    id: "cat-c004",
    code: "C004",
    name: "分解住院",
    definition: "将可以一次连续完成的住院治疗拆成多次住院分别结算。本类型仍是草稿，发布前不能用于规则归类。拆分结算草案只供完善口径。",
    sharedAnalysisMethod: "1. 查看相邻住院的间隔天数和主要诊断。\n2. 判断是否为同一治疗目的的拆分结算。\n3. 完善口径并发布后，才能用于规则归类。",
    status: "DRAFT",
    updatedAt: "2026-12-01T09:00:00",
  },
  {
    id: "cat-c005",
    code: "C005",
    name: "耗材计费",
    definition: "一次性医用耗材的计价单位、使用数量或重复计费与收费规范不一致。该类型已停用，不能再分配给其他规则。",
    sharedAnalysisMethod: "1. 核对耗材计价单位与实际使用数量。\n2. 检查一次性耗材是否按次重复收取。\n3. 停用后仅保留已关联规则的原归类。",
    status: "DISABLED",
    updatedAt: "2026-11-20T10:00:00",
    publishedAt: "2026-09-01T09:00:00",
    disabledAt: "2026-11-20T10:00:00",
  },
  {
    id: "cat-c006",
    code: "C006",
    name: "诊疗项目内涵",
    definition: "收费超出项目规定内涵，或把应当一并计费的诊疗项目拆开收取。",
    sharedAnalysisMethod: "1. 对照项目内涵、除外内容和计价单位。\n2. 检查是否拆分收取应当合并计费的操作。\n3. 核对实际开展次数与收费次数。",
    status: "PUBLISHED",
    updatedAt: "2026-11-02T09:00:00",
    publishedAt: "2026-11-02T09:00:00",
  },
];

export const SEED_MEDICAL_RULES: MedicalRule[] = [
  {
    id: "rule-r001",
    code: "R001",
    name: "同次就诊重复收取采血相关费用",
    categoryId: "cat-c001",
    description: "同一次就诊中，采血操作费用已包含在检验项目内涵内，仍另行收取采血费。",
    analysisMethod: "1. 确认检验项目内涵是否已包含采血操作。\n2. 核对同一次就诊是否另收采血费。\n3. 没有除外说明时判定为重复收费。",
    version: "V1.1",
    status: "PUBLISHED",
    updatedAt: "2026-11-18T09:30:00",
    publishedAt: "2026-11-02T10:00:00",
  },
  {
    id: "rule-r002",
    code: "R002",
    name: "同一住院日重复收取床位费",
    categoryId: "cat-c001",
    description: "同一住院日同时收取普通床位费，以及已包含基础护理的护理费用。",
    analysisMethod: "1. 核对同一住院日的床位费与护理费。\n2. 确认护理内涵是否已包含基础护理。\n3. 当前生效版本保持不变，直到修订发布。",
    version: "V1.0",
    status: "PUBLISHED",
    updatedAt: "2026-12-14T15:20:00",
    publishedAt: "2026-10-21T11:00:00",
    draftRevision: {
      name: "同一住院日床位费与等级护理重复计费",
      categoryId: "cat-c001",
      description: "修订稿：同一住院日的床位费与已包含基础护理的等级护理费用重复收取，此内容尚未发布。",
      analysisMethod: "1. 核对床位费与等级护理是否在同一住院日同时收取。\n2. 确认等级护理内涵已包含基础护理。\n3. 发布前不影响当前生效版本。",
    },
  },
  {
    id: "rule-r003",
    code: "R003",
    name: "超出限定支付条件仍纳入报销",
    categoryId: "cat-c002",
    description: "项目不满足限定支付条件，或属于除外内容，仍被纳入医保支付。",
    analysisMethod: "1. 核对限定支付条件与除外内容。\n2. 对照收费日清单，确认越限部分是否纳入支付。\n3. 记录不满足条件的收费明细。",
    version: "V1.0",
    status: "PUBLISHED",
    updatedAt: "2026-11-08T09:10:00",
    publishedAt: "2026-11-08T09:10:00",
  },
  {
    id: "rule-r004",
    code: "R004",
    name: "药品与本次诊断适应症不符",
    categoryId: "cat-c003",
    description: "所用药品的适应症无法对应当次诊断，仍发生药品收费。",
    analysisMethod: "1. 核对药品适应症与本次诊断。\n2. 检查有无病程记录支持。\n3. 草稿未发布，不参与生效规则。",
    version: "",
    status: "DRAFT",
    updatedAt: "2026-12-12T08:40:00",
  },
  {
    id: "rule-r005",
    code: "R005",
    name: "出院带药天数超出疗程",
    categoryId: "cat-c003",
    description: "出院带药的天数明显超出该药品疗程或医嘱天数。",
    analysisMethod: "1. 核对医嘱疗程与带药天数。\n2. 检查是否超出常用疗程仍全额支付。\n3. 确认超量部分的收费记录。",
    version: "V1.0",
    status: "PUBLISHED",
    updatedAt: "2026-11-06T09:00:00",
    publishedAt: "2026-11-06T09:00:00",
  },
  {
    id: "rule-r006",
    code: "R006",
    name: "一次性耗材按使用次数重复计费",
    categoryId: "cat-c005",
    description: "一次性耗材已按计价单位收费后，又按使用次数重复收取。",
    analysisMethod: "1. 核对耗材计价单位。\n2. 检查同一耗材是否被按次加收。\n3. 该规则仍归属已停用类型，仅保留原归类。",
    version: "V1.0",
    status: "PUBLISHED",
    updatedAt: "2026-11-20T10:00:00",
    publishedAt: "2026-09-15T10:00:00",
  },
  {
    id: "rule-r007",
    code: "R007",
    name: "无对应医嘱的检查项目收费",
    categoryId: "cat-c002",
    description: "收费明细中的检查项目找不到对应医嘱或执行记录。",
    analysisMethod: "1. 按项目查找医嘱和执行记录。\n2. 缺少依据时先保存为草稿。\n3. 发布前不作为生效规则。",
    version: "",
    status: "DRAFT",
    updatedAt: "2026-12-10T11:12:00",
  },
  {
    id: "rule-r008",
    code: "R008",
    name: "检查项目拆分收取操作费",
    categoryId: "cat-c006",
    description: "检查项目内涵已包含的操作，被拆成另一条费用单独收取。",
    analysisMethod: "1. 对照项目内涵是否已包含该操作。\n2. 核对是否另立项目重复收取。\n3. 确认拆分收费没有除外依据。",
    version: "V1.1",
    status: "PUBLISHED",
    updatedAt: "2026-11-28T16:45:00",
    publishedAt: "2026-11-11T14:00:00",
  },
  {
    id: "rule-r009",
    code: "R009",
    name: "性别限定项目与登记信息不符",
    categoryId: "cat-c006",
    description: "收费项目仅适用于某一性别，但与本次登记信息不一致。",
    analysisMethod: "1. 核对项目的适用性别限制。\n2. 比对本次登记信息。\n3. 已停用，不再用于新的审核分析。",
    version: "V1.0",
    status: "DISABLED",
    updatedAt: "2026-11-30T09:00:00",
    publishedAt: "2026-08-19T09:00:00",
    disabledAt: "2026-11-30T09:00:00",
  },
  {
    id: "rule-r010",
    code: "R010",
    name: "住院天数与床位收费天数不一致",
    categoryId: "cat-c001",
    description: "床位费收取天数与实际住院天数不能对应。",
    analysisMethod: "1. 核对入院、出院日期和住院天数。\n2. 比对床位费的计费天数。\n3. 草稿阶段只保存，不生效。",
    version: "",
    status: "DRAFT",
    updatedAt: "2026-12-15T09:05:00",
  },
];

let idSerial = 0;

function nextId(prefix: string): string {
  idSerial += 1;
  return `${prefix}-${Date.now().toString(36)}-${idSerial.toString(36)}`;
}

function charLength(value: string): number {
  return Array.from(value).length;
}

function invalid<T>(errors: FieldErrors): OpResult<T> {
  const message = [
    errors.name,
    errors.categoryId,
    errors.definition,
    errors.description,
    errors.sharedAnalysisMethod,
    errors.analysisMethod,
    errors.form,
  ].find((item): item is string => Boolean(item)) ?? "请完善必填项";
  return { ok: false, errors, message };
}

function requiredText(value: string, emptyMessage: string, max: number, limitMessage: string): { ok: true; value: string } | { ok: false; message: string } {
  const trimmed = value.trim();
  if (!trimmed) return { ok: false, message: emptyMessage };
  if (charLength(trimmed) > max) return { ok: false, message: limitMessage };
  return { ok: true, value: trimmed };
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function nowIso(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function formatRuleDate(value?: string): string {
  if (!value) return "—";
  return value.slice(0, 10);
}

export function formatRuleDateTime(value?: string): string {
  if (!value) return "—";
  return value.slice(0, 16).replace("T", " ");
}

function nextSerialCode(codes: string[], prefix: "C" | "R"): string {
  const pattern = new RegExp(`^${prefix}(\\d+)$`);
  let max = 0;
  for (const code of codes) {
    const matched = pattern.exec(code.trim());
    if (!matched) continue;
    const value = Number(matched[1]);
    if (Number.isFinite(value) && value > max) max = value;
  }
  return `${prefix}${String(max + 1).padStart(3, "0")}`;
}

export function nextCategoryCode(categories: Array<Pick<MedicalRuleCategory, "code">>): string {
  return nextSerialCode(categories.map((item) => item.code), "C");
}

export function nextRuleCode(rules: Array<Pick<MedicalRule, "code">>): string {
  return nextSerialCode(rules.map((item) => item.code), "R");
}

function incrementDecimal(digits: string): string {
  const chars = digits.split("");
  let carry = 1;
  for (let index = chars.length - 1; index >= 0 && carry; index -= 1) {
    const sum = Number(chars[index]) + carry;
    chars[index] = String(sum % 10);
    carry = sum >= 10 ? 1 : 0;
  }
  if (carry) chars.unshift("1");
  return chars.join("");
}

export function incrementRuleVersion(current: string): OpResult<string> {
  const matched = /^V(\d+)\.(\d+)$/.exec(current.trim());
  if (!matched) return invalid({ form: "当前版本号无法递增" });
  const next = `V${matched[1]}.${incrementDecimal(matched[2])}`;
  if (charLength(next) > RULE_VERSION_MAX) return invalid({ form: "版本号不能超过 32 个字符" });
  return { ok: true, data: next };
}

export function categoryAssignmentError(
  categories: MedicalRuleCategory[],
  categoryId: string,
  savedCategoryId?: string,
): string | undefined {
  const trimmed = categoryId.trim();
  if (!trimmed) return "请选择所属规则类型";
  const category = categories.find((item) => item.id === trimmed);
  if (!category) return "请选择所属规则类型";
  if (category.status === "PUBLISHED") return undefined;
  if (category.status === "DISABLED" && savedCategoryId === category.id) return undefined;
  if (category.status === "DRAFT") return "草稿规则类型不可用于规则归类";
  return "已停用的规则类型不能用于新增或重新归类";
}

export function listAssignableCategories(categories: MedicalRuleCategory[], savedCategoryId?: string): MedicalRuleCategory[] {
  return categories
    .filter((category) => !categoryAssignmentError(categories, category.id, savedCategoryId))
    .slice()
    .sort((left, right) => left.code.localeCompare(right.code));
}

export function validateCategoryInput(input: CategoryInput): OpResult<CategoryInput> {
  const errors: FieldErrors = {};
  const name = requiredText(input.name, "请填写类型名称", CATEGORY_NAME_MAX, `类型名称不能超过 ${CATEGORY_NAME_MAX} 个字`);
  const definition = requiredText(input.definition, "请填写类型定义", CATEGORY_DEFINITION_MAX, `类型定义不能超过 ${CATEGORY_DEFINITION_MAX} 个字`);
  const method = requiredText(input.sharedAnalysisMethod, "请填写共用分析方法", CATEGORY_METHOD_MAX, `共用分析方法不能超过 ${CATEGORY_METHOD_MAX} 个字`);
  if (name.ok === false) errors.name = name.message;
  if (definition.ok === false) errors.definition = definition.message;
  if (method.ok === false) errors.sharedAnalysisMethod = method.message;
  if (name.ok === false || definition.ok === false || method.ok === false) return invalid(errors);
  return {
    ok: true,
    data: {
      name: name.value,
      definition: definition.value,
      sharedAnalysisMethod: method.value,
    },
  };
}

export function validateRuleInput(
  input: RuleInput,
  context: { categories: MedicalRuleCategory[]; savedCategoryId?: string },
): OpResult<RuleInput> {
  const errors: FieldErrors = {};
  const name = requiredText(input.name, "请填写规则名称", RULE_NAME_MAX, `规则名称不能超过 ${RULE_NAME_MAX} 个字`);
  const description = requiredText(input.description, "请填写规则描述", RULE_DESCRIPTION_MAX, `规则描述不能超过 ${RULE_DESCRIPTION_MAX} 个字`);
  const method = requiredText(input.analysisMethod, "请填写分析方法／主要核验点", RULE_METHOD_MAX, `分析方法／主要核验点不能超过 ${RULE_METHOD_MAX} 个字`);
  const categoryError = categoryAssignmentError(context.categories, input.categoryId ?? "", context.savedCategoryId);
  if (name.ok === false) errors.name = name.message;
  if (categoryError) errors.categoryId = categoryError;
  if (description.ok === false) errors.description = description.message;
  if (method.ok === false) errors.analysisMethod = method.message;
  if (name.ok === false || categoryError || description.ok === false || method.ok === false) return invalid(errors);
  return {
    ok: true,
    data: {
      name: name.value,
      categoryId: input.categoryId.trim(),
      description: description.value,
      analysisMethod: method.value,
    },
  };
}

export function getRuleLibraryStats(rules: MedicalRule[], categories: MedicalRuleCategory[]): RuleLibraryStats {
  return {
    totalRules: rules.length,
    totalCategories: categories.length,
    publishedRules: rules.filter((rule) => rule.status === "PUBLISHED").length,
    draftRules: rules.filter((rule) => rule.status === "DRAFT").length,
  };
}

export function normalizeSearchText(value: string): string {
  return value.trim().toLowerCase();
}

export function filterMedicalRules(
  rules: MedicalRule[],
  query: { keyword?: string; categoryId?: string; status?: RuleLifecycleStatus | "" },
): MedicalRule[] {
  const keyword = normalizeSearchText(query.keyword ?? "");
  return rules.filter((rule) => {
    if (query.categoryId && query.categoryId !== "ALL" && rule.categoryId !== query.categoryId) return false;
    if (query.status && rule.status !== query.status) return false;
    if (!keyword) return true;
    return [rule.code, rule.name, rule.description].some((field) => field.toLowerCase().includes(keyword));
  });
}

export function filterMedicalRuleCategories(
  categories: MedicalRuleCategory[],
  query: { keyword?: string; status?: RuleLifecycleStatus | "" },
): MedicalRuleCategory[] {
  const keyword = normalizeSearchText(query.keyword ?? "");
  return categories.filter((category) => {
    if (query.status && category.status !== query.status) return false;
    if (!keyword) return true;
    return category.code.toLowerCase().includes(keyword) || category.name.toLowerCase().includes(keyword);
  });
}

export function countRulesByCategory(rules: MedicalRule[], categoryId: string): number {
  return rules.filter((rule) => rule.categoryId === categoryId).length;
}

export function createCategoryDraft(categories: MedicalRuleCategory[], input: CategoryInput, now: string): OpResult<MedicalRuleCategory> {
  const validated = validateCategoryInput(input);
  if (validated.ok === false) return validated;
  return {
    ok: true,
    data: {
      id: nextId("cat"),
      code: nextCategoryCode(categories),
      name: validated.data.name,
      definition: validated.data.definition,
      sharedAnalysisMethod: validated.data.sharedAnalysisMethod,
      status: "DRAFT",
      updatedAt: now,
    },
  };
}

export function updateCategoryDraft(category: MedicalRuleCategory, input: CategoryInput, now: string): OpResult<MedicalRuleCategory> {
  if (category.status !== "DRAFT") return invalid({ form: "已发布或已停用的规则类型请使用修订、停用或启用" });
  const validated = validateCategoryInput(input);
  if (validated.ok === false) return validated;
  return {
    ok: true,
    data: {
      ...category,
      name: validated.data.name,
      definition: validated.data.definition,
      sharedAnalysisMethod: validated.data.sharedAnalysisMethod,
      updatedAt: now,
    },
  };
}

export function saveCategoryRevision(category: MedicalRuleCategory, input: CategoryInput, now: string): OpResult<MedicalRuleCategory> {
  if (category.status !== "PUBLISHED") return invalid({ form: "只有已发布的规则类型可以保存修订草稿" });
  const validated = validateCategoryInput(input);
  if (validated.ok === false) return validated;
  return {
    ok: true,
    data: {
      ...category,
      updatedAt: now,
      draftRevision: {
        name: validated.data.name,
        definition: validated.data.definition,
        sharedAnalysisMethod: validated.data.sharedAnalysisMethod,
      },
    },
  };
}

export function publishCategory(category: MedicalRuleCategory, input: CategoryInput | undefined, now: string): OpResult<MedicalRuleCategory> {
  if (category.status === "DISABLED") return invalid({ form: "已停用的规则类型请先启用后再发布" });
  let source: CategoryInput;
  if (input) {
    source = input;
  } else if (category.status === "PUBLISHED") {
    if (!category.draftRevision) return invalid({ form: "没有可发布的修订内容" });
    source = category.draftRevision;
  } else {
    source = {
      name: category.name,
      definition: category.definition,
      sharedAnalysisMethod: category.sharedAnalysisMethod,
    };
  }
  const validated = validateCategoryInput(source);
  if (validated.ok === false) return validated;
  return {
    ok: true,
    data: {
      ...category,
      name: validated.data.name,
      definition: validated.data.definition,
      sharedAnalysisMethod: validated.data.sharedAnalysisMethod,
      status: "PUBLISHED",
      updatedAt: now,
      publishedAt: now,
      disabledAt: undefined,
      draftRevision: undefined,
    },
  };
}

export function disableCategory(category: MedicalRuleCategory, now: string): OpResult<MedicalRuleCategory> {
  if (category.status !== "PUBLISHED") return invalid({ form: "只有已发布的规则类型可以停用" });
  return {
    ok: true,
    data: {
      ...category,
      status: "DISABLED",
      disabledAt: now,
      updatedAt: now,
    },
  };
}

export function enableCategory(category: MedicalRuleCategory, now: string): OpResult<MedicalRuleCategory> {
  if (category.status !== "DISABLED") return invalid({ form: "只有已停用的规则类型可以启用" });
  return {
    ok: true,
    data: {
      ...category,
      status: "PUBLISHED",
      disabledAt: undefined,
      updatedAt: now,
    },
  };
}

export function deleteCategory(categories: MedicalRuleCategory[], rules: MedicalRule[], id: string): OpResult<MedicalRuleCategory[]> {
  const category = categories.find((item) => item.id === id);
  if (!category) return invalid({ form: "规则类型不存在" });
  if (category.status === "PUBLISHED") return invalid({ form: "已发布的规则类型不能直接删除，请先停用" });
  const references = countRulesByCategory(rules, id);
  if (references > 0) {
    return invalid({ form: `该规则类型仍被 ${references} 条规则引用，无法删除。请先调整这些规则的所属类型。` });
  }
  return { ok: true, data: categories.filter((item) => item.id !== id) };
}

export function createRuleDraft(
  rules: MedicalRule[],
  categories: MedicalRuleCategory[],
  input: RuleInput,
  now: string,
): OpResult<MedicalRule> {
  const validated = validateRuleInput(input, { categories });
  if (validated.ok === false) return validated;
  return {
    ok: true,
    data: {
      id: nextId("rule"),
      code: nextRuleCode(rules),
      name: validated.data.name,
      categoryId: validated.data.categoryId,
      description: validated.data.description,
      analysisMethod: validated.data.analysisMethod,
      version: "",
      status: "DRAFT",
      updatedAt: now,
    },
  };
}

export function updateRuleDraft(
  rule: MedicalRule,
  categories: MedicalRuleCategory[],
  input: RuleInput,
  now: string,
): OpResult<MedicalRule> {
  if (rule.status !== "DRAFT") return invalid({ form: "已发布的规则请使用修订；已停用的规则不能直接编辑" });
  const validated = validateRuleInput(input, { categories, savedCategoryId: rule.categoryId });
  if (validated.ok === false) return validated;
  return {
    ok: true,
    data: {
      ...rule,
      name: validated.data.name,
      categoryId: validated.data.categoryId,
      description: validated.data.description,
      analysisMethod: validated.data.analysisMethod,
      updatedAt: now,
    },
  };
}

export function saveRuleRevision(
  rule: MedicalRule,
  categories: MedicalRuleCategory[],
  input: RuleInput,
  now: string,
): OpResult<MedicalRule> {
  if (rule.status !== "PUBLISHED") return invalid({ form: "只有已发布的规则可以保存修订草稿" });
  const validated = validateRuleInput(input, { categories, savedCategoryId: rule.categoryId });
  if (validated.ok === false) return validated;
  return {
    ok: true,
    data: {
      ...rule,
      updatedAt: now,
      draftRevision: {
        name: validated.data.name,
        categoryId: validated.data.categoryId,
        description: validated.data.description,
        analysisMethod: validated.data.analysisMethod,
      },
    },
  };
}

function ruleSource(rule: MedicalRule, input: RuleInput | undefined): RuleInput | undefined {
  if (input) return input;
  if (rule.status === "PUBLISHED") return rule.draftRevision;
  return {
    name: rule.name,
    categoryId: rule.categoryId,
    description: rule.description,
    analysisMethod: rule.analysisMethod,
  };
}

export function publishRule(
  rule: MedicalRule,
  categories: MedicalRuleCategory[],
  input: RuleInput | undefined,
  now: string,
): OpResult<MedicalRule> {
  if (rule.status === "DISABLED") return invalid({ form: "已停用的规则请先启用后再修订发布" });
  if (rule.status === "PUBLISHED" && !input && !rule.draftRevision) return invalid({ form: "没有可发布的修订内容" });
  const source = ruleSource(rule, input);
  if (!source) return invalid({ form: "没有可发布的内容" });
  const validated = validateRuleInput(source, { categories, savedCategoryId: rule.categoryId });
  if (validated.ok === false) return validated;
  let version = INITIAL_RULE_VERSION;
  if (rule.status === "PUBLISHED") {
    const bumped = incrementRuleVersion(rule.version);
    if (bumped.ok === false) return bumped;
    version = bumped.data;
  }
  return {
    ok: true,
    data: {
      ...rule,
      name: validated.data.name,
      categoryId: validated.data.categoryId,
      description: validated.data.description,
      analysisMethod: validated.data.analysisMethod,
      version,
      status: "PUBLISHED",
      updatedAt: now,
      publishedAt: now,
      disabledAt: undefined,
      draftRevision: undefined,
    },
  };
}

export function disableRule(rule: MedicalRule, now: string): OpResult<MedicalRule> {
  if (rule.status !== "PUBLISHED") return invalid({ form: "只有已发布的规则可以停用" });
  return {
    ok: true,
    data: {
      ...rule,
      status: "DISABLED",
      disabledAt: now,
      updatedAt: now,
    },
  };
}

export function enableRule(rule: MedicalRule, now: string): OpResult<MedicalRule> {
  if (rule.status !== "DISABLED") return invalid({ form: "只有已停用的规则可以启用" });
  return {
    ok: true,
    data: {
      ...rule,
      status: "PUBLISHED",
      disabledAt: undefined,
      updatedAt: now,
    },
  };
}

export function deleteRule(rules: MedicalRule[], id: string): OpResult<MedicalRule[]> {
  const rule = rules.find((item) => item.id === id);
  if (!rule) return invalid({ form: "规则不存在" });
  if (rule.status === "PUBLISHED") return invalid({ form: "已发布的规则不能直接删除，请先停用" });
  return { ok: true, data: rules.filter((item) => item.id !== id) };
}

function storageGet(key: string): string | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key: string, value: string): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(key, value);
  } catch {
    // 原型在无存储环境中仍可使用内存数据。
  }
}

function readStoredArray<T>(key: string, seed: T[]): T[] {
  const raw = storageGet(key);
  if (raw === null) {
    const initial = clone(seed);
    if (typeof localStorage !== "undefined") storageSet(key, JSON.stringify(initial));
    return initial;
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      const initial = clone(seed);
      storageSet(key, JSON.stringify(initial));
      return initial;
    }
    return parsed as T[];
  } catch {
    const initial = clone(seed);
    storageSet(key, JSON.stringify(initial));
    return initial;
  }
}

export function loadMedicalRuleLibrary(): { rules: MedicalRule[]; categories: MedicalRuleCategory[] } {
  return {
    categories: readStoredArray(MEDICAL_RULE_CATEGORIES_STORAGE_KEY, SEED_MEDICAL_RULE_CATEGORIES),
    rules: readStoredArray(MEDICAL_RULES_STORAGE_KEY, SEED_MEDICAL_RULES),
  };
}

export function saveMedicalRules(rules: MedicalRule[]): void {
  storageSet(MEDICAL_RULES_STORAGE_KEY, JSON.stringify(rules));
}

export function saveMedicalRuleCategories(categories: MedicalRuleCategory[]): void {
  storageSet(MEDICAL_RULE_CATEGORIES_STORAGE_KEY, JSON.stringify(categories));
}
