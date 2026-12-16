import {
  CATEGORY_DEFINITION_MAX,
  CATEGORY_METHOD_MAX,
  CATEGORY_NAME_MAX,
  INITIAL_RULE_VERSION,
  MEDICAL_RULE_CATEGORIES_STORAGE_KEY,
  MEDICAL_RULES_STORAGE_KEY,
  RULE_DESCRIPTION_MAX,
  RULE_METHOD_MAX,
  RULE_NAME_MAX,
  RULE_VERSION_MAX,
  SEED_MEDICAL_RULE_CATEGORIES,
  SEED_MEDICAL_RULES,
  categoryAssignmentError,
  countRulesByCategory,
  createCategoryDraft,
  createRuleDraft,
  deleteCategory,
  deleteRule,
  disableCategory,
  enableRule,
  filterMedicalRuleCategories,
  filterMedicalRules,
  getRuleLibraryStats,
  incrementRuleVersion,
  listAssignableCategories,
  loadMedicalRuleLibrary,
  nextCategoryCode,
  nextRuleCode,
  publishCategory,
  publishRule,
  saveCategoryRevision,
  saveMedicalRuleCategories,
  saveMedicalRules,
  saveRuleRevision,
  updateRuleDraft,
  validateCategoryInput,
  validateRuleInput,
  type CategoryInput,
  type OpResult,
  type MedicalRule,
  type MedicalRuleCategory,
  type RuleInput,
} from "../src/lib/medicalRuleStore.ts";

let failed = 0;

function assert(condition: boolean, message: string) {
  if (!condition) {
    failed += 1;
    console.error(`FAIL ${message}`);
    return;
  }
  console.log(`PASS ${message}`);
}

function failureMessage<T>(result: OpResult<T>): string {
  return result.ok === false ? result.message : "";
}

function categoryFixture(partial: Partial<MedicalRuleCategory> & Pick<MedicalRuleCategory, "id" | "status">): MedicalRuleCategory {
  return {
    code: "C001",
    name: "重复收费",
    definition: "同一次就诊中已包含的费用又被单独收取。",
    sharedAnalysisMethod: "核对项目内涵与收费明细。",
    updatedAt: "2026-12-16T10:00:00",
    ...partial,
  };
}

function ruleInput(partial: Partial<RuleInput> = {}): RuleInput {
  return {
    name: "同次就诊重复收取采血费",
    categoryId: "cat-published",
    description: "采血费用已包含在检验项目中，仍另行收取。",
    analysisMethod: "核对检验内涵和同次收费明细。",
    ...partial,
  };
}

const publishedCategory = categoryFixture({ id: "cat-published", code: "C001", status: "PUBLISHED" });
const draftCategory = categoryFixture({ id: "cat-draft", code: "C004", name: "分解住院", status: "DRAFT" });
const disabledCategory = categoryFixture({ id: "cat-disabled", code: "C005", name: "耗材计费", status: "DISABLED" });
const otherDisabledCategory = categoryFixture({ id: "cat-disabled-2", code: "C008", name: "另一停用类型", status: "DISABLED" });
const fixtureCategories = [publishedCategory, draftCategory, disabledCategory, otherDisabledCategory];

const seedSnapshot = JSON.stringify({
  rules: SEED_MEDICAL_RULES,
  categories: SEED_MEDICAL_RULE_CATEGORIES,
});

