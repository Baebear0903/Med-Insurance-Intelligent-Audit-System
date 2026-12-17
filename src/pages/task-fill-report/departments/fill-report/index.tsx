import React, { useState, useEffect, useRef } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { 
  ChevronLeft, 
  Upload, 
  Send, 
  Search, 
  Filter,
  FileText,
  CheckCircle2,
  AlertCircle,
  Users,
  Image as ImageIcon,
  X,
  ChevronDown,
  Clock,
  Settings,
  RefreshCw,
  FileSpreadsheet} from "lucide-react";
import { ColumnSettingsModal, ColumnItem } from "@/src/components/ColumnSettingsModal";
import { AiDrawerActions, AiSplitBody, hasAiPanelContent } from "@/src/components/AiAnalysisPanel";
import { findMedicalDocument, listRecordEvidence } from "@/src/lib/aiAnalysisMock";
import { Button } from "@/src/components/ui/Button";
import { Table } from "@/src/components/ui/Table";
import { Badge } from "@/src/components/ui/Badge";
import { Select } from "@/src/components/ui/Select";
import { toast } from "@/src/components/ui/Toast";
import { Modal } from "@/src/components/ui/Modal";
import { Drawer } from "@/src/components/ui/Drawer";
import { deriveSubtaskStatus, fillFilter, initialFillFilter, isPendingFill } from "@/src/lib/auditStateMachine";
import { isPublicityTask, mockApi, Task, ReviewTemplate } from "@/src/lib/mockData";
import { DEPARTMENTS, detailStatusLabel, detailStatusTone, isManagementRole, isSecretaryRole, workflowStatusLabel, workflowStatusTone } from "@/src/lib/constants";
import { getVisibleDepartmentNames } from "@/src/lib/medicalSecretaryStore";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "@/src/lib/utils";
import { downloadZipWithExcel, parseUploadFile } from "@/src/lib/exportUtils";

import { useUser } from "@/src/lib/userContext";
import { useTaskParsing, setTaskParsing, incrementTaskRefreshClickCount } from "@/src/lib/taskParsingStore";

