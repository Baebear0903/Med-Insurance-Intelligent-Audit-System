import React, { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { Badge } from "@/src/components/ui/Badge";
import { Button } from "@/src/components/ui/Button";
import { Drawer } from "@/src/components/ui/Drawer";
import { Modal } from "@/src/components/ui/Modal";
import { Pagination } from "@/src/components/ui/Pagination";
import { Select } from "@/src/components/ui/Select";
import { Table, type Column } from "@/src/components/ui/Table";
import { toast } from "@/src/components/ui/Toast";
import { cn } from "@/src/lib/utils";
import {
  CATEGORY_DEFINITION_MAX,
  CATEGORY_METHOD_MAX,
  CATEGORY_NAME_MAX,
  RULE_DESCRIPTION_MAX,
  RULE_METHOD_MAX,
  RULE_NAME_MAX,
  RULE_STATUS_LABEL,
  countRulesByCategory,
  createCategoryDraft,
  createRuleDraft,
  deleteCategory,
  deleteRule,
  disableCategory,
  disableRule,
  enableCategory,
  enableRule,
  filterMedicalRuleCategories,
  filterMedicalRules,
  formatRuleDate,
  formatRuleDateTime,
  getRuleLibraryStats,
  listAssignableCategories,
  loadMedicalRuleLibrary,
  nowIso,
  publishCategory,
  publishRule,
  saveCategoryRevision,
  saveMedicalRuleCategories,
  saveMedicalRules,
  saveRuleRevision,
  updateCategoryDraft,
  updateRuleDraft,
  type CategoryInput,
  type FieldErrors,
  type MedicalRule,
  type MedicalRuleCategory,
  type RuleInput,
  type RuleLifecycleStatus,
} from "@/src/lib/medicalRuleStore";

const PAGE_SIZE = 10;

type LibraryTab = "rules" | "categories";
type FormMode = "create" | "edit" | "revise";

interface RuleFormState {
  kind: "rule";
  mode: FormMode;
  ruleId?: string;
  values: RuleInput;
  errors: FieldErrors;
}

interface CategoryFormState {
  kind: "category";
  mode: FormMode;
  categoryId?: string;
  values: CategoryInput;
  errors: FieldErrors;
}

type FormState = RuleFormState | CategoryFormState;

type ConfirmState =
  | { kind: "publish-form"; name: string }
  | { kind: "publish-rule"; ruleId: string; name: string }
  | { kind: "publish-category"; categoryId: string; name: string }
  | { kind: "disable-rule"; ruleId: string; name: string }
  | { kind: "disable-category"; categoryId: string; name: string }
  | { kind: "delete-rule"; ruleId: string; name: string }
  | { kind: "delete-category"; categoryId: string; name: string };

type DetailState =
  | { kind: "rule"; ruleId: string }
  | { kind: "category"; categoryId: string };

const STATUS_OPTIONS = [
  { label: "草稿", value: "DRAFT" },
  { label: "已发布", value: "PUBLISHED" },
  { label: "已停用", value: "DISABLED" },
];

const fieldClass = "w-full px-3 border border-slate-300 rounded bg-white text-sm text-slate-800 outline-none focus:border-[#1677FF] focus:ring-2 focus:ring-blue-500/15 placeholder:text-slate-400";

function isStatus(value: string): value is RuleLifecycleStatus {
  return value === "DRAFT" || value === "PUBLISHED" || value === "DISABLED";
}

function textLength(value: string): number {
  return Array.from(value.trim()).length;
}

function summarize(text: string, max = 72): string {
  const flat = text.replace(/\s+/g, " ").trim();
  const chars = Array.from(flat);
  if (chars.length <= max) return flat;
  return `${chars.slice(0, max).join("")}…`;
}

function quoteName(name: string): string {
  return `“${name}”`;
}

function LifecycleBadge({ status, pending }: { status: RuleLifecycleStatus; pending?: boolean }) {
  const tone = status === "PUBLISHED" ? "success" : status === "DRAFT" ? "warning" : "default";
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-normal">
      <Badge variant="soft" status={tone}>{RULE_STATUS_LABEL[status]}</Badge>
      {pending && <span className="text-[11px] leading-4 text-orange-600">待发布修订</span>}
    </span>
  );
}

function ActionButton({ children, onClick, danger }: { children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <Button
      type="button"
      variant="link"
      size="sm"
      onClick={onClick}
      className={danger ? "text-red-600 hover:text-red-700" : undefined}
    >
      {children}
    </Button>
  );
}

function FormField({
  label,
  required,
  error,
  counter,
  counterOver,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  counter?: string;
  counterOver?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="flex items-center justify-between gap-3 text-sm font-medium text-slate-700">
        <span>
          {label}
          {required && <span className="text-red-500 ml-0.5">*</span>}
        </span>
        {counter && (
          <span className={cn("text-xs font-normal", error || counterOver ? "text-red-600" : "text-slate-400")}>
            {counter}
          </span>
        )}
      </span>
      {children}
      {error && <span className="block text-xs text-red-600">{error}</span>}
    </label>
  );
}

function ReadonlyField({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1.5">
      <div className="text-sm font-medium text-slate-700">{label}</div>
      <div className="h-9 px-3 flex items-center rounded border border-slate-200 bg-slate-50 text-sm text-slate-500">{value}</div>
    </div>
  );
}

function MetaItem({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-sm text-slate-800">{children}</div>
    </div>
  );
}

function SearchBox({
  value,
  placeholder,
  onChange,
  onSearch,
}: {
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  onSearch: () => void;
}) {
  return (
    <div className="relative flex-1 min-w-[220px] max-w-md">
      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            onSearch();
          }
        }}
        placeholder={placeholder}
        className={cn(fieldClass, "h-9 pl-9 pr-3")}
      />
    </div>
  );
}