console.log("1. 四项统计只按未删除列表计数，已发布和草稿不混入规则类型");
const stats = getRuleLibraryStats(SEED_MEDICAL_RULES, SEED_MEDICAL_RULE_CATEGORIES);
const publishedRuleCount = SEED_MEDICAL_RULES.filter((rule) => rule.status === "PUBLISHED").length;
const draftRuleCount = SEED_MEDICAL_RULES.filter((rule) => rule.status === "DRAFT").length;
const publishedCategoryCount = SEED_MEDICAL_RULE_CATEGORIES.filter((category) => category.status === "PUBLISHED").length;
const draftCategoryCount = SEED_MEDICAL_RULE_CATEGORIES.filter((category) => category.status === "DRAFT").length;
assert(stats.totalRules === SEED_MEDICAL_RULES.length, "规则总数等于未删除规则数");
assert(stats.totalCategories === SEED_MEDICAL_RULE_CATEGORIES.length, "规则类型数等于未删除类型数");
assert(stats.publishedRules === publishedRuleCount, "已发布只统计规则");
assert(stats.draftRules === draftRuleCount, "草稿只统计规则");
assert(publishedCategoryCount > 0 && draftCategoryCount > 0, "种子同时包含已发布和草稿规则类型");
assert(stats.publishedRules !== publishedRuleCount + publishedCategoryCount, "已发布规则数不把规则类型算进去");
assert(stats.draftRules !== draftRuleCount + draftCategoryCount, "草稿规则数不把规则类型算进去");
const statsWithExtraCategory = getRuleLibraryStats(SEED_MEDICAL_RULES, [
  ...SEED_MEDICAL_RULE_CATEGORIES,
  categoryFixture({ id: "cat-extra", code: "C099", status: "PUBLISHED" }),
]);
assert(statsWithExtraCategory.publishedRules === publishedRuleCount && statsWithExtraCategory.totalCategories === SEED_MEDICAL_RULE_CATEGORIES.length + 1, "额外的已发布类型只增加类型总数");
const draftRule = SEED_MEDICAL_RULES.find((rule) => rule.status === "DRAFT");
assert(Boolean(draftRule), "种子含草稿规则");
if (draftRule) {
  const removed = deleteRule(SEED_MEDICAL_RULES, draftRule.id);
  assert(removed.ok, "草稿规则可以删除");
  if (removed.ok) {
    const afterDelete = getRuleLibraryStats(removed.data, SEED_MEDICAL_RULE_CATEGORIES);
    assert(afterDelete.totalRules === stats.totalRules - 1 && afterDelete.draftRules === stats.draftRules - 1, "删除草稿后总数和草稿数减少");
    assert(afterDelete.publishedRules === stats.publishedRules && afterDelete.totalCategories === stats.totalCategories, "删除规则不影响已发布规则数和类型数");
  }
}
assert(SEED_MEDICAL_RULES.some((rule) => rule.status === "PUBLISHED" && rule.draftRevision), "种子含带独立修订草稿的已发布规则");
assert(SEED_MEDICAL_RULES.some((rule) => rule.version === "V1.0") && SEED_MEDICAL_RULES.some((rule) => rule.version === "V1.1"), "种子版本同时覆盖 V1.0 与 V1.1");
for (const status of ["DRAFT", "PUBLISHED", "DISABLED"] as const) {
  assert(SEED_MEDICAL_RULES.some((rule) => rule.status === status), `种子规则包含 ${status}`);
  assert(SEED_MEDICAL_RULE_CATEGORIES.some((category) => category.status === status), `种子规则类型包含 ${status}`);
}