// inside FillReportDetail component
export function FillReportDetail() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const taskId = searchParams.get("id");
  const { role } = useUser();
  const { isParsing } = useTaskParsing();
  
  const [task, setTask] = useState<Task | null>(null);
  const [template, setTemplate] = useState<ReviewTemplate | null>(null);
  const [records, setRecords] = useState<any[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isReadOnly, setIsReadOnly] = useState(true);
  const [canConfirmRead, setCanConfirmRead] = useState(false);
  const [assignTarget, setAssignTarget] = useState("");
  const [loading, setLoading] = useState(false);

  // 列表配置状态
  const [isColumnSettingsOpen, setIsColumnSettingsOpen] = useState(false);
  const [configurableColumns, setConfigurableColumns] = useState<ColumnItem[]>([]);

  useEffect(() => {
    if (template && template.fields) {
      const items = template.fields
        .filter(f => f.isShow !== false && (isManagementRole(role) || !f.adminVisible))
        .map(f => ({
          key: `data.${f.name}`,
          title: f.displayName || f.comment || f.name,
          visible: true
        }));
      setConfigurableColumns(items);
    }
  }, [template, role]);

  // Modals
  const [fillModal, setFillModal] = useState<{ show: boolean, record: any | null, isBatch: boolean, isViewOnly?: boolean }>({ show: false, record: null, isBatch: false, isViewOnly: false });
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [assignModal, setAssignModal] = useState(false);
  const [deptModal, setDeptModal] = useState(false);
  const [confirmModal, setConfirmModal] = useState<{ show: boolean, type: string, title: string, content: string }>({ show: false, type: "", title: "", content: "" });
  const [historyModal, setHistoryModal] = useState(false);
  const [patient360Modal, setPatient360Modal] = useState<{ show: boolean, record: any | null }>({ show: false, record: null });
  const [rejectOpinionModal, setRejectOpinionModal] = useState<{ show: boolean, opinion: string }>({ show: false, opinion: "" });
  const [showFilter, setShowFilter] = useState(false);
  const [filter, setFilter] = useState(() => fillFilter(false));
  const filterScope = useRef<string | null>(null);
  const [searchValues, setSearchValues] = useState<Record<string, string>>({});
  const [appliedSearch, setAppliedSearch] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [parsedResults, setParsedResults] = useState<any[]>([]);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const hasAlertedRef = useRef(false);

  const handleRefreshPage = () => {
    if (!task) return;
    setIsRefreshing(true);
    setTimeout(() => {
      setIsRefreshing(false);
      const nextCount = incrementTaskRefreshClickCount(task.id);
      if (nextCount >= 3) {
        setTaskParsing(task.id, false);
        toast("数据解析校验已完成，最新数据已更新", "success");
        fetchData();
      } else {
        toast("后台数据正在解析校验中，请稍候刷新...", "info");
      }
    }, 400);
  };

  useEffect(() => {
    if (taskId && isParsing(taskId) && !hasAlertedRef.current) {
      hasAlertedRef.current = true;
      toast("当前数据解析更新中，请稍候", "warning");
    }
  }, [taskId, isParsing]);

  // Form states
  const [fillForm, setFillForm] = useState({
    confirm: "APPEAL", // APPEAL | NO_APPEAL
    opinion: "",
    evidence: [] as string[],
    remark: ""
  });

  const filteredRecords = React.useMemo(() => {
    return records.filter(r => {
      if (filter.pendingOnly && !isPendingFill(r)) return false;
      if (filter.statuses.length > 0 && !filter.statuses.includes(detailStatusLabel(Number(r.fillStatus)))) return false;

      return Object.entries(appliedSearch).every(([key, val]) => {
        if (!val) return true;
        const strVal = String(val).trim();
        const rawVal = r.data?.[key] !== undefined ? String(r.data[key]).trim() : (r[key] !== undefined ? String(r[key]).trim() : "");
        if (key === "IS_APPEAL" || key.includes("APPEAL") || key.includes("申诉")) {
          if (strVal === "空白") {
            return !rawVal || rawVal === "-" || rawVal === "未填报";
          }
          return rawVal === strVal;
        }
        return rawVal.toLowerCase().includes(strVal.toLowerCase());
      });
    });
  }, [records, filter, appliedSearch]);

  const fetchData = React.useCallback(() => {
    if (!taskId) return;
    setLoading(true);
    try {
      const foundTask = mockApi.getTaskById(taskId);
      
      if (foundTask) {
        setTask(foundTask);
        setIsReadOnly(foundTask.status === "END" || role === "INSURANCE_ADMIN");
        
        const templates = mockApi.getTemplates();
        const foundTemplate = templates.find(tpl => tpl.id === foundTask.templateId);
        if (foundTemplate) {
          // Robustness: Ensure fields exist
          if (!foundTemplate.fields) foundTemplate.fields = [];
          setTemplate(foundTemplate);
        } else {
          // Fallback if template not found
          console.warn("Template not found for task:", taskId);
          toast("未找到对应填报模板", "error");
        }

        let detailRecords = mockApi.getTaskDetailRecords(taskId, false);
        
        // Security rule: specific departments can only see their own data
        const visible = isSecretaryRole(role) ? getVisibleDepartmentNames(role) ?? [] : null;
        setCanConfirmRead(mockApi.canConfirmDepartmentRead(foundTask, role, visible));
        if (visible) {
          detailRecords = detailRecords.filter((detail: any) => visible.includes(detail.data?.DISPATCH_DEPT));
        }

        const scope = `${taskId}:${role}`;
        if (filterScope.current !== scope) {
          filterScope.current = scope;
          const status = isSecretaryRole(role)
            ? deriveSubtaskStatus(detailRecords, foundTask.status === "END")
            : foundTask.status;
          setFilter(initialFillFilter(isPublicityTask(foundTask) ? null : status));
          setSelectedIds([]);
        }
        setRecords(detailRecords);
      } else {
        toast("未找到该任务信息", "error");
      }
    } catch (error) {
      console.error("Fetch detail failed:", error);
      toast("加载失败，请重试", "error");
    } finally {
      // Small delay for better UX and to ensure state updates don't batch into nothingness
      setTimeout(() => setLoading(false), 100);
    }
  }, [taskId, role]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleBack = () => navigate("/task-fill-report/departments/index");

  const handleSubmitTask = () => {
    if (!taskId) return;
    const departmentNames = isSecretaryRole(role) ? getVisibleDepartmentNames(role) : null;
    const result = mockApi.submitDepartmentRecords(taskId, departmentNames, role);
    toast(result.ok ? "提交成功" : (result.reason || "提交失败"), result.ok ? "success" : "error");
    fetchData();
  };

  const handleWithdrawTask = () => {
    if (!taskId) return;
    const departmentNames = isSecretaryRole(role) ? getVisibleDepartmentNames(role) : null;
    const result = mockApi.withdrawDepartmentRecords(taskId, departmentNames, role);
    toast(result.ok ? "撤回成功" : (result.reason || "撤回失败"), result.ok ? "success" : "error");
    fetchData();
  };

  const previewEvidenceFile = (fileName: string, record?: any) => {
    const doc = findMedicalDocument(record?.aiAnalysis, fileName);
    const body = doc
      ? `${doc.docTitle}\n${doc.fileName}\n\n${doc.docContent}`
      : `文件名: ${fileName}\n\n脱敏演示附件，仅用于原型预览。`;
    const blob = new Blob([body], { type: "text/plain;charset=utf-8" });
    window.open(URL.createObjectURL(blob), "_blank");
  };

  const handleRowFill = (record: any, viewOnly: boolean = false) => {
    const data = record?.data || {};
    setFillForm({
      confirm: (data.IS_APPEAL === "不申诉" || data.IS_APPEAL === "否") ? "NO_APPEAL" : ((data.IS_APPEAL === "申诉" || data.IS_APPEAL === "是") ? "APPEAL" : ""),
      opinion: data.APPEAL_REASON || "",
      evidence: listRecordEvidence(record),
      remark: data.APPEAL_REMARK || ""
    });
    setAiPanelOpen(hasAiPanelContent(record.aiAnalysis));
    setFillModal({ show: true, record, isBatch: false, isViewOnly: viewOnly });
  };

  const handleDownload = async () => {
    if (!template) return;
    toast("正在准备打包数据...", "info");

    let targetRecords = records;
    let modeLabel = "全部";

    if (selectedIds.length > 0) {
      targetRecords = records.filter(r => selectedIds.includes(r.id));
      modeLabel = "勾选";
    } else {
      targetRecords = filteredRecords;
      modeLabel = "筛选";
    }

    if (targetRecords.length === 0) {
      toast("当前无可导出数据", "error");
      return;
    }

    // 拼装表头
    const headers = [
      "序号",
      "反馈状态",
      "审核状态",
      ...template.fields.map(f => f.displayName || f.comment || f.name)
    ];

    // 拼装行
    const rows = targetRecords.map((r: any, idx: number) => {
      const getStatusLabel = (s: number) => detailStatusLabel(s);
      const getAuditStatusLabel = (ast: number) => detailStatusLabel(ast);

      const baseCols = [
        String(idx + 1),
        getStatusLabel(r.fillStatus),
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
        const fileNames = fileString.split(", ");
        fileNames.forEach((file: string) => {
          if (file.trim()) {
            const patientName = r.data.PATIENT_NAME || "未名";
            const disDate = r.data.DISCHARGE_DATE || r.data.ADMIT_DATE || "无出院日";
            const projName = r.data.PROJECT_NAME || "未提项目";
            const folderName = `${patientName}_${disDate}_${projName}`;
            attachments.push({
              name: file.trim(),
              recordInfo: `患者姓名：${patientName}，出院时间：${disDate}`,
              folderName
            });
          }
        });
      }
    });

    try {
      const title = (task ? task.name : "填报明细");
      const zipName = `${title}_${modeLabel}数据导出.zip`;
      const excelName = `${title}_明细表.xlsx`;
      await downloadZipWithExcel(zipName, excelName, headers, rows, attachments);
      toast("导出打包成功！开始下载...", "success");
    } catch (e) {
      toast("压缩打包导出失败，请重试", "error");
      console.error(e);
    }
  };

  const handleUpload = () => {
    const defaultFile = new File(["demo-binary-data"], `【${task?.name || "科室"}】申报明细及佐证材料.xlsx`, {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });
    setUploadFile(defaultFile);
    setIsUploadModalOpen(true);
  };

  const handleConfirmUpload = () => {
    if (!taskId) return;
    if (parsedResults && parsedResults.length > 0) {
      parsedResults.forEach(r => {
        mockApi.saveTaskDetailRecord(taskId, r);
      });
    } else {
      // 默认演示表格数据写入：将该任务所有明细记录设为已填报，并预置合规申诉与佐证材料
      records.forEach((record, idx) => {
        if (record.fillStatus === 3 || record.fillStatus === 4 || record.fillStatus === 6) return;
        mockApi.saveDetailDraft(taskId, record.id, {
          IS_APPEAL: idx % 2 === 0 ? "申诉" : "不申诉",
          APPEAL_REASON: "经科室核实，该诊疗项目及耗材使用合规，已附相关诊疗佐证材料。",
        }, role);
      });
    }
    setParsedResults([]);
    setIsUploadModalOpen(false);
    setTaskParsing(taskId, true);
    toast("申报数据上传成功，当前数据解析更新中，请稍候", "warning");
    fetchData();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      setUploadFile(file);
      toast("正在读取并解析上传的申报文件...", "info");
      
      try {
        const result = await parseUploadFile(file, template?.fields || [], records);
        if (result.list && result.list.length > 0) {
          setParsedResults(result.list);
          toast(`已成功识别并匹配 ${result.list.length} 条表格明细数据`, "success");
        }
      } catch (err) {
        console.error(err);
        toast("解析导入文件发生非预期错误", "error");
      }
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleBatchFill = () => {
    if (selectedIds.length === 0) {
      toast("请先选择数据", "info");
      return;
    }
    setFillForm({
      confirm: "",
      opinion: "",
      evidence: [],
      remark: ""
    });
    setAiPanelOpen(false);
    setFillModal({ show: true, record: null, isBatch: true });
  };

  const handleSaveFill = () => {
    if (fillForm.confirm === "APPEAL" && !fillForm.opinion) {
      toast("申诉时，申诉原因必填", "error");
      return;
    }

    const patch = {
      IS_APPEAL: fillForm.confirm === "APPEAL" ? "申诉" : (fillForm.confirm === "NO_APPEAL" ? "不申诉" : ""),
      APPEAL_REASON: fillForm.opinion,
      APPEAL_ATTACHMENT: fillForm.evidence.join(", "),
      APPEAL_REMARK: fillForm.remark,
    };
    const targets = fillModal.isBatch ? records.filter((record) => selectedIds.includes(record.id)) : [fillModal.record];
    const failures: string[] = [];
    targets.forEach((record) => {
      if (!record) return;
      const result = mockApi.saveDetailDraft(taskId!, record.id, patch, role);
      if (!result.ok && result.reason) failures.push(result.reason);
    });
    if (failures.length > 0) toast(failures[0], "error");
    else toast(fillModal.isBatch ? `批量填报完成，共 ${targets.length} 条` : "填报保存成功", "success");

    setFillModal({ show: false, record: null, isBatch: false });
    setSelectedIds([]);
    fetchData();
  };




  const executeConfirmAction = () => {
    if (confirmModal.type === "no_appeal") {
      selectedIds.forEach(id => {
        const record = records.find(r => r.id === id);
        if (record) {
          mockApi.saveDetailDraft(taskId!, record.id, { IS_APPEAL: "不申诉", APPEAL_REASON: "" }, role);
        }
      });
      toast("操作成功", "success");
    } else if (confirmModal.type === "delete") {
      const removed = mockApi.deleteTaskDetailRecords(taskId!, selectedIds);
      toast(removed.ok ? "删除成功" : (removed.reason || "删除失败"), removed.ok ? "success" : "error");
    } else if (confirmModal.type === "remind") {
      toast("催办通知已发送", "success");
    } else if (confirmModal.type === "upload_success") {
      if (parsedResults && parsedResults.length > 0) {
        parsedResults.forEach(r => {
          mockApi.saveTaskDetailRecord(taskId!, r);
        });
      }
      setParsedResults([]);
      if (taskId) {
        setTaskParsing(taskId, true);
        toast("申报数据已上传确认，当前数据解析更新中，请稍候", "warning");
      }
    } else if (confirmModal.type === "read") {
      if (!taskId) return;
      const departmentNames = isSecretaryRole(role) ? getVisibleDepartmentNames(role) : null;
      const result = mockApi.confirmDepartmentRead(taskId, departmentNames, role);
      toast(result.ok ? (result.completed ? "全部有效科室已读，任务已完成（待管理员结束）" : "确认已读成功") : (result.reason || "确认失败"), result.ok ? "success" : "error");
    }
    
    setConfirmModal({ show: false, type: "", title: "", content: "" });
    setSelectedIds([]);
    fetchData();
  };

  if (loading) return (
    <div className="h-full flex items-center justify-center bg-[#f8fafc]">
      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 border-4 border-blue-500/20 border-t-blue-500 rounded-full animate-spin" />
        <span className="text-sm text-slate-500 font-medium">加载中...</span>
      </div>
    </div>
  );

  if (!task) return (
    <div className="h-full flex items-center justify-center bg-[#f8fafc]">
      <div className="text-center space-y-4">
        <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto text-slate-400">
          <AlertCircle className="w-8 h-8" />
        </div>
        <div>
          <p className="text-lg font-bold text-slate-800">未找到任务</p>
          <p className="text-sm text-slate-500">该任务可能已被删除或ID不正确</p>
        </div>
        <Button onClick={handleBack} variant="outline" className="border-slate-200">返回列表</Button>
      </div>
    </div>
  );

  if (!template) return (
    <div className="h-full flex items-center justify-center bg-[#f8fafc]">
      <div className="text-center space-y-4">
        <div className="w-16 h-16 bg-amber-50 rounded-full flex items-center justify-center mx-auto text-amber-500">
          <FileText className="w-8 h-8" />
        </div>
        <div>
          <p className="text-lg font-bold text-slate-800">模板配置异常</p>
          <p className="text-sm text-slate-500">该任务关联的填报模板不存在</p>
        </div>
        <Button onClick={handleBack} variant="outline" className="border-slate-200">返回列表</Button>
      </div>
    </div>
  );

  if (task && isParsing(task.id)) {
    return (
      <div className="flex flex-col h-full bg-[#f8fafc] overflow-hidden">
        {/* Header */}
        <div className="bg-white border-b border-slate-200 px-6 py-4 shrink-0 shadow-sm z-10">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button 
                onClick={handleBack}
                className="p-1.5 hover:bg-slate-50 rounded-lg transition-colors border border-slate-200 shadow-sm cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5 text-slate-600" />
              </button>
              <div className="flex items-center gap-3">
                <h1 className="text-lg font-bold text-slate-800">{task.name}</h1>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                  数据解析更新中
                </span>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={handleBack}>
              返回
            </Button>
          </div>
        </div>

        <div className="flex-1 p-8 flex flex-col items-center justify-center text-center max-w-lg mx-auto">
          <div className="w-16 h-16 bg-amber-50 text-amber-500 rounded-full flex items-center justify-center mb-5 border border-amber-200 shadow-sm animate-pulse">
            <Clock className="w-8 h-8 text-amber-600 animate-spin" />
          </div>
          <h2 className="text-xl font-bold text-slate-800 mb-2">当前数据解析更新中，请稍候</h2>
          <p className="text-slate-500 text-sm mb-6 leading-relaxed">
            任务【{task.name}】上传的申报数据正在进行解析校验与更新，在数据更新完成前暂不允许查看或编辑填报明细。
          </p>
          <div className="flex items-center gap-3">
            <Button variant="primary" onClick={handleBack}>
              返回任务填报列表
            </Button>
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
    );
  }

  const isDeductionTask = isPublicityTask(task);

  // Dynamic Columns
  const dynamicCols = template.fields
    .filter(f => f.isShow !== false && (isManagementRole(role) || !f.adminVisible))
    .map(f => ({
      key: `data.${f.name}`,
      title: f.displayName || f.comment,
      width: f.length > 100 ? "200px" : "120px",
      render: (r: any) => {
        const val = r.data[f.name];
        if (f.name === "VIOLATION_AMOUNT") return val ? `¥${Number(val).toFixed(2)}` : "-";
        if (f.name === "APPEAL_ATTACHMENT") {
          return val ? <span className="text-blue-600 hover:underline cursor-pointer">{val}</span> : "-";
        }
        return val || "-";
      }
    }));

  const getStatusBadge = (status: number) => (
    <Badge status={detailStatusTone(status)}>{detailStatusLabel(status)}</Badge>
  );

  const fixedCols = isDeductionTask ? [] : [
    {
      key: "status_col",
      title: "状态",
      fixed: "right" as const,
      fixedOffset: "300px",
      width: "100px",
      render: (r: any) => getStatusBadge(r.fillStatus)
    },
    {
      key: "action",
      title: "操作",
      fixed: "right" as const,
      width: "300px",
      render: (r: any) => {
            const isViewOnlyStatus = [3, 4, 6].includes(Number(r.fillStatus));
            const isReadonlyRow = isReadOnly || isViewOnlyStatus;
            
            return (
              <div className="flex items-center gap-1">
                {isReadonlyRow ? (
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => handleRowFill(r, true)}
                    className="text-blue-600 hover:text-blue-700 font-medium px-2"
                  >
                    查看
                  </Button>
                ) : (
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    disabled={isReadOnly}
                    onClick={() => {
                      if (!isReadOnly) {
                        handleRowFill(r, false);
                      }
                    }}
                    className={cn(
                      "font-medium px-2", 
                      isReadOnly ? "text-slate-400 opacity-50 cursor-not-allowed" : "text-blue-600 hover:text-blue-700"
                    )}
                  >
                    填报
                  </Button>
                )}
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={() => setPatient360Modal({ show: true, record: r })}
              className="text-blue-600 font-medium px-2"
            >
              患者360
            </Button>
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={() => navigate(`/task-fill-report/departments/fill-report/charge-details?recordId=${r.id}`)} 
              className="text-blue-600 font-medium px-2"
            >
              收费明细
            </Button>
            {r.fillStatus === 3 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setRejectOpinionModal({ show: true, opinion: r.reviewOpinion })}
                className="text-red-500 hover:text-red-700 font-medium px-2"
              >
                审核意见
              </Button>
            )}
          </div>
        );
      }
    }
  ];

  const computedColumns = template ? [
    { key: "index", title: "序号", width: "50px", render: (_:any, index: number) => index + 1 },
    ...configurableColumns
      .filter(item => item.visible)
      .map(item => dynamicCols.find(d => d.key === item.key)!)
      .filter(Boolean),
    ...fixedCols
  ] : [];

  return (
    <div className="flex flex-col h-full bg-[#f8fafc] overflow-hidden">
      <input type="file" className="hidden" ref={fileInputRef} onChange={handleFileChange} accept=".xlsx,.zip" />
      {/* Header */}
      <div className="bg-white border-b border-slate-200 px-6 py-4 shrink-0 shadow-sm z-10">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-4">
            <button 
              onClick={handleBack}
              className="p-1.5 hover:bg-slate-50 rounded-lg transition-colors border border-slate-200 shadow-sm"
            >
              <ChevronLeft className="w-5 h-5 text-slate-600" />
            </button>
            <div className="flex items-center gap-3">
              <h1 className="text-lg font-bold text-slate-800">{task.name}</h1>
              <Badge status={workflowStatusTone(task.status)}>
                {workflowStatusLabel(task.status)}
              </Badge>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            {!isReadOnly && !isDeductionTask && (
              <>
                <Button variant="outline" onClick={handleWithdrawTask}>撤回</Button>
                <Button onClick={handleSubmitTask} className="bg-blue-600 hover:bg-blue-700 shadow-md">
                  <Send className="w-4 h-4 mr-2" /> 提交审核
                </Button>
              </>
            )}
            {canConfirmRead && (
              <Button onClick={() => setConfirmModal({
                show: true,
                type: "read",
                title: "确认已读",
                content: "确认后表示已阅读本次院内扣减明细并接受扣减结果，是否继续？"
              })} className="bg-blue-600 hover:bg-blue-700 shadow-md">
                <CheckCircle2 className="w-4 h-4 mr-2" /> 确认已读
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 p-6 overflow-hidden flex flex-col gap-4">
        {/* Toolbar & Filters */}
        <div className="flex flex-col gap-0 bg-white rounded-xl shadow-sm border border-slate-200">
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-4">
              {!isDeductionTask && (
                <div className="bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-100">
                  <span className="text-blue-600 text-xs font-bold">已选 {selectedIds.length} 项</span>
                </div>
              )}
              {!isDeductionTask && (
                <div className="flex items-center gap-3">
                  <span className="text-xs font-medium text-slate-500">填报状态</span>
                  <Select
                    multiple
                    allowClear
                    value={filter.statuses}
                    onChange={vals => setFilter(fillFilter(Array.isArray(vals) ? vals.map(String) : []))}
                    placeholder="请选择状态"
                    options={[0, 1, 2, 6, 3, 4, 5].map(code => ({
                      label: detailStatusLabel(code), value: detailStatusLabel(code),
                    }))}
                    className="w-56"
                  />
                  <label className="flex items-center gap-1.5 text-sm text-slate-700 cursor-pointer whitespace-nowrap">
                    <input type="checkbox" checked={filter.pendingOnly}
                      onChange={event => setFilter(fillFilter(event.target.checked))} />
                    只看待处理
                  </label>
                </div>
              )}
            </div>
            
            <div className="flex items-center gap-3">
              <Button variant="outline" size="sm" onClick={() => setShowFilter(!showFilter)} className={`text-slate-600 ${showFilter ? 'bg-slate-50 ring-2 ring-blue-500/20 border-blue-500' : ''}`}>
                <Filter className="w-4 h-4 mr-1.5" /> 筛选
              </Button>
              {!isReadOnly && !isDeductionTask && (
                <>
                  <Button variant="primary" size="sm" onClick={handleBatchFill} className="shadow-sm">
                    <CheckCircle2 className="w-4 h-4 mr-1.5" /> 批量填报
                  </Button>
                  <Button variant="outline" size="sm" onClick={handleDownload} className="text-blue-600 shadow-sm border-blue-200 hover:bg-blue-50 h-8 px-3">
                    下载数据
                  </Button>
                  <Button variant="outline" size="sm" onClick={handleUpload} className="text-blue-600 shadow-sm border-blue-200 hover:bg-blue-50 h-8 px-3">
                    上传申报
                  </Button>
                </>
              )}
              {isDeductionTask && (
                <Button variant="outline" size="sm" onClick={handleDownload} className="text-blue-600 shadow-sm border-blue-200 hover:bg-blue-50 h-8 px-3">
                  下载数据
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => setIsColumnSettingsOpen(true)} className="text-slate-500 shadow-sm border-slate-200 hover:bg-slate-50 h-8 w-8 p-0 flex items-center justify-center rounded" title="列表设置">
                <Settings className="w-4 h-4" />
              </Button>
            </div>
          </div>

          <AnimatePresence>
            {showFilter && (
              <motion.div 
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <div className="px-4 py-3 border-t border-slate-100 flex flex-wrap items-center gap-4 bg-slate-50/50">
                  {template.fields.filter(f => f.isQueryable && (isManagementRole(role) || !f.adminVisible)).map(f => {
                    const isAppeal = 
                      f.name === "IS_APPEAL" || 
                      f.mappedStandardField === "IS_APPEAL" || 
                      (f.comment && f.comment.includes("申诉")) || 
                      (f.displayName && f.displayName.includes("申诉"));

                    return (
                      <div key={f.id} className="flex items-center gap-2">
                        <span className="text-xs font-medium text-slate-500 whitespace-nowrap">{f.displayName || f.comment || f.name}</span>
                        {isAppeal ? (
                          <div className="w-36">
                            <Select
                              size="sm"
                              value={searchValues[f.name] || ""}
                              onChange={(val) => setSearchValues(prev => ({ ...prev, [f.name]: String(val || "") }))}
                              options={[
                                { label: "全部", value: "" },
                                { label: "申诉", value: "申诉" },
                                { label: "不申诉", value: "不申诉" },
                                { label: "空白", value: "空白" }
                              ]}
                              placeholder="请选择"
                            />
                          </div>
                        ) : (
                          <input 
                            type="text" 
                            placeholder={`请输入${f.displayName || f.comment || f.name}`}
                            value={searchValues[f.name] || ""}
                            onChange={(e) => setSearchValues(prev => ({ ...prev, [f.name]: e.target.value }))}
                            className="px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm w-44 focus:ring-2 focus:ring-blue-500/20 focus:outline-none focus:border-blue-500"
                          />
                        )}
                      </div>
                    );
                  })}
                  <div className="flex items-center gap-2 ml-auto">
                    <Button 
                      variant="primary" 
                      size="sm" 
                      className="px-5" 
                      onClick={() => {
                        setAppliedSearch({ ...searchValues });
                        toast("查询成功", "success");
                      }}
                    >
                      <Search className="w-4 h-4 mr-1.5"/>
                      查询
                    </Button>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      className="px-5" 
                      onClick={() => { 
                        setSearchValues({});
                        setAppliedSearch({});
                        setFilter(fillFilter(false));
                        toast("重置成功", "success"); 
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

        {/* Table Area */}
        <div className="flex-1 bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden flex flex-col">
          <div className="flex-1 overflow-auto">
            <Table<any>
              columns={computedColumns}
              data={filteredRecords}
              rowKey={(r) => r.id}
              selectable={!isReadOnly && !isDeductionTask}
              selectedRowKeys={selectedIds}
              onSelectChange={(keys) => setSelectedIds(keys as string[])}
            />
          </div>
        </div>
      </div>

      {/* Fill Drawer */}
      <Drawer
        isOpen={fillModal.show}
        onClose={() => setFillModal({ show: false, record: null, isBatch: false })}
        title={
          <div className="flex items-center gap-2">
            <span>{(isReadOnly || fillModal.isViewOnly) ? "查看填报详情" : (fillModal.isBatch ? `批量填报 (${selectedIds.length}项)` : "数据填报")}</span>
            {!fillModal.isBatch && fillModal.record && (
              getStatusBadge(fillModal.record.fillStatus)
            )}
          </div>
        }
        size={aiPanelOpen && !fillModal.isBatch ? undefined : "xl"}
        width={aiPanelOpen && !fillModal.isBatch ? "w-[1180px] max-w-[96vw]" : undefined}
        placement="right"
        bodyClassName="overflow-hidden flex flex-col"
        extra={!fillModal.isBatch ? (
          <AiDrawerActions
            showFill={false}
            fillDisabled
            filling={false}
            expanded={aiPanelOpen}
            onToggle={() => setAiPanelOpen((open) => !open)}
            toggleNoun="结果"
          />
        ) : null}
      >
        <AiSplitBody
          expanded={aiPanelOpen && !fillModal.isBatch}
          analysis={fillModal.record?.aiAnalysis}
          idleHint="暂无 AI 分析结果。本页仅可查看，不能触发 AI 填报。"
          onPreviewFile={(fileName, content) => {
            const blob = new Blob([`${fileName}\n\n${content}`], { type: "text/plain;charset=utf-8" });
            window.open(URL.createObjectURL(blob), "_blank");
          }}
          left={
          <div className="space-y-6 px-6 py-6">
            {!fillModal.isBatch && fillModal.record && (
              <div className="bg-slate-50/80 p-5 rounded-xl border border-slate-200/80 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-md bg-blue-100/80 text-blue-600 flex items-center justify-center">
                      <FileText className="w-3.5 h-3.5" />
                    </div>
                    <p className="text-sm font-bold text-slate-800 tracking-tight">数据基本信息</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4 text-[13px]">
                  {[
                    "HOSPITAL_NO",
                    "PATIENT_NAME",
                    "ADMIT_DATE",
                    "DISCHARGE_DATE",
                    "PROJECT_NAME",
                    "VIOLATION_AMOUNT",
                    "VIOLATION_DESC"
                  ].map(fieldName => {
                    const field = template.fields.find(f => f.name === fieldName);
                    if (!field) return null;
                    const isFullWidth = fieldName === "VIOLATION_DESC";
                    const val = fillModal.record?.data[fieldName];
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
              </div>
            )}

            <div className="space-y-5 bg-white p-5 rounded-xl border border-slate-200/80">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <div className="w-2 h-4 bg-blue-600 rounded-full" />
                <h4 className="text-sm font-bold text-slate-800">申诉填报信息</h4>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700 flex items-center gap-1">
                  是否申诉 <span className="text-rose-500">*</span>
                </label>
                <div className="flex gap-4 max-w-md">
                  <button 
                    disabled={isReadOnly || fillModal.isViewOnly}
                    onClick={() => setFillForm({...fillForm, confirm: "APPEAL"})}
                    className={cn(
                      "flex-1 py-2.5 px-4 rounded-lg border transition-all flex items-center justify-center gap-2 font-medium text-sm",
                      fillForm.confirm === "APPEAL" 
                        ? "border-blue-500 bg-blue-50/80 text-blue-700 shadow-sm ring-1 ring-blue-500/20" 
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                    )}
                  >
                    <CheckCircle2 className="w-4 h-4 text-blue-600" />
                    <span>申诉</span>
                  </button>
                  <button 
                    disabled={isReadOnly || fillModal.isViewOnly}
                    onClick={() => setFillForm({...fillForm, confirm: "NO_APPEAL"})}
                    className={cn(
                      "flex-1 py-2.5 px-4 rounded-lg border transition-all flex items-center justify-center gap-2 font-medium text-sm",
                      fillForm.confirm === "NO_APPEAL" 
                        ? "border-slate-700 bg-slate-700 text-white shadow-md" 
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                    )}
                  >
                    <X className="w-4 h-4" />
                    <span>不申诉</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700">
                  申诉原因 {fillForm.confirm === "APPEAL" && <span className="text-rose-500">*</span>}
                </label>
                <textarea 
                  disabled={isReadOnly || fillModal.isViewOnly}
                  className="w-full h-28 px-4 py-2.5 bg-slate-50/60 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none focus:border-blue-500 transition-all placeholder:text-slate-300 resize-none text-slate-700"
                  placeholder={fillForm.confirm === "APPEAL" ? "请详细叙述申诉理由与临床诊疗依据..." : "可选填申诉或不申诉说明..."}
                  value={fillForm.opinion}
                  onChange={(e) => setFillForm({...fillForm, opinion: e.target.value})}
                />
              </div>

              {/* 申诉附件仅在单条填报时显示 */}
              {!fillModal.isBatch && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-bold text-slate-700">申诉附件</label>
                    <span className="text-xs text-slate-400">支持 PDF, JPG, PNG, DOCX (≤20MB)</span>
                  </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {fillForm.evidence.map((fileName, i) => {
                    const isImg = /\.(jpg|jpeg|png)$/i.test(fileName);
                    const isPdf = /\.pdf$/i.test(fileName);
                    const isWord = /\.(doc|docx)$/i.test(fileName);
                    
                    return (
                      <div key={i} className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200/80 rounded-xl group transition-all hover:bg-white hover:border-blue-300 hover:shadow-sm">
                        <div
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3"
                          onClick={() => previewEvidenceFile(fileName, fillModal.record)}
                          title="点击预览"
                        >
                          <div className={cn(
                            "w-9 h-9 rounded-lg flex items-center justify-center shrink-0 shadow-sm",
                            isImg ? "bg-blue-50 text-blue-500" : 
                            isPdf ? "bg-rose-50 text-rose-500" : 
                            isWord ? "bg-indigo-50 text-indigo-500" : "bg-slate-100 text-slate-500"
                          )}>
                            {isImg ? <ImageIcon className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                          </div>
                          <div className="flex flex-col min-w-0">
                            <span className="text-xs font-bold text-slate-700 truncate group-hover:text-blue-600 group-hover:underline" title={fileName}>{fileName}</span>
                            <span className="text-[11px] text-slate-400 font-medium">1.2 MB • 点击预览</span>
                          </div>
                        </div>
                        {!isReadOnly && !fillModal.isViewOnly && (
                          <button 
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              setFillForm({...fillForm, evidence: fillForm.evidence.filter((_, idx) => idx !== i)});
                            }}
                            className="p-1 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all opacity-0 group-hover:opacity-100 ml-1"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {!isReadOnly && !fillModal.isViewOnly && fillForm.evidence.length < 5 && (
                  <button 
                    onClick={() => {
                      let patientName = "张三";
                      let dischargeDate = "2024-03-10";
                      let projectName = "血常规";
                      if (!fillModal.isBatch && fillModal.record?.data) {
                        patientName = fillModal.record.data.PATIENT_NAME || "张三";
                        dischargeDate = fillModal.record.data.DISCHARGE_DATE || fillModal.record.data.ADMIT_DATE || "2024-03-10";
                        projectName = fillModal.record.data.PROJECT_NAME || "项目";
                      } else if (fillModal.isBatch && selectedIds.length > 0) {
                        const firstRec = records.find(r => r.id === selectedIds[0]);
                        if (firstRec && firstRec.data) {
                          patientName = firstRec.data.PATIENT_NAME || "张三";
                          dischargeDate = firstRec.data.DISCHARGE_DATE || firstRec.data.ADMIT_DATE || "2024-03-10";
                          projectName = firstRec.data.PROJECT_NAME || "项目";
                        }
                      }
                      const sources = ["出院小结", "入院记录", "手术记录", "检查报告", "医嘱单"];
                      const exts = [".pdf", ".docx", ".png", ".jpg", ".doc"];
                      const index = fillForm.evidence.length;
                      const src = sources[index % sources.length];
                      const ext = exts[index % exts.length];
                      const nextFile = `${patientName}_${dischargeDate}_${projectName}_${src}${ext}`;
                      setFillForm({...fillForm, evidence: [...fillForm.evidence, nextFile]});
                    }}
                    className="w-full py-4 border-2 border-dashed border-slate-200 rounded-xl flex items-center justify-center gap-2 text-slate-500 hover:border-blue-400 hover:bg-blue-50/50 hover:text-blue-600 transition-all group mt-2"
                  >
                    <Upload className="w-4 h-4 text-slate-400 group-hover:text-blue-500" />
                    <span className="text-xs font-semibold">点击上传新附件 (支持 PDF, JPG, PNG, DOCX)</span>
                  </button>
                )}
              </div>
              )}

              <div className="space-y-2 pt-1">
                <label className="text-sm font-bold text-slate-700">
                  申诉备注
                </label>
                <textarea 
                  disabled={isReadOnly || fillModal.isViewOnly}
                  className="w-full h-24 px-4 py-2.5 bg-slate-50/60 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none focus:border-blue-500 transition-all placeholder:text-slate-300 resize-none text-slate-700"
                  placeholder="可在此补充申诉备注说明..."
                  value={fillForm.remark}
                  onChange={(e) => setFillForm({...fillForm, remark: e.target.value})}
                />
              </div>
            </div>

          </div>
          }
          footer={
          <div className="flex shrink-0 justify-end gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4">
            <Button variant="ghost" onClick={() => setFillModal({ show: false, record: null, isBatch: false })} className="px-6">取消</Button>
            {!isReadOnly && !fillModal.isViewOnly && (
              <Button onClick={handleSaveFill} className="bg-blue-600 hover:bg-blue-700 shadow-sm px-8">确定</Button>
            )}
          </div>
          }
        />
      </Drawer>

      {/* Confirm Action Modal */}
      <Modal
        isOpen={confirmModal.show}
        onClose={() => setConfirmModal({ show: false, type: "", title: "", content: "" })}
        title={confirmModal.title}
        width="max-w-[400px]"
      >
        <div className="py-4 space-y-6">
          <div className="flex items-start gap-4">
            <div className={cn(
              "w-10 h-10 rounded-full flex items-center justify-center shrink-0 shadow-sm",
              confirmModal.type === "delete" ? "bg-rose-50 text-rose-600" : "bg-blue-50 text-blue-600"
            )}>
              <AlertCircle className="w-5 h-5" />
            </div>
            <p className="text-slate-600 text-[13px] leading-relaxed py-1">
              {confirmModal.content}
            </p>
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setConfirmModal({ show: false, type: "", title: "", content: "" })}>取消</Button>
            <Button 
              onClick={executeConfirmAction} 
              className={confirmModal.type === "delete" ? "bg-rose-600 hover:bg-rose-700" : "bg-blue-600 hover:bg-blue-700"}
            >
              继续
            </Button>
          </div>
        </div>
      </Modal>

      {/* Dept Change Modal */}
      <Modal
        isOpen={deptModal}
        onClose={() => setDeptModal(false)}
        title="实际科室变更"
        width="max-w-[450px]"
      >
        <div className="space-y-4 py-4">
          <div className="bg-blue-50 p-4 rounded-xl text-blue-800 text-xs border border-blue-100 flex gap-3">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <p>更改实际科室后，数据将流转至目标科室的医保秘书进行填报。终态明细不能切换科室；待审核明细切换后会退回未提交状态。</p>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-700">选择目标科室</label>
            <div className="relative">
              <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <select className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none appearance-none cursor-pointer">
                <option value="">请选择目标科室</option>
                {Object.entries(DEPARTMENTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-6">
            <Button variant="ghost" onClick={() => setDeptModal(false)}>取消</Button>
            <Button onClick={() => { 
              toast("变更提交成功", "success"); 
              setDeptModal(false); 
              setSelectedIds([]); 
            }}>确认变更</Button>
          </div>
        </div>
      </Modal>

      {/* Assign Modal */}
      <Modal
        isOpen={assignModal}
        onClose={() => { setAssignModal(false); setAssignTarget(""); }}
        title="任务转派"
        width="max-w-[450px]"
      >
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-700">选择转派人员</label>
            <div className="relative">
              <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <select 
                value={assignTarget}
                onChange={(e) => setAssignTarget(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none appearance-none cursor-pointer"
              >
                <option value="">请选择填报人</option>
                <option value="1">张医生 (内科)</option>
                <option value="2">李医生 (外科)</option>
                <option value="3">王护士 (急诊)</option>
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-6">
            <Button variant="ghost" onClick={() => { setAssignModal(false); setAssignTarget(""); }}>取消</Button>
            <Button onClick={() => { 
              if (!assignTarget) {
                toast("请选择转派人员", "error");
                return;
              }
              toast("转派成功", "success"); 
              setAssignModal(false); 
              setAssignTarget("");
              setSelectedIds([]); 
            }}>确认转派</Button>
          </div>
        </div>
      </Modal>

      {/* History Modal */}
      <Modal
        isOpen={historyModal}
        onClose={() => setHistoryModal(false)}
        title="填报/审核记录"
        width="max-w-[600px]"
      >
        <div className="py-2 space-y-6 max-h-[500px] overflow-auto pr-2">
          {[1, 2].map((_, i) => (
            <div key={i} className="relative pl-8 border-l-2 border-slate-100 space-y-4 pb-6 last:pb-2">
              <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-white border-2 border-blue-500 flex items-center justify-center">
                <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">{i === 0 ? "填报记录" : "审核记录"}</span>
                  <span className="text-[10px] text-slate-400 font-mono">2024-05-12 10:30:15</span>
                </div>
                <div className="bg-slate-50/50 p-3 rounded-lg text-xs space-y-2">
                  <div className="flex items-start gap-2">
                    <span className="text-slate-400 shrink-0">结果：</span>
                    <span className={cn("font-bold", i === 0 ? "text-blue-600" : "text-rose-500")}>{i === 0 ? "申诉" : "驳回重填"}</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-slate-400 shrink-0">意见：</span>
                    <span className="text-slate-700 leading-relaxed">
                      {i === 0 ? "该患者住院期间确实使用了相关耗材，且医嘱记录完整，附件附带了手术报告单，请复核。" : "申诉理由不够充分，手术报告单中的耗材序列号与申报不符，请重新核对后再行提交。"}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 rounded-full bg-slate-200 flex items-center justify-center text-[10px] font-bold text-slate-500">
                    {i === 0 ? "张" : "王"}
                  </div>
                  <span className="text-[11px] text-slate-500 font-medium">{i === 0 ? "张科员" : "王主任"}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="flex justify-end pt-4">
          <Button onClick={() => setHistoryModal(false)}>关闭</Button>
        </div>
      </Modal>

      {/* Patient 360 Modal */}
      <Modal
        isOpen={patient360Modal.show}
        onClose={() => setPatient360Modal({ show: false, record: null })}
        title="提示"
        width="max-w-[400px]"
      >
        <div className="py-4 space-y-6">
          <div className="flex items-start gap-4">
            <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 shadow-sm bg-blue-50 text-blue-600">
              <AlertCircle className="w-5 h-5" />
            </div>
            <p className="text-slate-600 text-[13px] leading-relaxed py-1">
              即将跳转打开患者全息视图对应就诊记录
            </p>
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setPatient360Modal({ show: false, record: null })}>取消</Button>
            <Button 
              onClick={() => {
                toast("正在为您跳转...", "success");
                setPatient360Modal({ show: false, record: null });
              }} 
              className="bg-blue-600 hover:bg-blue-700"
            >
              确认
            </Button>
          </div>
        </div>
      </Modal>

      {/* Reject Opinion Modal */}
      <Modal
        isOpen={rejectOpinionModal.show}
        onClose={() => setRejectOpinionModal({ show: false, opinion: "" })}
        title="审核意见"
        width="max-w-[500px]"
      >
        <div className="py-4">
          <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 min-h-[100px] text-sm text-slate-700 whitespace-pre-wrap">
            {rejectOpinionModal.opinion || "暂无审核意见"}
          </div>
          <div className="flex justify-end pt-5">
            <Button onClick={() => setRejectOpinionModal({ show: false, opinion: "" })} className="px-6 bg-blue-600 hover:bg-blue-700 text-white border-0">
              我知道了
            </Button>
          </div>
        </div>
      </Modal>

      {/* 上传申报弹窗 */}
      <Modal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        title="上传申报数据"
        width="max-w-md"
        footer={
          <>
            <Button variant="outline" onClick={() => setIsUploadModalOpen(false)}>
              取消
            </Button>
            <Button variant="primary" onClick={handleConfirmUpload}>
              确认上传
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4 text-sm py-3">
          <div className="border border-slate-200 bg-slate-50/80 rounded-lg p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-200">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div className="text-left truncate">
                <div className="text-xs font-semibold text-slate-800 truncate" title={uploadFile?.name || "申报明细及佐证材料.xlsx"}>
                  {uploadFile?.name || "申报明细及佐证材料.xlsx"}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  512 KB
                </div>
              </div>
            </div>
            <Button size="sm" variant="outline" className="shrink-0 h-8 px-2.5 text-xs text-slate-600 hover:bg-white" onClick={() => fileInputRef.current?.click()}>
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
        onConfirm={(updated) => {
          setConfigurableColumns(updated);
          setIsColumnSettingsOpen(false);
          toast("列表设置已保存", "success");
        }}
      />
    </div>
  );
}