export function MedicalRuleLibrary() {
  const [library, setLibrary] = useState(loadMedicalRuleLibrary);
  const [tab, setTab] = useState<LibraryTab>("rules");
  const [selectedCategoryId, setSelectedCategoryId] = useState("ALL");
  const [ruleKeywordInput, setRuleKeywordInput] = useState("");
  const [ruleKeyword, setRuleKeyword] = useState("");
  const [ruleStatus, setRuleStatus] = useState<RuleLifecycleStatus | "">("");
  const [rulePage, setRulePage] = useState(1);
  const [categoryKeywordInput, setCategoryKeywordInput] = useState("");
  const [categoryKeyword, setCategoryKeyword] = useState("");
  const [categoryStatus, setCategoryStatus] = useState<RuleLifecycleStatus | "">("");
  const [categoryPage, setCategoryPage] = useState(1);
  const [form, setForm] = useState<FormState | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [detail, setDetail] = useState<DetailState | null>(null);

  const { rules, categories } = library;
  const stats = useMemo(() => getRuleLibraryStats(rules, categories), [rules, categories]);
  const filteredRules = useMemo(
    () => filterMedicalRules(rules, { keyword: ruleKeyword, categoryId: selectedCategoryId, status: ruleStatus }),
    [rules, ruleKeyword, selectedCategoryId, ruleStatus],
  );
  const filteredCategories = useMemo(
    () => filterMedicalRuleCategories(categories, { keyword: categoryKeyword, status: categoryStatus }),
    [categories, categoryKeyword, categoryStatus],
  );
  const sortedCategories = useMemo(
    () => categories.slice().sort((left, right) => left.code.localeCompare(right.code)),
    [categories],
  );

  const rulePageCount = Math.max(1, Math.ceil(filteredRules.length / PAGE_SIZE));
  const ruleCurrent = Math.min(rulePage, rulePageCount);
  const ruleRows = filteredRules.slice((ruleCurrent - 1) * PAGE_SIZE, ruleCurrent * PAGE_SIZE);
  const categoryPageCount = Math.max(1, Math.ceil(filteredCategories.length / PAGE_SIZE));
  const categoryCurrent = Math.min(categoryPage, categoryPageCount);
  const categoryRows = filteredCategories.slice((categoryCurrent - 1) * PAGE_SIZE, categoryCurrent * PAGE_SIZE);

  const commit = (nextRules: MedicalRule[], nextCategories: MedicalRuleCategory[]) => {
    setLibrary({ rules: nextRules, categories: nextCategories });
    saveMedicalRules(nextRules);
    saveMedicalRuleCategories(nextCategories);
  };

  const replaceRule = (next: MedicalRule) => {
    commit(rules.map((rule) => rule.id === next.id ? next : rule), categories);
  };

  const replaceCategory = (next: MedicalRuleCategory) => {
    commit(rules, categories.map((category) => category.id === next.id ? next : category));
  };

  const categoryName = (categoryId: string) => categories.find((category) => category.id === categoryId)?.name ?? "未找到类型";

  const applyRuleKeyword = (value: string) => {
    setRuleKeywordInput(value);
    if (value.trim() === "") {
      setRuleKeyword("");
      setRulePage(1);
    }
  };

  const applyCategoryKeyword = (value: string) => {
    setCategoryKeywordInput(value);
    if (value.trim() === "") {
      setCategoryKeyword("");
      setCategoryPage(1);
    }
  };

  const openRuleForm = (mode: FormMode, rule?: MedicalRule) => {
    const source = mode === "revise" && rule?.draftRevision ? rule.draftRevision : rule;
    setDetail(null);
    setForm({
      kind: "rule",
      mode,
      ruleId: rule?.id,
      values: {
        name: source?.name ?? "",
        categoryId: source?.categoryId ?? "",
        description: source?.description ?? "",
        analysisMethod: source?.analysisMethod ?? "",
      },
      errors: {},
    });
  };

  const openCategoryForm = (mode: FormMode, category?: MedicalRuleCategory) => {
    const source = mode === "revise" && category?.draftRevision ? category.draftRevision : category;
    setDetail(null);
    setForm({
      kind: "category",
      mode,
      categoryId: category?.id,
      values: {
        name: source?.name ?? "",
        definition: source?.definition ?? "",
        sharedAnalysisMethod: source?.sharedAnalysisMethod ?? "",
      },
      errors: {},
    });
  };

  const showSavedRule = (rule: MedicalRule) => {
    setTab("rules");
    setSelectedCategoryId("ALL");
    setRuleStatus("");
    setRuleKeyword("");
    setRuleKeywordInput("");
    setRulePage(1);
    setForm(null);
    setConfirm(null);
    toast.success(rule.status === "PUBLISHED" ? `已发布${quoteName(rule.name)}` : "已保存草稿");
  };

  const showSavedCategory = (category: MedicalRuleCategory, message: string) => {
    setTab("categories");
    setCategoryStatus("");
    setCategoryKeyword("");
    setCategoryKeywordInput("");
    setCategoryPage(1);
    setForm(null);
    setConfirm(null);
    toast.success(message || `已保存${quoteName(category.name)}`);
  };

  const saveForm = () => {
    if (!form) return;
    const now = nowIso();
    if (form.kind === "rule") {
      const current = form.ruleId ? rules.find((rule) => rule.id === form.ruleId) : undefined;
      if (form.mode === "revise") {
        if (!current) return;
        const saved = saveRuleRevision(current, categories, form.values, now);
        if (saved.ok === false) {
          setForm({ ...form, errors: saved.errors });
          toast.error(saved.message);
          return;
        }
        replaceRule(saved.data);
        setForm(null);
        toast.success("已保存修订草稿，当前生效内容未改变");
        return;
      }
      if (form.mode === "edit") {
        if (!current) return;
        const saved = updateRuleDraft(current, categories, form.values, now);
        if (saved.ok === false) {
          setForm({ ...form, errors: saved.errors });
          toast.error(saved.message);
          return;
        }
        replaceRule(saved.data);
        setForm(null);
        toast.success("已保存草稿");
        return;
      }
      const created = createRuleDraft(rules, categories, form.values, now);
      if (created.ok === false) {
        setForm({ ...form, errors: created.errors });
        toast.error(created.message);
        return;
      }
      commit([created.data, ...rules], categories);
      showSavedRule(created.data);
      return;
    }

    const current = form.categoryId ? categories.find((category) => category.id === form.categoryId) : undefined;
    if (form.mode === "revise") {
      if (!current) return;
      const saved = saveCategoryRevision(current, form.values, now);
      if (saved.ok === false) {
        setForm({ ...form, errors: saved.errors });
        toast.error(saved.message);
        return;
      }
      replaceCategory(saved.data);
      setForm(null);
      toast.success("已保存修订草稿，当前生效内容未改变");
      return;
    }
    if (form.mode === "edit") {
      if (!current) return;
      const saved = updateCategoryDraft(current, form.values, now);
      if (saved.ok === false) {
        setForm({ ...form, errors: saved.errors });
        toast.error(saved.message);
        return;
      }
      replaceCategory(saved.data);
      setForm(null);
      toast.success("已保存草稿");
      return;
    }
    const created = createCategoryDraft(categories, form.values, now);
    if (created.ok === false) {
      setForm({ ...form, errors: created.errors });
      toast.error(created.message);
      return;
    }
    commit(rules, [created.data, ...categories]);
    showSavedCategory(created.data, "已保存草稿");
  };

  const requestFormPublish = () => {
    if (!form) return;
    if (form.kind === "rule") {
      const current = form.ruleId ? rules.find((rule) => rule.id === form.ruleId) : undefined;
      const preview = form.mode === "create"
        ? createRuleDraft(rules, categories, form.values, nowIso())
        : current
          ? publishRule(current, categories, form.values, nowIso())
          : null;
      if (!preview) return;
      if (preview.ok === false) {
        setForm({ ...form, errors: preview.errors });
        toast.error(preview.message);
        return;
      }
      setConfirm({ kind: "publish-form", name: preview.data.name });
      return;
    }
    const current = form.categoryId ? categories.find((category) => category.id === form.categoryId) : undefined;
    const preview = form.mode === "create"
      ? createCategoryDraft(categories, form.values, nowIso())
      : current
        ? publishCategory(current, form.values, nowIso())
        : null;
    if (!preview) return;
    if (preview.ok === false) {
      setForm({ ...form, errors: preview.errors });
      toast.error(preview.message);
      return;
    }
    setConfirm({ kind: "publish-form", name: preview.data.name });
  };

  const publishForm = () => {
    if (!form) {
      setConfirm(null);
      return;
    }
    const now = nowIso();
    if (form.kind === "rule") {
      const current = form.ruleId ? rules.find((rule) => rule.id === form.ruleId) : undefined;
      if (form.mode === "create" || !current) {
        const created = createRuleDraft(rules, categories, form.values, now);
        if (created.ok === false) {
          setForm({ ...form, errors: created.errors });
          toast.error(created.message);
          setConfirm(null);
          return;
        }
        const published = publishRule(created.data, categories, form.values, now);
        if (published.ok === false) {
          setForm({ ...form, errors: published.errors });
          toast.error(published.message);
          setConfirm(null);
          return;
        }
        commit([published.data, ...rules], categories);
        showSavedRule(published.data);
        return;
      }
      const published = publishRule(current, categories, form.values, now);
      if (published.ok === false) {
        setForm({ ...form, errors: published.errors });
        toast.error(published.message);
        setConfirm(null);
        return;
      }
      replaceRule(published.data);
      setForm(null);
      setConfirm(null);
      toast.success(`已发布${quoteName(published.data.name)}`);
      return;
    }

    const current = form.categoryId ? categories.find((category) => category.id === form.categoryId) : undefined;
    if (form.mode === "create" || !current) {
      const created = createCategoryDraft(categories, form.values, now);
      if (created.ok === false) {
        setForm({ ...form, errors: created.errors });
        toast.error(created.message);
        setConfirm(null);
        return;
      }
      const published = publishCategory(created.data, form.values, now);
      if (published.ok === false) {
        setForm({ ...form, errors: published.errors });
        toast.error(published.message);
        setConfirm(null);
        return;
      }
      commit(rules, [published.data, ...categories]);
      showSavedCategory(published.data, `已发布${quoteName(published.data.name)}`);
      return;
    }
    const published = publishCategory(current, form.values, now);
    if (published.ok === false) {
      setForm({ ...form, errors: published.errors });
      toast.error(published.message);
      setConfirm(null);
      return;
    }
    replaceCategory(published.data);
    setForm(null);
    setConfirm(null);
    toast.success(`已发布${quoteName(published.data.name)}`);
  };

  const runConfirm = () => {
    if (!confirm) return;
    const now = nowIso();
    if (confirm.kind === "publish-form") {
      publishForm();
      return;
    }
    if (confirm.kind === "publish-rule") {
      const rule = rules.find((item) => item.id === confirm.ruleId);
      if (!rule) return;
      const published = publishRule(rule, categories, undefined, now);
      if (published.ok === false) {
        toast.error(published.message);
        setConfirm(null);
        return;
      }
      replaceRule(published.data);
      setConfirm(null);
      toast.success(`已发布${quoteName(published.data.name)}`);
      return;
    }
    if (confirm.kind === "publish-category") {
      const category = categories.find((item) => item.id === confirm.categoryId);
      if (!category) return;
      const published = publishCategory(category, undefined, now);
      if (published.ok === false) {
        toast.error(published.message);
        setConfirm(null);
        return;
      }
      replaceCategory(published.data);
      setConfirm(null);
      toast.success(`已发布${quoteName(published.data.name)}`);
      return;
    }
    if (confirm.kind === "disable-rule") {
      const rule = rules.find((item) => item.id === confirm.ruleId);
      if (!rule) return;
      const disabled = disableRule(rule, now);
      if (disabled.ok === false) {
        toast.error(disabled.message);
        setConfirm(null);
        return;
      }
      replaceRule(disabled.data);
      setConfirm(null);
      toast.success(`已停用${quoteName(disabled.data.name)}`);
      return;
    }
    if (confirm.kind === "disable-category") {
      const category = categories.find((item) => item.id === confirm.categoryId);
      if (!category) return;
      const disabled = disableCategory(category, now);
      if (disabled.ok === false) {
        toast.error(disabled.message);
        setConfirm(null);
        return;
      }
      replaceCategory(disabled.data);
      setConfirm(null);
      toast.success(`已停用${quoteName(disabled.data.name)}`);
      return;
    }
    if (confirm.kind === "delete-rule") {
      const deleted = deleteRule(rules, confirm.ruleId);
      if (deleted.ok === false) {
        toast.error(deleted.message);
        setConfirm(null);
        return;
      }
      commit(deleted.data, categories);
      setConfirm(null);
      toast.success(`已删除${quoteName(confirm.name)}`);
      return;
    }
    const deleted = deleteCategory(categories, rules, confirm.categoryId);
    if (deleted.ok === false) {
      toast.error(deleted.message);
      setConfirm(null);
      return;
    }
    commit(rules, deleted.data);
    if (selectedCategoryId === confirm.categoryId) setSelectedCategoryId("ALL");
    setConfirm(null);
    toast.success(`已删除${quoteName(confirm.name)}`);
  };

  const askPublishRule = (rule: MedicalRule) => {
    const published = publishRule(rule, categories, undefined, nowIso());
    if (published.ok === false) {
      toast.error(published.message);
      return;
    }
    setConfirm({ kind: "publish-rule", ruleId: rule.id, name: published.data.name });
  };

  const askPublishCategory = (category: MedicalRuleCategory) => {
    const published = publishCategory(category, undefined, nowIso());
    if (published.ok === false) {
      toast.error(published.message);
      return;
    }
    setConfirm({ kind: "publish-category", categoryId: category.id, name: published.data.name });
  };

  const askDeleteRule = (rule: MedicalRule) => {
    const deleted = deleteRule(rules, rule.id);
    if (deleted.ok === false) {
      toast.error(deleted.message);
      return;
    }
    setConfirm({ kind: "delete-rule", ruleId: rule.id, name: rule.name });
  };

  const askDeleteCategory = (category: MedicalRuleCategory) => {
    const deleted = deleteCategory(categories, rules, category.id);
    if (deleted.ok === false) {
      toast.error(deleted.message);
      return;
    }
    setConfirm({ kind: "delete-category", categoryId: category.id, name: category.name });
  };

  const enableRuleNow = (rule: MedicalRule) => {
    const enabled = enableRule(rule, nowIso());
    if (enabled.ok === false) {
      toast.error(enabled.message);
      return;
    }
    replaceRule(enabled.data);
    toast.success(`已启用${quoteName(enabled.data.name)}`);
  };

  const enableCategoryNow = (category: MedicalRuleCategory) => {
    const enabled = enableCategory(category, nowIso());
    if (enabled.ok === false) {
      toast.error(enabled.message);
      return;
    }
    replaceCategory(enabled.data);
    toast.success(`已启用${quoteName(enabled.data.name)}`);
  };

  const ruleColumns: Column<MedicalRule>[] = [
    {
      key: "rule",
      title: "规则编号 / 规则名称",
      width: "220px",
      render: (rule) => (
        <div className="whitespace-normal max-w-[220px]">
          <div className="text-xs text-slate-500">{rule.code}</div>
          <div className="text-sm font-medium text-slate-800">{rule.name}</div>
        </div>
      ),
    },
    {
      key: "category",
      title: "规则类型",
      width: "140px",
      render: (rule) => (
        <button
          type="button"
          className="whitespace-normal text-left text-sm text-blue-600 hover:text-blue-800 hover:underline"
          onClick={() => setDetail({ kind: "category", categoryId: rule.categoryId })}
        >
          {categoryName(rule.categoryId)}
        </button>
      ),
    },
    {
      key: "description",
      title: "规则描述",
      width: "240px",
      render: (rule) => (
        <div className="whitespace-normal max-w-[240px] text-sm text-slate-600 leading-5" title={rule.description}>
          {summarize(rule.description)}
        </div>
      ),
    },
    {
      key: "method",
      title: "主要核验点",
      width: "260px",
      render: (rule) => (
        <div className="whitespace-normal max-w-[260px] text-sm text-slate-600 leading-5 line-clamp-2" title={rule.analysisMethod}>
          {summarize(rule.analysisMethod, 80)}
        </div>
      ),
    },
    {
      key: "version",
      title: "版本",
      width: "80px",
      render: (rule) => <span className="text-sm text-slate-700">{rule.version || "—"}</span>,
    },
    {
      key: "status",
      title: "状态",
      width: "150px",
      render: (rule) => <LifecycleBadge status={rule.status} pending={Boolean(rule.draftRevision)} />,
    },
    {
      key: "updatedAt",
      title: "更新时间",
      width: "120px",
      render: (rule) => <span className="text-sm text-slate-600">{formatRuleDate(rule.updatedAt)}</span>,
    },
    {
      key: "actions",
      title: "操作",
      width: "180px",
      fixed: "right",
      render: (rule) => (
        <div className="flex items-center gap-3">
          <ActionButton onClick={() => setDetail({ kind: "rule", ruleId: rule.id })}>查看</ActionButton>
          {rule.status === "DRAFT" && <ActionButton onClick={() => openRuleForm("edit", rule)}>编辑</ActionButton>}
          {rule.status === "DRAFT" && <ActionButton onClick={() => askPublishRule(rule)}>发布</ActionButton>}
          {rule.status === "PUBLISHED" && <ActionButton onClick={() => openRuleForm("revise", rule)}>修订</ActionButton>}
          {rule.status === "PUBLISHED" && (
            <ActionButton onClick={() => setConfirm({ kind: "disable-rule", ruleId: rule.id, name: rule.name })}>停用</ActionButton>
          )}
          {rule.status === "DISABLED" && <ActionButton onClick={() => enableRuleNow(rule)}>启用</ActionButton>}
          {rule.status !== "PUBLISHED" && <ActionButton danger onClick={() => askDeleteRule(rule)}>删除</ActionButton>}
        </div>
      ),
    },
  ];

  const categoryColumns: Column<MedicalRuleCategory>[] = [
    {
      key: "category",
      title: "类型编号 / 名称",
      width: "200px",
      render: (category) => (
        <div className="whitespace-normal max-w-[200px]">
          <div className="text-xs text-slate-500">{category.code}</div>
          <div className="text-sm font-medium text-slate-800">{category.name}</div>
        </div>
      ),
    },
    {
      key: "definition",
      title: "类型定义",
      width: "280px",
      render: (category) => (
        <div className="whitespace-normal max-w-[280px] text-sm text-slate-600 leading-5" title={category.definition}>
          {summarize(category.definition, 80)}
        </div>
      ),
    },
    {
      key: "method",
      title: "共用分析方法",
      width: "280px",
      render: (category) => (
        <div className="whitespace-normal max-w-[280px] text-sm text-slate-600 leading-5 line-clamp-2" title={category.sharedAnalysisMethod}>
          {summarize(category.sharedAnalysisMethod, 80)}
        </div>
      ),
    },
    {
      key: "count",
      title: "规则数量",
      width: "100px",
      render: (category) => <span className="text-sm text-slate-700">{countRulesByCategory(rules, category.id)} 条</span>,
    },
    {
      key: "status",
      title: "状态",
      width: "150px",
      render: (category) => <LifecycleBadge status={category.status} pending={Boolean(category.draftRevision)} />,
    },
    {
      key: "actions",
      title: "操作",
      width: "180px",
      fixed: "right",
      render: (category) => (
        <div className="flex items-center gap-3">
          <ActionButton onClick={() => setDetail({ kind: "category", categoryId: category.id })}>查看</ActionButton>
          {category.status === "DRAFT" && <ActionButton onClick={() => openCategoryForm("edit", category)}>编辑</ActionButton>}
          {category.status === "DRAFT" && <ActionButton onClick={() => askPublishCategory(category)}>发布</ActionButton>}
          {category.status === "PUBLISHED" && <ActionButton onClick={() => openCategoryForm("revise", category)}>修订</ActionButton>}
          {category.status === "PUBLISHED" && (
            <ActionButton onClick={() => setConfirm({ kind: "disable-category", categoryId: category.id, name: category.name })}>停用</ActionButton>
          )}
          {category.status === "DISABLED" && <ActionButton onClick={() => enableCategoryNow(category)}>启用</ActionButton>}
          {category.status !== "PUBLISHED" && <ActionButton danger onClick={() => askDeleteCategory(category)}>删除</ActionButton>}
        </div>
      ),
    },
  ];

  const editingRule = form?.kind === "rule" && form.ruleId ? rules.find((rule) => rule.id === form.ruleId) : undefined;
  const editingCategory = form?.kind === "category" && form.categoryId ? categories.find((category) => category.id === form.categoryId) : undefined;
  const assignableCategories = listAssignableCategories(categories, editingRule?.categoryId);
  const detailRule = detail?.kind === "rule" ? rules.find((rule) => rule.id === detail.ruleId) : undefined;
  const detailCategory = detail?.kind === "category" ? categories.find((category) => category.id === detail.categoryId) : undefined;

  const formTitle = !form
    ? ""
    : form.kind === "rule"
      ? form.mode === "create" ? "新增规则" : form.mode === "edit" ? "编辑规则" : "修订规则"
      : form.mode === "create" ? "新增规则类型" : form.mode === "edit" ? "编辑规则类型" : "修订规则类型";

  const formBanner = form?.mode === "revise"
    ? form.kind === "rule"
      ? "保存只写入待发布修订，不会改动当前已生效内容。确认发布后才会覆盖生效内容并递增版本。"
      : "保存只写入待发布修订，不会改动当前已生效内容。确认发布后才会覆盖生效内容。"
    : "保存为草稿，不会生效。确认发布后才会正式生效。";

  const confirmCopy = (() => {
    if (!confirm) return { title: "", body: "", hint: "", action: "" };
    if (confirm.kind === "publish-form" || confirm.kind === "publish-rule" || confirm.kind === "publish-category") {
      const revising = confirm.kind === "publish-form" && form?.mode === "revise";
      const versionHint = revising && form?.kind === "rule" && editingRule?.version
        ? `发布后将覆盖当前生效内容，版本将从 ${editingRule.version} 递增。`
        : revising
          ? "发布后将覆盖当前生效内容。"
          : "发布后将正式生效。";
      return {
        title: confirm.kind === "publish-category" || (confirm.kind === "publish-form" && form?.kind === "category") ? "发布规则类型" : "发布规则",
        body: `确认发布${quoteName(confirm.name)}？`,
        hint: versionHint,
        action: "确认发布",
      };
    }
    if (confirm.kind === "disable-rule" || confirm.kind === "disable-category") {
      return {
        title: confirm.kind === "disable-rule" ? "停用规则" : "停用规则类型",
        body: `确认停用${quoteName(confirm.name)}？`,
        hint: confirm.kind === "disable-rule" ? "停用后不再用于新的审核分析。" : "停用后不能再用于新增或重新归类。已关联的规则会保留原类型。",
        action: "确认停用",
      };
    }
    return {
      title: confirm.kind === "delete-rule" ? "删除规则" : "删除规则类型",
      body: `确认删除${quoteName(confirm.name)}？`,
      hint: "删除后不可恢复。",
      action: "确认删除",
    };
  })();

  return (
    <div className="p-4 min-h-full flex flex-col gap-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-800">医保规则库</h1>
        <p className="mt-1 text-xs text-slate-500">维护标准规则与规则类型。草稿和已停用内容不生效，确认发布后才可用于审核分析。</p>
      </div>

      <section className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {[
          { label: "规则总数", value: stats.totalRules, unit: "条" },
          { label: "规则类型", value: stats.totalCategories, unit: "类" },
          { label: "已发布", value: stats.publishedRules, unit: "条" },
          { label: "草稿", value: stats.draftRules, unit: "条" },
        ].map((card) => (
          <div key={card.label} className="bg-white rounded-lg border border-slate-200 px-4 py-3">
            <div className="text-xs text-slate-500">{card.label}</div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-2xl font-semibold text-slate-800">{card.value}</span>
              <span className="text-xs text-slate-400">{card.unit}</span>
            </div>
          </div>
        ))}
      </section>

      <div className="flex items-center gap-6 border-b border-slate-200">
        <button
          type="button"
          className={cn("pb-2 text-sm border-b-2 -mb-px", tab === "rules" ? "border-blue-600 text-blue-700 font-medium" : "border-transparent text-slate-500 hover:text-slate-800")}
          onClick={() => setTab("rules")}
        >
          规则列表 <span className="text-xs">{rules.length}</span>
        </button>
        <button
          type="button"
          className={cn("pb-2 text-sm border-b-2 -mb-px", tab === "categories" ? "border-blue-600 text-blue-700 font-medium" : "border-transparent text-slate-500 hover:text-slate-800")}
          onClick={() => setTab("categories")}
        >
          规则类型 <span className="text-xs">{categories.length}</span>
        </button>
      </div>

      {tab === "rules" ? (
        <div className="flex items-start gap-4">
          <aside className="w-60 shrink-0 bg-white border border-slate-200 rounded-lg sticky top-0 overflow-hidden">
            <div className="px-3 py-2 text-xs font-medium text-slate-500 border-b border-slate-100">规则类型</div>
            <div className="p-2 space-y-1 max-h-[640px] overflow-y-auto">
              <button
                type="button"
                className={cn(
                  "w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md text-sm text-left",
                  selectedCategoryId === "ALL" ? "bg-blue-50 text-blue-700 font-medium" : "text-slate-600 hover:bg-slate-50",
                )}
                onClick={() => { setSelectedCategoryId("ALL"); setRulePage(1); }}
              >
                <span>全部规则</span>
                <span className={cn("text-xs", selectedCategoryId === "ALL" ? "text-blue-600" : "text-slate-400")}>{rules.length}</span>
              </button>
              {sortedCategories.map((category) => {
                const selected = selectedCategoryId === category.id;
                const count = countRulesByCategory(rules, category.id);
                return (
                  <button
                    key={category.id}
                    type="button"
                    className={cn(
                      "w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md text-sm text-left",
                      selected ? "bg-blue-50 text-blue-700 font-medium" : "text-slate-600 hover:bg-slate-50",
                    )}
                    onClick={() => { setSelectedCategoryId(category.id); setRulePage(1); }}
                  >
                    <span className="truncate">
                      {category.name}
                      {category.status !== "PUBLISHED" && (
                        <span className="ml-1 text-[11px] font-normal text-slate-400">{RULE_STATUS_LABEL[category.status]}</span>
                      )}
                    </span>
                    <span className={cn("text-xs shrink-0", selected ? "text-blue-600" : "text-slate-400")}>{count}</span>
                  </button>
                );
              })}
            </div>
          </aside>

          <section className="flex-1 min-w-0 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-wrap items-center gap-2">
              <SearchBox
                value={ruleKeywordInput}
                placeholder="搜索规则编号、名称或描述"
                onChange={applyRuleKeyword}
                onSearch={() => { setRuleKeyword(ruleKeywordInput); setRulePage(1); }}
              />
              <div className="w-36">
                <Select
                  size="md"
                  placeholder="全部状态"
                  allowClear
                  options={STATUS_OPTIONS}
                  value={ruleStatus}
                  onChange={(value) => {
                    const next = String(value);
                    setRuleStatus(isStatus(next) ? next : "");
                    setRulePage(1);
                  }}
                />
              </div>
              <Button type="button" variant="outline" onClick={() => { setRuleKeywordInput(""); setRuleKeyword(""); setRuleStatus(""); setRulePage(1); }}>
                重置
              </Button>
              <Button type="button" onClick={() => { setRuleKeyword(ruleKeywordInput); setRulePage(1); }}>查询</Button>
              <div className="flex-1" />
              <Button type="button" onClick={() => openRuleForm("create")}>
                <Plus className="w-4 h-4 mr-1" />
                新增规则
              </Button>
            </div>
            <Table columns={ruleColumns} data={ruleRows} rowKey={(rule) => rule.id} emptyText="暂无规则" className="border-0 rounded-none" />
            {filteredRules.length > 0 && (
              <div className="px-4 py-3 border-t border-slate-100">
                <Pagination current={ruleCurrent} total={filteredRules.length} pageSize={PAGE_SIZE} showTotal onChange={setRulePage} />
              </div>
            )}
          </section>
        </div>
      ) : (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center gap-2">
            <SearchBox
              value={categoryKeywordInput}
              placeholder="搜索类型编号或名称"
              onChange={applyCategoryKeyword}
              onSearch={() => { setCategoryKeyword(categoryKeywordInput); setCategoryPage(1); }}
            />
            <div className="w-36">
              <Select
                size="md"
                placeholder="全部状态"
                allowClear
                options={STATUS_OPTIONS}
                value={categoryStatus}
                onChange={(value) => {
                  const next = String(value);
                  setCategoryStatus(isStatus(next) ? next : "");
                  setCategoryPage(1);
                }}
              />
            </div>
            <Button type="button" variant="outline" onClick={() => { setCategoryKeywordInput(""); setCategoryKeyword(""); setCategoryStatus(""); setCategoryPage(1); }}>
              重置
            </Button>
            <Button type="button" onClick={() => { setCategoryKeyword(categoryKeywordInput); setCategoryPage(1); }}>查询</Button>
            <div className="flex-1" />
            <Button type="button" onClick={() => openCategoryForm("create")}>
              <Plus className="w-4 h-4 mr-1" />
              新增规则类型
            </Button>
          </div>
          <Table columns={categoryColumns} data={categoryRows} rowKey={(category) => category.id} emptyText="暂无规则类型" className="border-0 rounded-none" />
          {filteredCategories.length > 0 && (
            <div className="px-4 py-3 border-t border-slate-100">
              <Pagination current={categoryCurrent} total={filteredCategories.length} pageSize={PAGE_SIZE} showTotal onChange={setCategoryPage} />
            </div>
          )}
        </section>
      )}

      <Modal
        isOpen={Boolean(form)}
        onClose={() => setForm(null)}
        title={formTitle}
        width="max-w-2xl"
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setForm(null)}>取消</Button>
            <Button type="button" variant="outline" onClick={saveForm}>保存</Button>
            <Button type="button" onClick={requestFormPublish}>发布</Button>
          </>
        }
      >
        {form && (
          <div className="space-y-4">
            <div className="rounded-md border border-blue-100 bg-blue-50 px-3 py-2 text-sm text-blue-700">{formBanner}</div>
            {form.errors.form && <div className="text-sm text-red-600">{form.errors.form}</div>}
            {form.kind === "rule" ? (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <ReadonlyField label="规则编号" value={editingRule?.code || "保存后自动生成"} />
                  <ReadonlyField label="版本" value={editingRule?.version || "发布后生成"} />
                </div>
                <FormField label="规则名称" required error={form.errors.name} counter={`${textLength(form.values.name)}/${RULE_NAME_MAX}`} counterOver={textLength(form.values.name) > RULE_NAME_MAX}>
                  <input
                    autoFocus
                    value={form.values.name}
                    onChange={(event) => setForm({ ...form, values: { ...form.values, name: event.target.value }, errors: { ...form.errors, name: undefined } })}
                    className={cn(fieldClass, "h-9")}
                    placeholder="请输入规则名称"
                  />
                </FormField>
                <FormField label="所属规则类型" required error={form.errors.categoryId}>
                  <Select
                    placeholder="请选择已发布的规则类型"
                    options={assignableCategories.map((category) => ({
                      value: category.id,
                      label: category.status === "DISABLED" ? `${category.name}（已停用，仅保留）` : category.name,
                    }))}
                    value={form.values.categoryId}
                    onChange={(value) => setForm({ ...form, values: { ...form.values, categoryId: String(value) }, errors: { ...form.errors, categoryId: undefined } })}
                  />
                </FormField>
                <FormField label="规则描述" required error={form.errors.description} counter={`${textLength(form.values.description)}/${RULE_DESCRIPTION_MAX}`} counterOver={textLength(form.values.description) > RULE_DESCRIPTION_MAX}>
                  <textarea
                    value={form.values.description}
                    onChange={(event) => setForm({ ...form, values: { ...form.values, description: event.target.value }, errors: { ...form.errors, description: undefined } })}
                    className={cn(fieldClass, "py-2 min-h-24 resize-y")}
                    placeholder="说明这条规则在查什么"
                  />
                </FormField>
                <FormField label="分析方法／主要核验点" required error={form.errors.analysisMethod} counter={`${textLength(form.values.analysisMethod)}/${RULE_METHOD_MAX}`} counterOver={textLength(form.values.analysisMethod) > RULE_METHOD_MAX}>
                  <textarea
                    value={form.values.analysisMethod}
                    onChange={(event) => setForm({ ...form, values: { ...form.values, analysisMethod: event.target.value }, errors: { ...form.errors, analysisMethod: undefined } })}
                    className={cn(fieldClass, "py-2 min-h-32 resize-y")}
                    placeholder="建议按步骤填写核验要点"
                  />
                </FormField>
              </>
            ) : (
              <>
                <ReadonlyField label="类型编号" value={editingCategory?.code || "保存后自动生成"} />
                <FormField label="类型名称" required error={form.errors.name} counter={`${textLength(form.values.name)}/${CATEGORY_NAME_MAX}`} counterOver={textLength(form.values.name) > CATEGORY_NAME_MAX}>
                  <input
                    autoFocus
                    value={form.values.name}
                    onChange={(event) => setForm({ ...form, values: { ...form.values, name: event.target.value }, errors: { ...form.errors, name: undefined } })}
                    className={cn(fieldClass, "h-9")}
                    placeholder="请输入类型名称"
                  />
                </FormField>
                <FormField label="类型定义" required error={form.errors.definition} counter={`${textLength(form.values.definition)}/${CATEGORY_DEFINITION_MAX}`} counterOver={textLength(form.values.definition) > CATEGORY_DEFINITION_MAX}>
                  <textarea
                    value={form.values.definition}
                    onChange={(event) => setForm({ ...form, values: { ...form.values, definition: event.target.value }, errors: { ...form.errors, definition: undefined } })}
                    className={cn(fieldClass, "py-2 min-h-24 resize-y")}
                    placeholder="说明这一类规则解决什么问题"
                  />
                </FormField>
                <FormField label="共用分析方法" required error={form.errors.sharedAnalysisMethod} counter={`${textLength(form.values.sharedAnalysisMethod)}/${CATEGORY_METHOD_MAX}`} counterOver={textLength(form.values.sharedAnalysisMethod) > CATEGORY_METHOD_MAX}>
                  <textarea
                    value={form.values.sharedAnalysisMethod}
                    onChange={(event) => setForm({ ...form, values: { ...form.values, sharedAnalysisMethod: event.target.value }, errors: { ...form.errors, sharedAnalysisMethod: undefined } })}
                    className={cn(fieldClass, "py-2 min-h-32 resize-y")}
                    placeholder="建议按步骤填写这类规则的共用核验方法"
                  />
                </FormField>
              </>
            )}
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        title={confirmCopy.title}
        width="max-w-md"
        zIndex="z-[130]"
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setConfirm(null)}>取消</Button>
            <Button type="button" variant={confirm?.kind.startsWith("delete") ? "danger" : "primary"} onClick={runConfirm}>
              {confirmCopy.action}
            </Button>
          </>
        }
      >
        <div className="space-y-2">
          <p className="text-sm text-slate-800 break-words">{confirmCopy.body}</p>
          <p className="text-xs text-slate-500">{confirmCopy.hint}</p>
        </div>
      </Modal>

      <Drawer
        isOpen={Boolean(detailRule || detailCategory)}
        onClose={() => setDetail(null)}
        title={detailRule ? "规则详情" : "规则类型详情"}
        size="lg"
      >
        {detailRule && (
          <div className="p-6 space-y-5">
            {detailRule.draftRevision && (
              <div className="rounded-md border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-orange-700">
                存在待发布修订草稿。当前生效内容仍是已发布版本，确认发布后才会替换并递增版本。
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              <MetaItem label="规则编号">{detailRule.code}</MetaItem>
              <MetaItem label="版本">{detailRule.version || "—"}</MetaItem>
              <MetaItem label="状态"><LifecycleBadge status={detailRule.status} pending={Boolean(detailRule.draftRevision)} /></MetaItem>
              <MetaItem label="所属规则类型">
                <button type="button" className="text-blue-600 hover:underline" onClick={() => setDetail({ kind: "category", categoryId: detailRule.categoryId })}>
                  {categoryName(detailRule.categoryId)}
                </button>
              </MetaItem>
              <MetaItem label="更新时间">{formatRuleDateTime(detailRule.updatedAt)}</MetaItem>
              <MetaItem label="发布时间">{formatRuleDateTime(detailRule.publishedAt)}</MetaItem>
              {detailRule.disabledAt && <MetaItem label="停用时间">{formatRuleDateTime(detailRule.disabledAt)}</MetaItem>}
            </div>
            <MetaItem label="规则名称">{detailRule.name}</MetaItem>
            <MetaItem label="规则描述">
              <p className="whitespace-pre-wrap leading-6">{detailRule.description}</p>
            </MetaItem>
            <MetaItem label="分析方法／主要核验点">
              <p className="whitespace-pre-wrap leading-6">{detailRule.analysisMethod}</p>
            </MetaItem>
            {detailRule.draftRevision && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="text-sm font-medium text-slate-800">待发布修订（未生效）</div>
                <MetaItem label="规则名称">{detailRule.draftRevision.name}</MetaItem>
                <MetaItem label="所属规则类型">{categoryName(detailRule.draftRevision.categoryId)}</MetaItem>
                <MetaItem label="规则描述"><p className="whitespace-pre-wrap leading-6">{detailRule.draftRevision.description}</p></MetaItem>
                <MetaItem label="分析方法／主要核验点"><p className="whitespace-pre-wrap leading-6">{detailRule.draftRevision.analysisMethod}</p></MetaItem>
              </div>
            )}
          </div>
        )}
        {detailCategory && (
          <div className="p-6 space-y-5">
            {detailCategory.draftRevision && (
              <div className="rounded-md border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-orange-700">
                存在待发布修订草稿。当前生效内容仍是已发布版本。
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              <MetaItem label="类型编号">{detailCategory.code}</MetaItem>
              <MetaItem label="状态"><LifecycleBadge status={detailCategory.status} pending={Boolean(detailCategory.draftRevision)} /></MetaItem>
              <MetaItem label="关联规则">{countRulesByCategory(rules, detailCategory.id)} 条</MetaItem>
              <MetaItem label="更新时间">{formatRuleDateTime(detailCategory.updatedAt)}</MetaItem>
              <MetaItem label="发布时间">{formatRuleDateTime(detailCategory.publishedAt)}</MetaItem>
              {detailCategory.disabledAt && <MetaItem label="停用时间">{formatRuleDateTime(detailCategory.disabledAt)}</MetaItem>}
            </div>
            <MetaItem label="类型名称">{detailCategory.name}</MetaItem>
            <MetaItem label="类型定义"><p className="whitespace-pre-wrap leading-6">{detailCategory.definition}</p></MetaItem>
            <MetaItem label="共用分析方法"><p className="whitespace-pre-wrap leading-6">{detailCategory.sharedAnalysisMethod}</p></MetaItem>
            {detailCategory.draftRevision && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="text-sm font-medium text-slate-800">待发布修订（未生效）</div>
                <MetaItem label="类型名称">{detailCategory.draftRevision.name}</MetaItem>
                <MetaItem label="类型定义"><p className="whitespace-pre-wrap leading-6">{detailCategory.draftRevision.definition}</p></MetaItem>
                <MetaItem label="共用分析方法"><p className="whitespace-pre-wrap leading-6">{detailCategory.draftRevision.sharedAnalysisMethod}</p></MetaItem>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