console.log("2. 类型编号自动递增，字段去空格与长度校验");
assert(nextCategoryCode([]) === "C001", "没有类型时从 C001 开始");
assert(nextCategoryCode([{ code: "C002" }, { code: "C010" }]) === "C011", "类型编号按现有最大号递增");
assert(nextRuleCode([{ code: "R001" }]) === "R002", "规则编号按 R+序号递增");
assert(nextCategoryCode(SEED_MEDICAL_RULE_CATEGORIES) === "C007", "种子之后的类型编号为 C007");
assert(nextRuleCode(SEED_MEDICAL_RULES) === "R011", "种子之后的规则编号为 R011");
const spacedCategory: CategoryInput = {
  name: "  采血重复收费  ",
  definition: "  定义内容  ",
  sharedAnalysisMethod: "  共用方法  ",
};
const spacedSnapshot = spacedCategory.name;
const trimmedCategory = validateCategoryInput(spacedCategory);
assert(trimmedCategory.ok && trimmedCategory.data.name === "采血重复收费", "类型名称会去掉首尾空格后保存");
assert(spacedCategory.name === spacedSnapshot, "校验失败或成功都不改写调用方原始输入");
assert(!validateCategoryInput({ ...spacedCategory, name: "   " }).ok, "只含空格的类型名称视为未填");
assert(!validateCategoryInput({ ...spacedCategory, definition: " " }).ok, "类型定义为必填");
assert(!validateCategoryInput({ ...spacedCategory, sharedAnalysisMethod: "" }).ok, "共用分析方法为必填");
assert(validateCategoryInput({ ...spacedCategory, name: "类".repeat(CATEGORY_NAME_MAX) }).ok, "类型名称 255 字可以通过");
assert(!validateCategoryInput({ ...spacedCategory, name: "类".repeat(CATEGORY_NAME_MAX + 1) }).ok, "类型名称 256 字被拒绝");
assert(validateCategoryInput({ ...spacedCategory, definition: "定".repeat(CATEGORY_DEFINITION_MAX) }).ok, "类型定义 500 字可以通过");
assert(!validateCategoryInput({ ...spacedCategory, definition: "定".repeat(CATEGORY_DEFINITION_MAX + 1) }).ok, "类型定义 501 字被拒绝");
assert(validateCategoryInput({ ...spacedCategory, sharedAnalysisMethod: "法".repeat(CATEGORY_METHOD_MAX) }).ok, "共用分析方法 1000 字可以通过");
const tooLongMethod = validateCategoryInput({ ...spacedCategory, sharedAnalysisMethod: "法".repeat(CATEGORY_METHOD_MAX + 1) });
assert(failureMessage(tooLongMethod).includes("1000"), "共用分析方法 1001 字被拒绝并提示上限");
const ruleContext = { categories: fixtureCategories };
const validRule = validateRuleInput(ruleInput({ name: `  ${"规".repeat(RULE_NAME_MAX)}  ` }), ruleContext);
assert(validRule.ok && validRule.data.name.length === RULE_NAME_MAX, "规则名称去掉空格后 255 字可以通过");
assert(!validateRuleInput(ruleInput({ name: "规".repeat(RULE_NAME_MAX + 1) }), ruleContext).ok, "规则名称 256 字被拒绝");
assert(!validateRuleInput(ruleInput({ name: "  " }), ruleContext).ok, "空白规则名称被拒绝");
assert(validateRuleInput(ruleInput({ description: "述".repeat(RULE_DESCRIPTION_MAX) }), ruleContext).ok, "规则描述 500 字可以通过");
assert(!validateRuleInput(ruleInput({ description: "述".repeat(RULE_DESCRIPTION_MAX + 1) }), ruleContext).ok, "规则描述 501 字被拒绝");
assert(validateRuleInput(ruleInput({ analysisMethod: "点".repeat(RULE_METHOD_MAX) }), ruleContext).ok, "主要核验点 1000 字可以通过");
assert(!validateRuleInput(ruleInput({ analysisMethod: "点".repeat(RULE_METHOD_MAX + 1) }), ruleContext).ok, "主要核验点 1001 字被拒绝");
const createdCategory = createCategoryDraft(SEED_MEDICAL_RULE_CATEGORIES, spacedCategory, "2026-12-16T10:00:00");
assert(createdCategory.ok && createdCategory.data.code === "C007" && createdCategory.data.status === "DRAFT", "新建类型草稿使用自动编号且不可由调用方指定");
assert(createdCategory.ok && !("version" in createdCategory.data), "规则类型没有版本号字段");

