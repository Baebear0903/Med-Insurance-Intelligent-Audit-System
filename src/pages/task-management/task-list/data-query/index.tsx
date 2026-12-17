import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Search,
  Download,
  RefreshCw,
  Settings,
  Filter,
  ChevronDown,
  Upload,
  FileText,
  AlertTriangle,
  FileSpreadsheet,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { Button } from "@/src/components/ui/Button";
import { Table } from "@/src/components/ui/Table";
import { Badge } from "@/src/components/ui/Badge";
import { Pagination } from "@/src/components/ui/Pagination";
import { toast } from "@/src/components/ui/Toast";
import { Modal } from "@/src/components/ui/Modal";
import { Drawer } from "@/src/components/ui/Drawer";
import { Select } from "@/src/components/ui/Select";
import { cn } from "@/src/lib/utils";
import {
  mockApi,
  Task,
  ReviewTemplate,
  TemplateField,
} from "@/src/lib/mockData";
import { detailStatusLabel, isManagementRole, workflowStatusLabel } from "@/src/lib/constants";
import { downloadZipWithExcel } from "@/src/lib/exportUtils";
import { ColumnSettingsModal, ColumnItem } from "@/src/components/ColumnSettingsModal";
import { AiDrawerActions, AiSplitBody, hasAiPanelContent } from "@/src/components/AiAnalysisPanel";
import { canTriggerSingleAiFill } from "@/src/lib/aiAnalysisMock";
import { useUser } from "@/src/lib/userContext";
import { useTaskParsing, isTaskRematching, setTaskParsing, incrementTaskRefreshClickCount } from "@/src/lib/taskParsingStore";

// Mock data generator no longer used, removed
const MOCK_USERS = [
  {
    id: "U001",
    name: "张三",
    identity: "医保秘书",
    departments: [
      { id: "TH_001", name: "心血管内科" }
    ]
  },
  {
    id: "U002",
    name: "李四",
    identity: "医保秘书",
    departments: [
      { id: "TH_002", name: "神经外科" },
      { id: "TH_003", name: "普通外科" }
    ]
  },
  {
    id: "U003",
    name: "王五",
    identity: "医保秘书",
    departments: [
      { id: "TD_001", name: "呼吸内科" }
    ]
  }
];

function flattenDetailRow(rec: any) {
  return {
    ...rec.data,
    id: rec.id,
    fillStatus: rec.fillStatus,
    auditStatus: rec.auditStatus,
    doNotIssue: rec.doNotIssue,
    aiResult: rec.aiResult,
    isAiFilled: rec.isAiFilled,
    manuallyEdited: rec.manuallyEdited,
    aiAnalysis: rec.aiAnalysis,
    evidence: rec.evidence,
    data: rec.data,
  };
}