console.log("3. 草稿和停用类型不能新分配，存量停用归类可以保留");
const draftAssign = createRuleDraft([], fixtureCategories, ruleInput({ categoryId: draftCategory.id }), "2026-12-16T10:00:00");
assert(failureMessage(draftAssign).includes("草稿"), "草稿类型不能用于新增规则");
const disabledAssign = createRuleDraft([], fixtureCategories, ruleInput({ categoryId: disabledCategory.id }), "2026-12-16T10:00:00");
assert(failureMessage(disabledAssign).includes("已停用"), "停用类型不能分配给新规则");
const legacyDraft: MedicalRule = {
  id: "rule-legacy",
  code: "R090",
  name: "历史耗材规则",
  categoryId: disabledCategory.id,
  description: "保留在已停用类型上的存量规则。",
  analysisMethod: "只保留原归类。",
  version: "",
  status: "DRAFT",
  updatedAt: "2026-12-01T00:00:00",
};
const kept = updateRuleDraft(legacyDraft, fixtureCategories, ruleInput({ name: "历史耗材规则已改", categoryId: disabledCategory.id }), "2026-12-16T10:01:00");
assert(kept.ok && kept.data.categoryId === disabledCategory.id, "存量规则可以继续保留原来的停用类型");
assert(legacyDraft.name === "历史耗材规则", "保留原类型时不改写原对象");
const movedToOtherDisabled = updateRuleDraft(legacyDraft, fixtureCategories, ruleInput({ categoryId: otherDisabledCategory.id }), "2026-12-16T10:02:00");
assert(!movedToOtherDisabled.ok, "不能把规则改派到另一个停用类型");
const movedToPublished = updateRuleDraft(legacyDraft, fixtureCategories, ruleInput({ categoryId: publishedCategory.id }), "2026-12-16T10:03:00");
assert(movedToPublished.ok && movedToPublished.data.categoryId === publishedCategory.id, "存量规则可以重新归类到已发布类型");
const assignableForLegacy = listAssignableCategories(fixtureCategories, disabledCategory.id).map((item) => item.id);
const assignableForNew = listAssignableCategories(fixtureCategories).map((item) => item.id);
assert(assignableForLegacy.includes(disabledCategory.id) && assignableForLegacy.includes(publishedCategory.id), "编辑存量规则时可选已发布类型和它原来的停用类型");
assert(!assignableForNew.includes(disabledCategory.id) && !assignableForNew.includes(draftCategory.id), "新增规则只能看到已发布类型");
assert(categoryAssignmentError(fixtureCategories, draftCategory.id) === "草稿规则类型不可用于规则归类", "草稿类型有明确阻断文案");
const publishedOnDisabled: MedicalRule = { ...legacyDraft, id: "rule-live", status: "PUBLISHED", version: "V1.0", publishedAt: "2026-11-01T00:00:00" };
const revisionKept = saveRuleRevision(publishedOnDisabled, fixtureCategories, ruleInput({ name: "修订后的耗材规则", categoryId: disabledCategory.id }), "2026-12-16T10:04:00");
assert(revisionKept.ok && revisionKept.data.name === publishedOnDisabled.name && revisionKept.data.draftRevision?.categoryId === disabledCategory.id, "修订可以保留原停用类型且不改生效名称");
const revisionStolen = saveRuleRevision(
  { ...publishedOnDisabled, categoryId: publishedCategory.id },
  fixtureCategories,
  ruleInput({ categoryId: disabledCategory.id }),
  "2026-12-16T10:05:00",
);
assert(!revisionStolen.ok, "其他规则的修订不能新分配到停用类型");

console.log("4. 首次发布 V1.0，修订草稿不改变生效版，确认发布后递增版本");
const draftRuleResult = createRuleDraft([], fixtureCategories, ruleInput(), "2026-12-16T11:00:00");
assert(draftRuleResult.ok && draftRuleResult.data.status === "DRAFT" && draftRuleResult.data.version === "", "新建规则先是无版本草稿");
if (draftRuleResult.ok) {
  const forced = publishRule({ ...draftRuleResult.data, version: "V9.9" }, fixtureCategories, undefined, "2026-12-16T11:01:00");
  assert(forced.ok && forced.data.version === INITIAL_RULE_VERSION && forced.data.status === "PUBLISHED", "首次发布固定为 V1.0");
  assert(forced.ok && forced.data.publishedAt === "2026-12-16T11:01:00" && forced.data.draftRevision === undefined, "首次发布写入发布时间并没有修订草稿");
  if (forced.ok) {
    const liveName = forced.data.name;
    const revised = saveRuleRevision(forced.data, fixtureCategories, ruleInput({ name: "修订后的采血规则", description: "这是尚未生效的修订描述。" }), "2026-12-16T11:02:00");
    assert(revised.ok && revised.data.name === liveName && revised.data.version === "V1.0" && revised.data.status === "PUBLISHED", "保存修订不改变生效名称、版本和状态");
    assert(revised.ok && revised.data.draftRevision?.name === "修订后的采血规则", "修订内容只写入独立草稿");
    assert(forced.data.draftRevision === undefined, "保存修订不改写发布时的原对象");
    if (revised.ok) {
      const revisedAgain = saveRuleRevision(revised.data, fixtureCategories, ruleInput({ name: "第二次修订名称" }), "2026-12-16T11:03:00");
      assert(revisedAgain.ok && revisedAgain.data.draftRevision?.name === "第二次修订名称" && revisedAgain.data.name === liveName && revisedAgain.data.version === "V1.0", "再次保存只覆盖修订草稿");
      if (revisedAgain.ok) {
        const released = publishRule(revisedAgain.data, fixtureCategories, undefined, "2026-12-16T11:04:00");
        assert(released.ok && released.data.version === "V1.1" && released.data.name === "第二次修订名称", "确认发布修订后覆盖生效内容并递增版本");
        assert(released.ok && released.data.draftRevision === undefined && released.data.status === "PUBLISHED", "发布修订后清空草稿并保持已发布");
      }
    }
    const direct = publishRule(forced.data, fixtureCategories, ruleInput({ name: "直接发布的修订" }), "2026-12-16T11:05:00");
    assert(direct.ok && direct.data.version === "V1.1" && direct.data.name === "直接发布的修订", "从表单确认发布同样递增版本");
  }
}
const bumpedMinor = incrementRuleVersion("V1.0");
const bumpedTens = incrementRuleVersion("V1.9");
assert(bumpedMinor.ok === true && bumpedMinor.data === "V1.1", "V1.0 递增为 V1.1");
assert(bumpedTens.ok === true && bumpedTens.data === "V1.10", "个位进位后版本号继续变长");
const maxVersion = `V1.${"9".repeat(RULE_VERSION_MAX - 3)}`;
assert(maxVersion.length === RULE_VERSION_MAX, "构造一条已经达到 32 字的版本号");
const overflow = incrementRuleVersion(maxVersion);
assert(failureMessage(overflow).includes("32"), "递增后超过 32 字时拒绝");
const categoryRevised = saveCategoryRevision(publishedCategory, {
  name: "修订后的重复收费",
  definition: "尚未发布的类型定义。",
  sharedAnalysisMethod: "尚未发布的共用方法。",
}, "2026-12-16T11:06:00");
assert(categoryRevised.ok && categoryRevised.data.name === publishedCategory.name && categoryRevised.data.draftRevision?.name === "修订后的重复收费", "类型修订保存不覆盖生效名称");
if (categoryRevised.ok) {
  const categoryReleased = publishCategory(categoryRevised.data, undefined, "2026-12-16T11:07:00");
  assert(categoryReleased.ok && categoryReleased.data.name === "修订后的重复收费" && categoryReleased.data.draftRevision === undefined, "类型确认发布后覆盖生效内容并清空修订草稿");
  assert(categoryReleased.ok && !("version" in categoryReleased.data), "规则类型发布不产生版本号");
}
const disabledRule = SEED_MEDICAL_RULES.find((rule) => rule.status === "DISABLED");
assert(Boolean(disabledRule), "种子含已停用规则");
if (disabledRule) {
  const enabled = enableRule(disabledRule, "2026-12-16T11:08:00");
  assert(enabled.ok && enabled.data.status === "PUBLISHED" && enabled.data.version === disabledRule.version && enabled.data.disabledAt === undefined, "启用恢复已发布且不递增版本");
}