export default function DataQuery() {
  const { role } = useUser();
  const { isParsing } = useTaskParsing();
  const [searchParams] = useSearchParams();
  const id = searchParams.get("id");
  const [task, setTask] = useState<Task | null>(null);
  const [template, setTemplate] = useState<ReviewTemplate | null>(null);
  const [data, setData] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedRecord, setSelectedRecord] = useState<any>(null);
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [aiFilling, setAiFilling] = useState(false);
  const openRecordIdRef = useRef<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [searchValues, setSearchValues] = useState<Record<string, string>>({});
  const [appliedSearch, setAppliedSearch] = useState<Record<string, string>>({});
  const pageSize = 20;
  const [isSwitchDeptOpen, setIsSwitchDeptOpen] = useState(false);
  const [selectedDept, setSelectedDept] = useState("内科");
  const [switchMode, setSwitchMode] = useState<"ORDER_DEPT" | "EXECUTE_DEPT" | "MANUAL">("ORDER_DEPT");
  const [confirmEmptyInfo, setConfirmEmptyInfo] = useState<{
    isOpen: boolean;
    emptyCount: number;
    totalCount: number;
    emptyRecords: any[];
    modeText: string;
  } | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefreshPage = () => {
    if (!task) return;
    const wasRematching = isTaskRematching(task.id);
    setIsRefreshing(true);
    setTimeout(() => {
      setIsRefreshing(false);
      const latestTask = mockApi.getTaskById(task.id);
      if (!latestTask || (wasRematching && latestTask.status === "END")) {
        fetchTaskData();
        return;
      }
      if (wasRematching) {
        if (!isTaskRematching(task.id)) {
          fetchTaskData();
          return;
        }
        const result = mockApi.completeVisitRematch(task.id);
        if (result.ok) toast("重新匹配就诊完成", "success");
        fetchTaskData();
        return;
      }
      if (isTaskRematching(task.id)) return;
      const nextCount = incrementTaskRefreshClickCount(task.id);
      if (nextCount >= 3) {
        setTaskParsing(task.id, false);
        toast("数据解析校验已完成，最新数据已更新", "success");
        fetchTaskData();
      } else {
        toast("后台数据正在解析校验中，请稍候...", "info");
      }
    }, 400);
  };

  const handleDownload = async (type: "部分数据" | "所有数据") => {
    if (!task || !template) return;
    toast("正在准备打包数据...", "info");

    const allRecords = mockApi.getTaskDetailRecords(task.id);
    let targetRecords = allRecords;

    if (type === "部分数据") {
      targetRecords = allRecords.filter((r: any) => selectedIds.includes(r.id));
      if (targetRecords.length === 0) {
        toast("没有勾选任何数据！", "error");
        return;
      }
    }

    // 拼装表头
    const headers = [
      "序号",
      "填报状态",
      "审核状态",
      ...template.fields.map(f => f.displayName || f.comment || f.name)
    ];

    // 拼装数据行
    const rows = targetRecords.map((r: any, idx: number) => {
      const getAuditStatusLabel = (ast: number) => detailStatusLabel(ast);

      const baseCols = [
        String(idx + 1),
        detailStatusLabel(Number(r.fillStatus)),
        getAuditStatusLabel(r.auditStatus)
      ];

      const templateCols = template.fields.map(f => {
        const val = r.data[f.name];
        return val === undefined || val === null ? "" : String(val);
      });

      return [...baseCols, ...templateCols];
    });

    // 收集附件列表
    const attachments: { name: string; recordInfo?: string; folderName?: string }[] = [];
    targetRecords.forEach((r: any) => {
      const fileString = r.data.APPEAL_ATTACHMENT;
      if (fileString) {
        const patientName = r.data.PATIENT_NAME || "未名";
        const disDate = r.data.DISCHARGE_DATE || r.data.ADMIT_DATE || "无出院日";
        const projName = r.data.PROJECT_NAME || "未提项目";
        const folderName = `${patientName}_${disDate}_${projName}`;
        attachments.push({
          name: fileString,
          recordInfo: `患者姓名：${patientName}，出院时间：${disDate}`,
          folderName
        });
      }
    });

    try {
      const zipName = `${task.name}_${type === "部分数据" ? "部分" : "全部"}数据导出.zip`;
      const excelName = `${task.name}_明细表.xlsx`;
      await downloadZipWithExcel(zipName, excelName, headers, rows, attachments);
      toast("导出打包成功！开始下载...", "success");
    } catch (e) {
      toast("导出过程发生错误，请重试", "error");
      console.error(e);
    }
  };

  const handleOpenSwitchDeptModal = () => {
    if (selectedIds.length === 0) {
      toast("请先勾选记录", "warning");
      return;
    }
    if (task?.status === "END") {
      toast("任务已结束，不能切换科室", "error");
      return;
    }
    const blocked = data.filter((record) => selectedIds.includes(record.id) && (record.fillStatus === 3 || record.fillStatus === 4));
    if (blocked.length > 0) {
      toast(`已选 ${blocked.length} 条为审核通过或审核变更，不能切换科室`, "error");
      return;
    }
    setSwitchMode("ORDER_DEPT");
    setSelectedDept("内科");
    setIsSwitchDeptOpen(true);
  };

  const selectedRecords = useMemo(() => {
    return data.filter((d) => selectedIds.includes(d.id));
  }, [data, selectedIds]);

  const isSingle = selectedRecords.length === 1;
  const singleRecord = isSingle ? selectedRecords[0] : null;

  const availableDepts = useMemo(() => {
    const list = ["内科", "外科", "医保办"];
    data.forEach((d) => {
      if (d.DISPATCH_DEPT && !list.includes(d.DISPATCH_DEPT)) list.push(d.DISPATCH_DEPT);
      if (d.ORDER_DEPT && !list.includes(d.ORDER_DEPT)) list.push(d.ORDER_DEPT);
      if (d.EXECUTE_DEPT && !list.includes(d.EXECUTE_DEPT)) list.push(d.EXECUTE_DEPT);
    });
    return list;
  }, [data]);

  const resolveSwitchTarget = (record: any) => {
    let targetDept = "";
    if (switchMode === "ORDER_DEPT") {
      targetDept = (record.data?.ORDER_DEPT || record.data?.开单科室 || record.data?.ORDER_DEPT_NAME || "").trim();
      if (!targetDept) {
        const inState = data.find((item) => item.id === record.id);
        targetDept = (inState?.ORDER_DEPT || inState?.开单科室 || "").trim();
      }
    } else if (switchMode === "EXECUTE_DEPT") {
      targetDept = (record.data?.EXECUTE_DEPT || record.data?.EXEC_DEPT || record.data?.执行科室 || record.data?.EXEC_DEPT_NAME || "").trim();
      if (!targetDept) {
        const inState = data.find((item) => item.id === record.id);
        targetDept = (inState?.EXECUTE_DEPT || inState?.执行科室 || "").trim();
      }
    } else {
      targetDept = selectedDept.trim();
    }
    return targetDept;
  };

  const executeSwitchDept = () => {
    if (!task) return;
    const records = mockApi.getTaskDetailRecords(task.id);
    const updates = records
      .filter((record: any) => selectedIds.includes(record.id))
      .map((record: any) => ({ id: record.id, department: resolveSwitchTarget(record) }));
    const updatedCount = updates.filter((item) => item.department).length;
    const clearedCount = updates.length - updatedCount;
    const switched = mockApi.switchTaskDetailDepartments(task.id, updates);
    if (!switched.ok) {
      toast(switched.reason || "切换科室失败", "error");
      return;
    }
    const modeText = switchMode === "ORDER_DEPT" ? "开单科室" : (switchMode === "EXECUTE_DEPT" ? "执行科室" : selectedDept);

    if (clearedCount > 0 && updatedCount > 0) {
      toast(`已完成切换：${updatedCount} 条记录切换为对应科室，${clearedCount} 条记录因对应【${modeText}】为空已置空`, "success");
    } else if (clearedCount > 0) {
      toast(`已完成切换：${clearedCount} 条记录因对应【${modeText}】为空，下发科室已置空`, "warning");
    } else {
      toast(`已成功按「${modeText}」切换 ${updatedCount} 条记录的下发科室`, "success");
    }

    setConfirmEmptyInfo(null);
    setIsSwitchDeptOpen(false);
    fetchTaskData();
  };

  const handleConfirmSwitchDept = () => {
    if (!task) return;
    if (selectedIds.length === 0) {
      toast("请先勾选记录", "warning");
      return;
    }

    if (switchMode === "MANUAL") {
      executeSwitchDept();
      return;
    }

    const records = mockApi.getTaskDetailRecords(task.id);
    const selectedTaskRecords = records.filter((r: any) => selectedIds.includes(r.id));

    // 检查按照开单或执行科室切换后，哪些记录的目标科室为空
    const emptyRecords: any[] = [];
    selectedTaskRecords.forEach((r: any) => {
      let targetDept = "";
      if (switchMode === "ORDER_DEPT") {
        targetDept = (r.data.ORDER_DEPT || r.data.开单科室 || r.data.ORDER_DEPT_NAME || "").trim();
        if (!targetDept) {
          const inState = data.find((d) => d.id === r.id);
          targetDept = (inState?.ORDER_DEPT || inState?.开单科室 || "").trim();
        }
      } else if (switchMode === "EXECUTE_DEPT") {
        targetDept = (r.data.EXECUTE_DEPT || r.data.EXEC_DEPT || r.data.执行科室 || r.data.EXEC_DEPT_NAME || "").trim();
        if (!targetDept) {
          const inState = data.find((d) => d.id === r.id);
          targetDept = (inState?.EXECUTE_DEPT || inState?.执行科室 || "").trim();
        }
      }

      if (!targetDept) {
        const inState = data.find((d) => d.id === r.id);
        const patientName = inState?.PATIENT_NAME || r.data?.PATIENT_NAME || inState?.["患者姓名"] || r.data?.["患者姓名"] || inState?.["参保人"] || r.data?.["参保人"] || "未命名患者";
        const hospitalNo = inState?.HOSPITAL_NO || r.data?.HOSPITAL_NO || inState?.["住院号/门诊号"] || r.data?.["住院号/门诊号"] || inState?.["住院号"] || r.data?.["住院号"] || inState?.["门诊号"] || r.data?.["门诊号"] || inState?.VISIT_NO || r.data?.VISIT_NO || inState?.DOCUMENT_NO || r.data?.DOCUMENT_NO || "-";
        emptyRecords.push({
          id: r.id,
          patientName,
          hospitalNo,
          docNo: inState?.DOCUMENT_NO || r.data?.DOCUMENT_NO || r.id,
        });
      }
    });

    if (emptyRecords.length > 0) {
      setConfirmEmptyInfo({
        isOpen: true,
        emptyCount: emptyRecords.length,
        totalCount: selectedTaskRecords.length,
        emptyRecords,
        modeText: switchMode === "ORDER_DEPT" ? "开单科室" : "执行科室",
      });
      return;
    }

    // 没有为空的情况，直接执行切换
    executeSwitchDept();
  };

  const isAllDoNotIssue = selectedIds.length > 0 && selectedIds.every(id => {
    const record = data.find(d => d.id === id);
    return record?.doNotIssue;
  });

  const handleToggleDoNotIssue = () => {
    if (selectedIds.length === 0) return;
    if (task?.status === "END") {
      toast("任务已结束，不能修改下发标记", "error");
      return;
    }
    const result = mockApi.toggleDoNotIssue(task!.id, selectedIds, !isAllDoNotIssue);
    if (!result.ok) {
      toast(result.reason || "操作失败", "error");
      return;
    }
    toast(isAllDoNotIssue ? "已恢复下发" : "已标记不下发", "success");
    fetchTaskData();
    setSelectedIds([]);
  };

  const fetchTaskData = () => {
    const allTasks = mockApi.getTasks(1, 1000).data;
    const t = id ? allTasks.find((t) => t.id === id) : allTasks[0];
    if (!t) {
      setTask(null);
      setTemplate(null);
      setData([]);
      return;
    }
    if (t) {
      setTask(t);
      const allTemplates = mockApi.getTemplates();
      const tpl =
        allTemplates.find((tpl) => tpl.id === t.templateId) || allTemplates[0];
      if (tpl && !template) {
        setTemplate(tpl);
      }
      const details = mockApi.getTaskDetailRecords(t.id);
      const tableData = details.map((rec: any) => flattenDetailRow(rec));
      tableData.sort((a: any, b: any) => {
        if (a.doNotIssue && !b.doNotIssue) return 1;
        if (!a.doNotIssue && b.doNotIssue) return -1;
        return 0;
      });
      setData(tableData);
    }
  };

  const [isColumnSettingsOpen, setIsColumnSettingsOpen] = useState(false);
  const [hiddenColumns, setHiddenColumns] = useState<string[]>([]);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);

  const [isChangeDispatchModalOpen, setIsChangeDispatchModalOpen] = useState(false);
  const [changeDispatchData, setChangeDispatchData] = useState<{ targetUserId?: string; targetUserName?: string; targetName?: string; targetCode?: string }>({});
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [showDeptDropdown, setShowDeptDropdown] = useState(false);
  
  const userDropdownRef = useRef<HTMLDivElement>(null);
  const deptDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (userDropdownRef.current && !userDropdownRef.current.contains(event.target as Node)) {
        setShowUserDropdown(false);
      }
      if (deptDropdownRef.current && !deptDropdownRef.current.contains(event.target as Node)) {
        setShowDeptDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleImport = () => {
    if (task?.status === "END") {
      toast("任务已结束，不能导入更新", "error");
      return;
    }
    const terminalCount = data.filter((record) => record.fillStatus === 3 || record.fillStatus === 4).length;
    if (terminalCount > 0) {
      toast(`导入更新将跳过 ${terminalCount} 条审核通过或审核变更明细`, "warning");
    }
    const targetFile = importFile || new File(["demo-content"], `${task?.name || "疑点明细"}_数据导入更新表.xlsx`, {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });
    if (targetFile.size > 20 * 1024 * 1024) {
      toast("单个文件不超过 20MB", "error");
      return;
    }
    setIsImportModalOpen(false);
    setImportFile(null);
    if (task) {
      setTaskParsing(task.id, true);
    }
    toast("当前数据解析中，请稍候", "warning");
  };

  useEffect(() => {
    fetchTaskData();
    const handleUpdate = () => {
      fetchTaskData();
    };
    window.addEventListener("task_updated", handleUpdate);
    window.addEventListener("storage", handleUpdate);
    const refreshProgress = window.setInterval(handleUpdate, 1000);
    return () => {
      window.removeEventListener("task_updated", handleUpdate);
      window.removeEventListener("storage", handleUpdate);
      window.clearInterval(refreshProgress);
    };
  }, [id]);

  const handleSingleAiFill = async () => {
    if (!task || !selectedRecord || aiFilling) return;
    if (!canTriggerSingleAiFill(role, task.status)) return;
    const recordId = selectedRecord.id;
    openRecordIdRef.current = recordId;
    setAiPanelOpen(true);
    setAiFilling(true);
    await new Promise((resolve) => setTimeout(resolve, 650));
    const result = mockApi.runSingleAiFill(task.id, recordId);
    if (openRecordIdRef.current !== recordId) return;
    setAiFilling(false);
    if (!result.ok || !result.record) {
      toast(result.reason || "AI 填报失败", "error");
      return;
    }
    setSelectedRecord(flattenDetailRow(result.record));
    toast(result.record.aiAnalysis?.status === "error" ? "AI 分析失败，可再次点击 AI 填报重试" : "AI 填报完成", result.record.aiAnalysis?.status === "error" ? "error" : "success");
  };

  const handleRestartAIFill = () => {
    if (task) {
      const result = mockApi.startAIFill(task.id, true);
      toast(result.ok ? "正在重新 AI 填报..." : result.reason || "启动失败", result.ok ? "success" : "error");
      fetchTaskData();
    }
  };

  const handleAbortAIFill = () => {
    if (task) {
      toast("已暂停AI填报", "success");
      mockApi.abortAIFill(task.id);
      fetchTaskData();
    }
  };

  const handleContinueAIFill = () => {
    if (task) {
      const result = mockApi.startAIFill(task.id, false);
      toast(result.ok ? "继续 AI 填报..." : result.reason || "启动失败", result.ok ? "success" : "error");
      fetchTaskData();
    }
  };

  if (!task || !template)
    return <div className="p-6">加载中或任务未找到...</div>;

  const queryFields = template.fields.filter((f) => f.isQueryable && (isManagementRole(role) || !f.adminVisible));

  const aiProgress = mockApi.getAIFillProgress(task.id);
  const aiProgressCount = aiProgress.completed;
  const aiTotalCount = aiProgress.total;
  const aiPercent = aiTotalCount ? Math.round(aiProgressCount / aiTotalCount * 100) : 100;
  const isAIFillingActive = aiProgress.active;
  const isAIPaused = !isAIFillingActive && aiProgressCount < aiTotalCount;
  const showAiProgress = template.templateType === "医保审核反馈" && aiProgress.visible;

  const configurableColumns: ColumnItem[] = template.fields
    .filter(f => f.isShow !== false && (isManagementRole(role) || !f.adminVisible))
    .map(f => ({
      key: f.name,
      title: f.displayName || f.comment || f.name,
      visible: !hiddenColumns.includes(f.name)
    }));

  const handleSaveColumns = (newCols: ColumnItem[]) => {
    const newHidden = newCols.filter(c => !c.visible).map(c => c.key);
    setHiddenColumns(newHidden);
    setIsColumnSettingsOpen(false);
  };

  const renderSearchInput = (field: TemplateField) => {
    const isAppealField = 
      field.name === "IS_APPEAL" || 
      field.mappedStandardField === "IS_APPEAL" || 
      (field.comment && field.comment.includes("申诉")) || 
      (field.displayName && field.displayName.includes("申诉"));

    if (isAppealField) {
      return (
        <div className="w-36">
          <Select
            size="sm"
            value={searchValues[field.name] || ""}
            onChange={(val) => setSearchValues(prev => ({ ...prev, [field.name]: String(val || "") }))}
            options={[
              { label: "全部", value: "" },
              { label: "申诉", value: "申诉" },
              { label: "不申诉", value: "不申诉" },
              { label: "空白", value: "空白" }
            ]}
            placeholder="请选择"
          />
        </div>
      );
    }

    const isSpecialSelect = [
      "PATIENT_NAME",
      "PROJECT_NAME",
      "RULE_NAME",
      "DISPATCH_DEPT",
      "ORDER_DEPT",
      "EXECUTE_DEPT",
      "DOCTOR",
      "MEDICAL_MODE",
    ].includes(field.name);

    if (isSpecialSelect || field.name === "STATUS") {
      return (
        <input
          type="text"
          className="h-8 border border-slate-300 rounded px-2 text-sm min-w-[120px] max-w-[160px] bg-white"
          placeholder="请输入"
          value={searchValues[field.name] || ""}
          onChange={(e) => setSearchValues(prev => ({ ...prev, [field.name]: e.target.value }))}
        />
      );
    }
    return (
      <input
        type="text"
        className="h-8 border border-slate-300 rounded px-2 text-sm min-w-[120px] max-w-[160px]"
        placeholder="请输入"
        value={searchValues[field.name] || ""}
        onChange={(e) => setSearchValues(prev => ({ ...prev, [field.name]: e.target.value }))}
      />
    );
  };

  const columns = [
    {
      key: "checkbox",
      fixed: "left" as const,
      title: (
        <input
          type="checkbox"
          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
          checked={
            data.length > 0 &&
            selectedIds.length === Math.min(pageSize, data.length)
          }
          onChange={(e) => {
            const currentIds = data
              .slice((page - 1) * pageSize, page * pageSize)
              .map((d) => d.id);
            if (e.target.checked) setSelectedIds(currentIds);
            else setSelectedIds([]);
          }}
        />
      ),
      width: "50px",
      render: (r: any) => (
        <input
          type="checkbox"
          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
          checked={selectedIds.includes(r.id)}
          onChange={() => {
            setSelectedIds((prev) =>
              prev.includes(r.id)
                ? prev.filter((i) => i !== r.id)
                : [...prev, r.id],
            );
          }}
        />
      ),
    },
    ...template.fields.filter(f => f.isShow !== false && (isManagementRole(role) || !f.adminVisible) && !hiddenColumns.includes(f.name)).map((f) => ({
      key: f.name,
      title: f.displayName || f.comment || f.name,
      width: "15%",
      render: (r: any) => {
        const val = r[f.name];
        if (f.name === "VIOLATION_AMOUNT")
          return val ? `¥${Number(val).toFixed(2)}` : "-";
        if (f.name === "APPEAL_ATTACHMENT") {
          return val ? (
            <span className="text-blue-600 hover:underline cursor-pointer">
              {val}
            </span>
          ) : (
            "-"
          );
        }
        return (
          <div className="truncate max-w-[150px]" title={val}>
            {val || "-"}
          </div>
        );
      },
    })),
    {
      key: "actions",
      title: "操作",
      fixed: "right" as const,
      width: "90px",
      render: (r: any) => (
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={(e) => {
            e.stopPropagation();
            openRecordIdRef.current = r.id;
            setAiFilling(false);
            setAiPanelOpen(hasAiPanelContent(r.aiAnalysis));
            setSelectedRecord(r);
          }}
          className="text-blue-600 hover:text-blue-700 font-medium px-2"
        >
          查看详情
        </Button>
      )
    }
  ];

  const filteredData = data.filter((item) => {
    return Object.entries(appliedSearch).every(([key, val]) => {
      if (!val) return true;
      const strVal = String(val).trim();
      const rawVal = item[key] !== undefined ? String(item[key]).trim() : (item.data?.[key] !== undefined ? String(item.data[key]).trim() : "");
      if (key === "IS_APPEAL" || key.includes("APPEAL") || key.includes("申诉")) {
        if (strVal === "空白") {
          return !rawVal || rawVal === "-" || rawVal === "未填报";
        }
        return rawVal === strVal;
      }
      return rawVal.toLowerCase().includes(strVal.toLowerCase());
    });
  });

  const currentData = filteredData.slice((page - 1) * pageSize, page * pageSize);

  if (task && isParsing(task.id)) {
    return (
      <div className="p-5 flex flex-col h-full bg-slate-50/50">
        <div className="bg-white rounded-lg shadow-sm border border-slate-200 flex flex-col h-full p-5">
          <div className="flex items-center justify-between mb-4 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-bold text-slate-800">数据查询</h1>
              <span className="text-slate-400">/</span>
              <h2 className="text-base text-slate-700 font-medium">{task.name}</h2>
            </div>
            <Link to="/task-management/task-list/index">
              <Button variant="outline" size="sm">
                返回列表
              </Button>
            </Link>
          </div>

          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center max-w-lg mx-auto">
            <div className="w-16 h-16 bg-amber-50 text-amber-500 rounded-full flex items-center justify-center mb-5 border border-amber-200 shadow-sm animate-pulse">
              <RefreshCw className="w-8 h-8 animate-spin text-amber-600" />
            </div>
            <h2 className="text-xl font-bold text-slate-800 mb-2">{isTaskRematching(task.id) ? "当前任务重新匹配就诊中，请稍候" : "当前数据解析更新中，请稍候"}</h2>
            <p className="text-slate-500 text-sm mb-6 leading-relaxed">
              任务【{task.name}】正在进行{isTaskRematching(task.id) ? "重新匹配就诊" : "数据解析校验与更新"}，数据更新完成前暂不支持查看明细。
            </p>
            <div className="flex items-center gap-3">
              <Link to="/task-management/task-list/index">
                <Button variant="primary">
                  返回列表
                </Button>
              </Link>
              <Button
                variant="outline"
                disabled={isRefreshing}
                onClick={handleRefreshPage}
                className="min-w-[100px]"
              >
                <RefreshCw className={cn("w-4 h-4 mr-1.5", isRefreshing && "animate-spin text-blue-600")} />
                刷新页面
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 flex flex-col h-full bg-slate-50/50">
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 flex flex-col h-full p-5">
        {/* Title and Back */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center">
            <h1 className="text-xl font-bold text-slate-800">数据查询</h1>
          </div>
          <Link to="/task-management/task-list/index">
            <Button variant="outline" size="sm">
              返回
            </Button>
          </Link>
        </div>

        {/* Task Info */}
        <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-100 flex-wrap">
          <h2 className="text-lg text-slate-700 font-medium">{task.name}</h2>
          <Badge status="info">{workflowStatusLabel(task.status)}</Badge>
          
          {showAiProgress && (
            <div className="flex items-center gap-3 ml-4 bg-slate-50 px-3 py-1.5 rounded-full border border-slate-200">
              <span className="text-sm text-slate-600 font-medium whitespace-nowrap">
                AI填报
              </span>
              <div className="w-32 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                <motion.div 
                  className="h-full bg-blue-500 rounded-full"
                  initial={{ width: 0 }}
                  animate={{ width: `${aiPercent}%` }}
                  transition={{ duration: 0.5 }}
                />
              </div>
              <span className="text-sm text-slate-500 font-mono">
                {aiProgressCount}/{aiTotalCount} ({aiPercent}%)
              </span>
              
              {task.status !== "END" && aiProgressCount === aiTotalCount && (
                <button 
                  onClick={handleRestartAIFill}
                  className="text-xs text-blue-600 hover:text-blue-800 font-medium ml-2 transition-colors focus:outline-none"
                  title="重新AI填报"
                >
                  重新填报
                </button>
              )}

              {task.status !== "END" && aiProgressCount < aiTotalCount && isAIFillingActive && (
                <button 
                  onClick={handleAbortAIFill}
                  className="text-xs text-red-500 hover:text-red-700 font-medium ml-2 transition-colors focus:outline-none"
                  title="暂停AI填报"
                >
                  暂停
                </button>
              )}

              {task.status !== "END" && aiProgressCount < aiTotalCount && isAIPaused && (
                <div className="flex items-center gap-1 ml-2">
                  <button 
                    onClick={handleContinueAIFill}
                    className="text-xs text-blue-600 hover:text-blue-800 font-medium transition-colors px-1 focus:outline-none"
                    title="继续AI填报"
                  >
                    继续
                  </button>
                  <div className="w-px h-3 bg-slate-300 mx-1"></div>
                  <button 
                    onClick={handleRestartAIFill}
                    className="text-xs text-slate-500 hover:text-slate-700 font-medium transition-colors px-1 focus:outline-none"
                    title="重新AI填报"
                  >
                    重新填报
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Search & Actions */}
        <div className="flex flex-col gap-4 mb-4">
          <div className="flex items-center justify-between gap-2 flex-shrink-0">
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowFilters(!showFilters)}
                className={
                  showFilters ? "bg-blue-50 border-blue-200 text-blue-600" : ""
                }
              >
                <Filter className="w-4 h-4 mr-1.5" />
                筛选
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleToggleDoNotIssue}
                disabled={selectedIds.length === 0}
                className={
                  selectedIds.length === 0
                    ? "opacity-50 cursor-not-allowed bg-slate-50 text-slate-400 border-slate-200"
                    : isAllDoNotIssue
                      ? "text-blue-600 border-blue-200 hover:bg-blue-50"
                      : "text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
                }
              >
                {isAllDoNotIssue ? "恢复下发" : "标记不下发"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleOpenSwitchDeptModal}
                disabled={selectedIds.length === 0}
                className={
                  selectedIds.length === 0
                    ? "opacity-50 cursor-not-allowed bg-slate-50 text-slate-400 border-slate-200"
                    : "text-blue-600 border-blue-200 hover:bg-blue-50"
                }
              >
                <RefreshCw className="w-4 h-4 mr-1.5" />
                切换科室
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleDownload("部分数据")}
                disabled={selectedIds.length === 0}
                className={
                  selectedIds.length === 0
                    ? "opacity-50 cursor-not-allowed bg-slate-50 text-slate-400 border-slate-200"
                    : "text-blue-600 border-blue-200 hover:bg-blue-50"
                }
              >
                <Download className="w-4 h-4 mr-1.5" />
                下载数据
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const demoFile = new File(["demo-content"], `${task?.name || "疑点明细"}_数据导入更新表.xlsx`, {
                    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  });
                  setImportFile(demoFile);
                  setIsImportModalOpen(true);
                }}
              >
                <Upload className="w-4 h-4 mr-1.5" />
                导入更新
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => toast("刷新成功", "success")}
              >
                <RefreshCw className="w-4 h-4 mr-1.5" />
                刷新
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleDownload("所有数据")}
              >
                <Download className="w-4 h-4 mr-1.5" />
                导出所有数据
              </Button>
              <Button variant="outline" size="sm" className="px-2" onClick={() => setIsColumnSettingsOpen(true)} title="设置">
                <Settings className="w-4 h-4 text-slate-500" />
              </Button>
            </div>
          </div>

          <AnimatePresence>
            {showFilters && (
              <motion.div
                initial={{ height: 0, opacity: 0, marginBottom: 0 }}
                animate={{ height: "auto", opacity: 1, marginBottom: 16 }}
                exit={{ height: 0, opacity: 0, marginBottom: 0 }}
                className="overflow-hidden"
              >
                <div className="flex flex-wrap items-center gap-x-8 gap-y-4 bg-slate-50/50 border border-slate-100 rounded-xl p-4">
                  {queryFields.map((f) => (
                    <div key={f.id} className="flex items-center gap-3">
                      <span className="text-sm font-medium text-slate-600 whitespace-nowrap min-w-[70px]">
                        {f.displayName || f.comment || f.name}
                      </span>
                      {renderSearchInput(f)}
                    </div>
                  ))}
                  <div className="flex items-center gap-2 ml-auto">
                    <Button 
                      variant="primary" 
                      size="sm" 
                      className="px-5" 
                      onClick={() => {
                        setAppliedSearch({ ...searchValues });
                        setPage(1);
                        toast("查询成功", "success");
                      }}
                    >
                      <Search className="w-4 h-4 mr-1.5" />
                      查询
                    </Button>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      className="px-5" 
                      onClick={() => {
                        setSearchValues({});
                        setAppliedSearch({});
                        setPage(1);
                        toast("搜索条件已重置", "success");
                      }}
                    >
                      重置
                    </Button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Table */}
        <div className="flex-1 overflow-auto border border-slate-100 rounded-md mb-4 scrollbar-thin">
          <Table
            columns={columns}
            data={currentData}
            rowKey={(r: any) => r.id}
            rowClassName={(r: any) => r.doNotIssue ? "text-slate-400 bg-slate-50/50" : ""}
          />
        </div>

        {/* Pagination */}
        <div className="flex-shrink-0 flex items-center justify-end py-2">
          <div className="flex items-center gap-4">
            <span className="text-sm text-slate-500">
              共 {Math.ceil(filteredData.length / pageSize)} 页，{filteredData.length} 条
            </span>
            <span className="text-sm text-slate-500 bg-white border border-slate-300 rounded px-2 py-1 relative -top-px inline-flex items-center">
              20条/页
            </span>
            <Pagination
              current={page}
              total={filteredData.length}
              pageSize={pageSize}
              onChange={setPage}
            />
            <div className="flex items-center gap-1 text-sm text-slate-500">
              前往
              <input
                type="number"
                min="1"
                max={Math.ceil(data.length / pageSize)}
                className="w-12 h-7 border border-slate-300 rounded px-1 text-center bg-white"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    const val = parseInt((e.target as HTMLInputElement).value);
                    if (
                      !isNaN(val) &&
                      val > 0 &&
                      val <= Math.ceil(data.length / pageSize)
                    ) {
                      setPage(val);
                    }
                  }
                }}
              />
              页
            </div>
          </div>
        </div>

        {/* 切换科室弹窗 */}
        <Modal
          isOpen={isSwitchDeptOpen}
          onClose={() => setIsSwitchDeptOpen(false)}
          title="切换下发科室"
          width="max-w-[540px]"
          footer={
            <div className="flex justify-end gap-2.5">
              <Button variant="outline" size="sm" onClick={() => setIsSwitchDeptOpen(false)}>
                取消
              </Button>
              <Button variant="primary" size="sm" onClick={handleConfirmSwitchDept}>
                确定切换
              </Button>
            </div>
          }
        >
          <div className="py-2 space-y-4">
            {/* 提示信息 / 选中状态 */}
            <div className="flex items-center justify-between px-3.5 py-2.5 bg-slate-50 rounded-lg border border-slate-200/80 text-xs">
              <div className="flex items-center gap-2 text-slate-700 font-medium">
                <span className="inline-block w-2 h-2 rounded-full bg-blue-500" />
                <span>当前已选中 <strong className="text-blue-600 font-semibold">{selectedIds.length}</strong> 条记录</span>
              </div>
              {isSingle && singleRecord && (
                <div className="text-slate-500">
                  当前下发科室：<span className="font-medium text-slate-800">{singleRecord.DISPATCH_DEPT || "未分配"}</span>
                </div>
              )}
            </div>

            {/* 切换模式选择 */}
            <div className="space-y-2.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                请选择切换方式
              </label>

              {/* 选项1：按照开单科室 */}
              <div
                onClick={() => setSwitchMode("ORDER_DEPT")}
                className={cn(
                  "p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3",
                  switchMode === "ORDER_DEPT"
                    ? "bg-blue-50/70 border-blue-500 ring-1 ring-blue-500/20"
                    : "bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50"
                )}
              >
                <div className="mt-0.5">
                  <input
                    type="radio"
                    name="switchMode"
                    checked={switchMode === "ORDER_DEPT"}
                    onChange={() => setSwitchMode("ORDER_DEPT")}
                    className="w-4 h-4 text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">按照开单科室</span>
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-blue-100 text-blue-700">
                      默认
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    {isSingle
                      ? singleRecord?.ORDER_DEPT
                        ? `将该记录下发科室切换为其开单科室：${singleRecord.ORDER_DEPT}`
                        : "该记录当前「开单科室」为空，切换后下发科室将置为空"
                      : "批量将所选记录的下发科室切换为其各自对应的「开单科室」"}
                  </p>
                  {isSingle && (
                    <div className="mt-2 text-xs font-medium bg-white/80 px-2.5 py-1 rounded border border-slate-200/60 inline-flex items-center gap-1.5">
                      <span className="text-slate-500">目标科室：</span>
                      {singleRecord?.ORDER_DEPT ? (
                        <span className="font-bold text-blue-700">{singleRecord.ORDER_DEPT}</span>
                      ) : (
                        <span className="font-bold text-amber-600">（空 / 未分配）</span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* 选项2：按照执行科室 */}
              <div
                onClick={() => setSwitchMode("EXECUTE_DEPT")}
                className={cn(
                  "p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3",
                  switchMode === "EXECUTE_DEPT"
                    ? "bg-blue-50/70 border-blue-500 ring-1 ring-blue-500/20"
                    : "bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50"
                )}
              >
                <div className="mt-0.5">
                  <input
                    type="radio"
                    name="switchMode"
                    checked={switchMode === "EXECUTE_DEPT"}
                    onChange={() => setSwitchMode("EXECUTE_DEPT")}
                    className="w-4 h-4 text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">按照执行科室</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    {isSingle
                      ? singleRecord?.EXECUTE_DEPT
                        ? `将该记录下发科室切换为其执行科室：${singleRecord.EXECUTE_DEPT}`
                        : "该记录当前「执行科室」为空，切换后下发科室将置为空"
                      : "批量将所选记录的下发科室切换为其各自对应的「执行科室」"}
                  </p>
                  {isSingle && (
                    <div className="mt-2 text-xs font-medium bg-white/80 px-2.5 py-1 rounded border border-slate-200/60 inline-flex items-center gap-1.5">
                      <span className="text-slate-500">目标科室：</span>
                      {singleRecord?.EXECUTE_DEPT ? (
                        <span className="font-bold text-blue-700">{singleRecord.EXECUTE_DEPT}</span>
                      ) : (
                        <span className="font-bold text-amber-600">（空 / 未分配）</span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* 选项3：手动选择科室 */}
              <div
                onClick={() => setSwitchMode("MANUAL")}
                className={cn(
                  "p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3",
                  switchMode === "MANUAL"
                    ? "bg-blue-50/70 border-blue-500 ring-1 ring-blue-500/20"
                    : "bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50"
                )}
              >
                <div className="mt-0.5">
                  <input
                    type="radio"
                    name="switchMode"
                    checked={switchMode === "MANUAL"}
                    onChange={() => setSwitchMode("MANUAL")}
                    className="w-4 h-4 text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">手动选择科室</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    手动挑选目标科室，所选记录统一切换至该指定科室
                  </p>

                  {switchMode === "MANUAL" && (
                    <div className="mt-3 pt-3 border-t border-blue-200/60 flex items-center gap-2.5" onClick={(e) => e.stopPropagation()}>
                      <label className="text-xs font-medium text-slate-700 whitespace-nowrap">目标科室：</label>
                      <select
                        value={selectedDept}
                        onChange={(e) => setSelectedDept(e.target.value)}
                        className="w-full max-w-xs border border-slate-300 rounded-md px-3 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-800"
                      >
                        {availableDepts.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </Modal>

        {/* 二次确认弹窗：当按照开单/执行切换后科室为空时提示 */}
        <Modal
          isOpen={!!confirmEmptyInfo?.isOpen}
          onClose={() => setConfirmEmptyInfo(null)}
          title="提示"
          width="max-w-[500px]"
          zIndex="z-[130]"
          footer={
            <div className="flex justify-end gap-2.5">
              <Button variant="outline" size="sm" onClick={() => setConfirmEmptyInfo(null)}>
                取消
              </Button>
              <Button variant="primary" size="sm" onClick={executeSwitchDept}>
                确定切换
              </Button>
            </div>
          }
        >
          {confirmEmptyInfo && (
            <div className="py-1 space-y-3.5">
              <div className="flex items-start gap-3 p-3.5 bg-amber-50/80 border border-amber-200/80 rounded-xl">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-900 leading-relaxed space-y-1.5">
                  <p className="font-semibold text-sm text-amber-950">
                    检测到切换后的科室为空
                  </p>
                  <p>
                    {confirmEmptyInfo.emptyCount === confirmEmptyInfo.totalCount
                      ? `所选的全部 ${confirmEmptyInfo.totalCount} 条记录中，对应【${confirmEmptyInfo.modeText}】均为空。`
                      : `所选的 ${confirmEmptyInfo.totalCount} 条记录中，有 ${confirmEmptyInfo.emptyCount} 条记录的【${confirmEmptyInfo.modeText}】为空。`}
                  </p>
                  <p className="font-medium text-amber-800">
                    切换后，这些记录的「下发科室」将被更新为空（未分配状态）。是否确认继续切换？
                  </p>
                </div>
              </div>

              {confirmEmptyInfo.emptyRecords && confirmEmptyInfo.emptyRecords.length > 0 && (
                <div className="border border-slate-200/80 rounded-xl p-3 bg-slate-50/70 text-xs space-y-2">
                  <div className="text-slate-600 font-medium flex items-center justify-between pb-1.5 border-b border-slate-200/60">
                    <span className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                      <span>【{confirmEmptyInfo.modeText}】为空的记录列表：</span>
                    </span>
                    <span className="text-amber-700 bg-amber-100/70 px-2 py-0.5 rounded text-[11px] font-semibold">
                      共 {confirmEmptyInfo.emptyCount} 条
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
                    {confirmEmptyInfo.emptyRecords.slice(0, 8).map((rec: any, idx: number) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2.5 bg-white px-3 py-2 rounded-lg border border-slate-200/70 shadow-xs text-slate-700"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-slate-400 shrink-0 font-normal">患者名称：</span>
                          <span className="font-semibold text-slate-900 truncate">{rec.patientName}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-slate-400 font-normal">门诊住院号：</span>
                          <span className="font-mono font-medium text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded text-[11px]">
                            {rec.hospitalNo || rec.docNo || "-"}
                          </span>
                        </div>
                      </div>
                    ))}
                    {confirmEmptyInfo.emptyRecords.length > 8 && (
                      <div className="text-[11px] text-slate-400 text-center py-1 bg-white/60 rounded border border-dashed border-slate-200">
                        等共 {confirmEmptyInfo.emptyCount} 条记录
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </Modal>
        {/* 导入更新弹窗 */}
        <Modal isOpen={isImportModalOpen} onClose={() => setIsImportModalOpen(false)} 
          title="数据导入更新" width="max-w-md"
          footer={<><Button variant="outline" onClick={() => setIsImportModalOpen(false)}>取消</Button><Button variant="primary" onClick={handleImport}>确认</Button></>}
        >
          <div className="flex flex-col gap-4 text-sm py-3">
            <input type="file" id="file_upload_update" className="hidden" accept=".xls,.xlsx" onChange={(e) => { 
              const files = e.target.files;
              if(files && files.length > 0) setImportFile(files[0]);
            }}/>
            
            <div className="border border-slate-200 bg-slate-50/80 rounded-lg p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 overflow-hidden">
                <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-200">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div className="text-left truncate">
                  <div className="text-xs font-semibold text-slate-800 truncate" title={importFile?.name || `${task?.name || "疑点明细"}_数据导入更新表.xlsx`}>
                    {importFile?.name || `${task?.name || "疑点明细"}_数据导入更新表.xlsx`}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    468 KB
                  </div>
                </div>
              </div>
              <Button size="sm" variant="outline" className="shrink-0 h-8 px-2.5 text-xs text-slate-600 hover:bg-white" onClick={() => document.getElementById("file_upload_update")?.click()}>
                更换文件
              </Button>
            </div>

            <div className="text-slate-400 text-xs text-left">
              <p>支持格式：.xls, .xlsx，单个文件不超过 20MB</p>
            </div>
          </div>
        </Modal>

        <ColumnSettingsModal
          isOpen={isColumnSettingsOpen}
          onClose={() => setIsColumnSettingsOpen(false)}
          columns={configurableColumns}
          onConfirm={handleSaveColumns}
        />
        
        <Drawer
          isOpen={!!selectedRecord}
          onClose={() => {
            openRecordIdRef.current = null;
            setAiFilling(false);
            setSelectedRecord(null);
          }}
          title="查看数据详情"
          size={aiPanelOpen ? undefined : "xl"}
          width={aiPanelOpen ? "w-[1180px] max-w-[96vw]" : undefined}
          placement="right"
          bodyClassName="overflow-hidden flex flex-col"
          extra={selectedRecord ? (
            <AiDrawerActions
              showFill={role === "SYSTEM_ADMIN" || role === "INSURANCE_ADMIN"}
              fillDisabled={!canTriggerSingleAiFill(role, task?.status || "END")}
              fillDisabledReason={task?.status === "END" ? "任务已结束，不能 AI 填报" : undefined}
              filling={aiFilling}
              expanded={aiPanelOpen}
              onFill={handleSingleAiFill}
              onToggle={() => setAiPanelOpen((open) => !open)}
              toggleNoun="分析"
            />
          ) : null}
        >
          {selectedRecord && template && (
            <AiSplitBody
              expanded={aiPanelOpen}
              analysis={selectedRecord.aiAnalysis}
              loading={aiFilling}
              idleHint="暂无 AI 分析结果。点击右上角「AI 填报」后，将在此展示五段分析。"
              left={
            <div className="space-y-6 bg-white p-6">
              {/* 预计下发情况 */}
              <section>
                <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
                  <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2 m-0">
                    <FileText className="w-4 h-4 text-blue-600" />
                    预计下发情况
                  </h4>
                  <Button variant="outline" size="sm" disabled={task.status === "END"} onClick={() => {
                    setChangeDispatchData({});
                    setIsChangeDispatchModalOpen(true);
                  }}>更改下发科室</Button>
                </div>
                <div className="bg-slate-50/80 p-4 rounded-xl border border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-slate-400 font-medium mb-1">预计下发科室</div>
                    <div className="text-sm text-slate-800 font-semibold">
                      {selectedRecord.DISPATCH_DEPT || "未匹配科室"}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400 font-medium mb-1">对应医保秘书</div>
                    <div className="text-sm text-slate-800 font-semibold">
                      {selectedRecord.DISPATCH_DEPT ? (
                        ["心血管内科", "神经外科"].includes(selectedRecord.DISPATCH_DEPT) ? "张三" : "李四, 王五"
                      ) : "-"}
                    </div>
                  </div>
                </div>
              </section>

              <section className="space-y-2 text-sm">
                <h4 className="font-semibold text-slate-800">AI 填报结论与当前申诉内容</h4>
                {[["是否申诉", "IS_APPEAL"], ["申诉理由", "APPEAL_REASON"], ["申诉附件", "APPEAL_ATTACHMENT"], ["申诉备注", "APPEAL_REMARK"]].map(([label, key]) => (
                  <div key={key} className="grid grid-cols-[80px_1fr] gap-3"><span className="text-slate-500">{label}</span><span className="whitespace-pre-wrap break-words">{selectedRecord[key] || "—"}</span></div>
                ))}
              </section>

              {/* 基本信息 */}
              <section>
                <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
                  <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2 m-0">
                    <FileText className="w-4 h-4 text-slate-500" />
                    数据摘要
                  </h4>
                </div>
                <div className="bg-slate-50/80 p-5 rounded-xl border border-slate-200/80 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4 text-[13px]">
                  {[
                    "HOSPITAL_NO",
                    "PATIENT_NAME",
                    "ADMIT_DATE",
                    "DISCHARGE_DATE",
                    "ORDER_DEPT",
                    "EXECUTE_DEPT",
                    "HOSPITAL_ITEM_NAME",
                    "PROJECT_NAME",
                    "VIOLATION_AMOUNT",
                    "VIOLATION_DESC"
                  ].map(fieldName => {
                    const field = template.fields.find(f => f.name === fieldName);
                    if (!field) return null;
                    const isFullWidth = fieldName === "VIOLATION_DESC";
                    const val = selectedRecord[fieldName];
                    const label = field.displayName || field.comment || field.name;
                    
                    return (
                      <div className={cn("flex flex-col gap-1.5", isFullWidth ? "col-span-1 md:col-span-2 lg:col-span-3 mt-1 bg-white p-3.5 rounded-lg border border-slate-200/60" : "")} key={field.id}>
                        <span className="text-slate-400 text-xs font-medium">{label}</span>
                        <span 
                          className={cn(
                            "text-slate-800 font-medium", 
                            isFullWidth ? "text-xs leading-relaxed max-h-36 overflow-y-auto w-full break-words whitespace-pre-wrap text-slate-700" : "truncate text-sm"
                          )} 
                          title={String(val || "")}
                        >
                          {fieldName === "VIOLATION_AMOUNT" ? (val ? `¥${Number(val).toFixed(2)}` : "-") : (val || "-")}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
              
            </div>
              }
            />
          )}
        </Drawer>

        {/* 更改下发情况弹窗 */}
        <Modal
          isOpen={isChangeDispatchModalOpen}
          onClose={() => setIsChangeDispatchModalOpen(false)}
          title="更改下发情况"
          width="max-w-[480px]"
          footer={
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setIsChangeDispatchModalOpen(false)}>取消</Button>
              <Button variant="primary" size="sm" onClick={() => {
                if (!changeDispatchData.targetUserId || !changeDispatchData.targetCode || !changeDispatchData.targetName) {
                  toast("请选择医保秘书并确认所属科室", "error");
                  return;
                }
                const result = mockApi.switchTaskDetailDepartments(task.id, [
                  { id: selectedRecord.id, department: changeDispatchData.targetName },
                ]);
                if (!result.ok) {
                  toast(result.reason || "切换科室失败", "error");
                  return;
                }
                fetchTaskData();
                const updated = mockApi.getTaskDetailRecords(task.id).find(row => row.id === selectedRecord.id);
                if (updated) setSelectedRecord(flattenDetailRow(updated));
                setIsChangeDispatchModalOpen(false);
                toast("修改成功", "success");
              }}>保存</Button>
            </div>
          }
        >
          <div className="py-4 space-y-5 flex flex-col min-h-[350px] mb-[12px]">
            <div className="space-y-1.5 relative" ref={userDropdownRef}>
              <label className="text-sm font-medium text-slate-700">选择医保秘书 <span className="text-red-500">*</span></label>
              <div 
                className={cn(
                  "border rounded-md px-3 py-2 text-sm cursor-pointer flex justify-between items-center transition-colors bg-white",
                  showUserDropdown ? "border-blue-400 ring-2 ring-blue-100" : "border-slate-200 hover:border-blue-400"
                )}
                onClick={() => setShowUserDropdown(!showUserDropdown)}
              >
                <span className={changeDispatchData.targetUserName ? "text-slate-900" : "text-slate-400"}>
                  {changeDispatchData.targetUserName ? changeDispatchData.targetUserName : "请选择对应医保秘书"}
                </span>
                <ChevronDown className={cn("w-4 h-4 text-slate-400 transition-transform", showUserDropdown && "rotate-180")} />
              </div>
              
              {showUserDropdown && (
                <div className="absolute top-[68px] left-0 right-0 max-h-48 overflow-y-auto bg-white border border-slate-200 shadow-xl rounded-lg z-[200] p-1.5 pointer-events-auto">
                  {MOCK_USERS.map(user => (
                    <div
                      key={user.id}
                      className={cn(
                        "px-3 py-2 text-sm cursor-pointer rounded-md hover:bg-slate-50 transition-colors",
                        changeDispatchData.targetUserId === user.id ? "bg-blue-50 text-blue-600 font-medium" : "text-slate-700"
                      )}
                      onClick={() => {
                        const newDept = user.departments.length === 1 ? user.departments[0] : null;
                        setChangeDispatchData({ 
                          ...changeDispatchData, 
                          targetUserId: user.id,
                          targetUserName: user.name,
                          targetName: newDept ? newDept.name : "",
                          targetCode: newDept ? newDept.id : ""
                        });
                        setShowUserDropdown(false);
                      }}
                    >
                      {user.name}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {(() => {
              const selectedUserObj = MOCK_USERS.find(u => u.id === changeDispatchData.targetUserId);
              const availableDepts = selectedUserObj ? selectedUserObj.departments : [];
              return (
                <div className="space-y-1.5 relative" ref={deptDropdownRef}>
                  <label className="text-sm font-medium text-slate-700">所属科室 <span className="text-red-500">*</span></label>
                  <div 
                    className={cn(
                      "border rounded-md px-3 py-2 text-sm flex justify-between items-center transition-colors",
                      !changeDispatchData.targetUserId ? "bg-slate-50 border-slate-200 cursor-not-allowed opacity-70" : "cursor-pointer bg-white",
                      showDeptDropdown ? "border-blue-400 ring-2 ring-blue-100" : "border-slate-200 hover:border-blue-400"
                    )}
                    onClick={() => {
                      if (changeDispatchData.targetUserId && availableDepts.length > 1) {
                        setShowDeptDropdown(!showDeptDropdown);
                      }
                    }}
                  >
                    <span className={changeDispatchData.targetName ? "text-slate-900" : "text-slate-400"}>
                      {changeDispatchData.targetName || (availableDepts.length === 0 ? "暂无科室" : "请选择所属科室")}
                    </span>
                    {availableDepts.length > 1 && (
                       <ChevronDown className={cn("w-4 h-4 text-slate-400 transition-transform", showDeptDropdown && "rotate-180")} />
                    )}
                  </div>
                  
                  {showDeptDropdown && availableDepts.length > 1 && (
                    <div className="absolute top-[68px] left-0 right-0 max-h-48 overflow-y-auto bg-white border border-slate-200 shadow-xl rounded-lg z-[200] p-1.5 pointer-events-auto">
                      {availableDepts.map(dept => (
                        <div
                          key={dept.id}
                          className={cn(
                            "px-3 py-2 text-sm cursor-pointer rounded-md hover:bg-slate-50 transition-colors",
                            changeDispatchData.targetCode === dept.id ? "bg-blue-50 text-blue-600 font-medium" : "text-slate-700"
                          )}
                          onClick={() => {
                            setChangeDispatchData({ 
                              ...changeDispatchData, 
                              targetName: dept.name,
                              targetCode: dept.id
                            });
                            setShowDeptDropdown(false);
                          }}
                        >
                          {dept.name} <span className="text-slate-400 text-xs ml-1">({dept.id})</span>
                        </div>
                      ))}
                    </div>
                  )}
                  
                  {changeDispatchData.targetUserId && availableDepts.length === 1 && (
                    <p className="text-xs text-slate-500 mt-1">该医保秘书仅关联一个科室，已自动选择</p>
                  )}
                </div>
              );
            })()}
          </div>
        </Modal>

      </div>
    </div>
  );
}