console.log("5. 停用类型有关联规则时不能删除，无关联时可以删除");
const disabledWithRule = categoryFixture({ id: "cat-used", code: "C005", status: "DISABLED" });
const linkedRule: MedicalRule = {
  id: "rule-linked",
  code: "R006",
  name: "关联耗材规则",
  categoryId: disabledWithRule.id,
  description: "仍然引用已停用类型。",
  analysisMethod: "保留关联。",
  version: "V1.0",
  status: "PUBLISHED",
  updatedAt: "2026-11-20T10:00:00",
};
const blocked = deleteCategory([disabledWithRule], [linkedRule], disabledWithRule.id);
assert(failureMessage(blocked).includes("1 条规则"), "存在关联规则时删除被阻断并提示条数");
assert(countRulesByCategory([linkedRule], disabledWithRule.id) === 1, "关联条数按规则的所属类型计算");
const allowed = deleteCategory([disabledWithRule], [], disabledWithRule.id);
assert(allowed.ok && allowed.data.length === 0, "没有关联规则的停用类型可以删除");
const publishedBlocked = deleteCategory([publishedCategory], [], publishedCategory.id);
assert(failureMessage(publishedBlocked).includes("请先停用"), "已发布类型不能直接删除");
const draftDeleted = deleteCategory([draftCategory], [], draftCategory.id);
assert(draftDeleted.ok && draftDeleted.data.length === 0, "没有关联规则的草稿类型可以删除");
const seedDisabled = SEED_MEDICAL_RULE_CATEGORIES.find((category) => category.status === "DISABLED");
assert(Boolean(seedDisabled), "种子含已停用规则类型");
if (seedDisabled) {
  const seedBlocked = deleteCategory(SEED_MEDICAL_RULE_CATEGORIES, SEED_MEDICAL_RULES, seedDisabled.id);
  assert(!seedBlocked.ok, "种子中的停用类型因仍有规则引用而不能删除");
  const removedLink = SEED_MEDICAL_RULES.filter((rule) => rule.categoryId !== seedDisabled.id);
  const seedAllowed = deleteCategory(SEED_MEDICAL_RULE_CATEGORIES, removedLink, seedDisabled.id);
  assert(seedAllowed.ok && !seedAllowed.data.some((category) => category.id === seedDisabled.id), "去掉关联规则后停用类型可以删除");
}
const disabledFromPublished = disableCategory(publishedCategory, "2026-12-16T12:00:00");
assert(disabledFromPublished.ok && disabledFromPublished.data.status === "DISABLED", "已发布类型可以停用");
assert(!deleteRule([linkedRule], linkedRule.id).ok, "已发布规则不能直接删除");
const disabledCopy: MedicalRule = { ...linkedRule, status: "DISABLED" };
const deletedRule = deleteRule([disabledCopy], disabledCopy.id);
assert(deletedRule.ok && deletedRule.data.length === 0, "已停用规则可以删除");

console.log("6. 规则搜索与类型搜索独立，能和类型、状态筛选同时生效");
const byCode = filterMedicalRules(SEED_MEDICAL_RULES, { keyword: "  r001 " });
assert(byCode.length === 1 && byCode[0]?.code === "R001", "规则编号忽略大小写和首尾空格");
const byName = filterMedicalRules(SEED_MEDICAL_RULES, { keyword: "采血" });
assert(byName.some((rule) => rule.code === "R001"), "规则名称支持包含匹配");
const byDescription = filterMedicalRules(SEED_MEDICAL_RULES, { keyword: "另行收取采血费" });
assert(byDescription.some((rule) => rule.code === "R001"), "规则描述支持包含匹配");
const analysisOnly = filterMedicalRules(SEED_MEDICAL_RULES, { keyword: "对照收费日清单" });
assert(analysisOnly.length === 0, "规则搜索不匹配只出现在核验点里的文字");
const combined = filterMedicalRules(SEED_MEDICAL_RULES, { keyword: "采血", categoryId: "cat-c001", status: "PUBLISHED" });
assert(combined.length === 1 && combined[0]?.code === "R001", "关键词、规则类型和状态同时生效");
assert(filterMedicalRules(SEED_MEDICAL_RULES, { keyword: "采血", categoryId: "cat-c002", status: "PUBLISHED" }).length === 0, "类型筛选会排除其他类型中的同名命中");
assert(filterMedicalRules(SEED_MEDICAL_RULES, { keyword: "采血", categoryId: "cat-c001", status: "DRAFT" }).length === 0, "状态筛选会排除已发布命中");
assert(filterMedicalRules(SEED_MEDICAL_RULES, { keyword: "   " }).length === SEED_MEDICAL_RULES.length, "空白关键词恢复全部规则");
const byCategoryCode = filterMedicalRuleCategories(SEED_MEDICAL_RULE_CATEGORIES, { keyword: "  c004 " });
assert(byCategoryCode.length === 1 && byCategoryCode[0]?.code === "C004", "类型编号忽略大小写和首尾空格");
assert(filterMedicalRuleCategories(SEED_MEDICAL_RULE_CATEGORIES, { keyword: "分解" }).some((category) => category.code === "C004"), "类型名称支持包含匹配");
assert(filterMedicalRuleCategories(SEED_MEDICAL_RULE_CATEGORIES, { keyword: "草案" }).length === 0, "类型搜索不匹配只出现在定义中的文字");
assert(filterMedicalRuleCategories(SEED_MEDICAL_RULE_CATEGORIES, { keyword: "修订稿" }).length === 0, "类型搜索不匹配未发布修订稿");
assert(filterMedicalRuleCategories(SEED_MEDICAL_RULE_CATEGORIES, { keyword: "适应症用药" }).some((category) => category.code === "C003"), "类型搜索使用当前生效名称");
const clearedCategories = filterMedicalRuleCategories(SEED_MEDICAL_RULE_CATEGORIES, { keyword: "" });
assert(clearedCategories.length === SEED_MEDICAL_RULE_CATEGORIES.length, "清空类型关键词后恢复全部类型");
const categoryStatusFiltered = filterMedicalRuleCategories(SEED_MEDICAL_RULE_CATEGORIES, { keyword: "", status: "DRAFT" });
assert(categoryStatusFiltered.every((category) => category.status === "DRAFT") && categoryStatusFiltered.length === draftCategoryCount, "类型状态筛选独立于规则搜索");
assert(filterMedicalRules(SEED_MEDICAL_RULES, { keyword: "分解住院" }).length === 0, "规则搜索不会因为类型名称命中而返回规则");

console.log("7. 本地存储键往返");
const memory = new Map<string, string>();
const storage = {
  getItem(key: string) {
    return memory.has(key) ? memory.get(key)! : null;
  },
  setItem(key: string, value: string) {
    memory.set(key, String(value));
  },
  removeItem(key: string) {
    memory.delete(key);
  },
  clear() {
    memory.clear();
  },
  key(index: number) {
    return Array.from(memory.keys())[index] ?? null;
  },
  get length() {
    return memory.size;
  },
};
Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
assert(MEDICAL_RULES_STORAGE_KEY === "medical_rules_v1" && MEDICAL_RULE_CATEGORIES_STORAGE_KEY === "medical_rule_categories_v1", "存储键使用约定名称");
const seeded = loadMedicalRuleLibrary();
assert(seeded.rules.length === SEED_MEDICAL_RULES.length && seeded.categories.length === SEED_MEDICAL_RULE_CATEGORIES.length, "空存储首次读取写入脱敏种子");
assert(storage.getItem(MEDICAL_RULES_STORAGE_KEY)?.includes("R001") === true, "规则种子写入 medical_rules_v1");
assert(storage.getItem(MEDICAL_RULE_CATEGORIES_STORAGE_KEY)?.includes("C001") === true, "类型种子写入 medical_rule_categories_v1");
saveMedicalRules([{ ...seeded.rules[0], name: "持久化探针" }]);
saveMedicalRuleCategories([seeded.categories[0]]);
const reloaded = loadMedicalRuleLibrary();
assert(reloaded.rules.length === 1 && reloaded.rules[0]?.name === "持久化探针", "规则列表可以按键读回");
assert(reloaded.categories.length === 1 && reloaded.categories[0]?.code === seeded.categories[0]?.code, "规则类型可以按键读回");
storage.setItem(MEDICAL_RULES_STORAGE_KEY, "{bad");
const repaired = loadMedicalRuleLibrary();
assert(repaired.rules.length === SEED_MEDICAL_RULES.length, "损坏的规则存储回退到种子");
assert(storage.getItem(MEDICAL_RULES_STORAGE_KEY)?.includes("R001") === true, "回退后重新写入有效种子");

assert(JSON.stringify({ rules: SEED_MEDICAL_RULES, categories: SEED_MEDICAL_RULE_CATEGORIES }) === seedSnapshot, "纯函数和存储读写都不改写种子常量");

if (failed > 0) {
  console.error(`未通过 ${failed} 项`);
  process.exit(1);
}
console.log("全部断言通过");
