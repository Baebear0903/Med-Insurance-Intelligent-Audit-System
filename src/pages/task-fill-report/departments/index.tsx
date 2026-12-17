import React, { useState, useEffect, useRef } from "react";
import { ColumnSettingsModal, ColumnItem } from "@/src/components/ColumnSettingsModal";
import { 
  Search, 
  Filter, 
  Settings, 
  AlertCircle, 
  RotateCcw, 
  FileText,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileSearch,
  MessageSquare,
  FileSpreadsheet} from "lucide-react";
import { Table, Column } from "@/src/components/ui/Table";
import { Badge } from "@/src/components/ui/Badge";
import { Button } from "@/src/components/ui/Button";
import { Select } from "@/src/components/ui/Select";
import { Pagination } from "@/src/components/ui/Pagination";
import { Modal } from "@/src/components/ui/Modal";
import { toast } from "@/src/components/ui/Toast";
import { isPublicityTask, mockApi, Task } from "@/src/lib/mockData";
import { DEPARTMENTS, Role, SUBTASK_STATUS, isSecretaryRole, workflowStatusLabel, workflowStatusTone } from "@/src/lib/constants";
import { deriveSubtaskStatus } from "@/src/lib/auditStateMachine";
import { canSeeDispatchDepartment, getVisibleDepartmentNames } from "@/src/lib/medicalSecretaryStore";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "@/src/lib/utils";
import { downloadZipWithExcel } from "@/src/lib/exportUtils";

import { useUser } from "@/src/lib/userContext";
import { setTaskParsing } from "@/src/lib/taskParsingStore";

function isPastDue(dueDate?: string): boolean {
  if (!dueDate) return false;
  const day = dueDate.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return day < today;
}

function summarizeFillKpis(tasks: Array<Task & { subtaskStatus?: string }>, role: Role) {
  const names = isSecretaryRole(role) ? (getVisibleDepartmentNames(role) ?? []) : null;
  const stats = { filling: 0, overdue: 0, pendingFill: 0, inReview: 0, completed: 0, rejected: 0 };
  tasks.forEach((task) => {
    const displayed = names && task.subtaskStatus ? task.subtaskStatus : task.status;
    if (displayed === "COMPLETE" || displayed === "END") stats.completed += 1;
    if (displayed === "FILLING" || displayed === "PUBLISH") {
      stats.filling += 1;
      if (isPastDue(task.dueDate)) stats.overdue += 1;
    }
    if (isPublicityTask(task)) return;
    const details = mockApi.getTaskDetailRecords(task.id, false).filter((detail: any) => {
      if (detail.isRemoved) return false;
      if (names && !names.includes(detail.data?.DISPATCH_DEPT)) return false;
      return true;
    });
    details.forEach((detail: any) => {
      const status = Number(detail.fillStatus);
      if (status === 0 || status === 1 || status === 2) stats.pendingFill += 1;
      if (status === 6) stats.inReview += 1;
      if (status === 5) stats.rejected += 1;
    });
  });
  return stats;
}

// ... scroll down to TaskFillReport component
export function TaskFillReport() {
  const [isColumnSettingsOpen, setIsColumnSettingsOpen] = useState(false);
  const [configurableColumns, setConfigurableColumns] = useState<ColumnItem[]>([
    { key: "name", title: "任务名称", visible: true },
    { key: "templateName", title: "模板名称", visible: true },
    { key: "departmentId", title: "下发科室", visible: true },
    { key: "status", title: "任务状态", visible: true },
    { key: "creator", title: "任务创建人", visible: true },
    { key: "dueDate", title: "截止时间", visible: true }
  ]);

  const { role } = useUser();
  const [fillKpi, setFillKpi] = useState({ filling: 0, overdue: 0, pendingFill: 0, inReview: 0, completed: 0, rejected: 0 });
  
  const [tasks, setTasks] = useState<Task[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [searchText, setSearchText] = useState("");
  const [showDetailedFilter, setShowDetailedFilter] = useState(false);
  const [filterTaskName, setFilterTaskName] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  
  // Modals state
  const [rejectModalId, setRejectModalId] = useState<string | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    show: boolean;
    type: "submit" | "withdraw" | "read" | null;
    taskId: string | null;
  }>({ show: false, type: null, taskId: null });
  const [uploadModal, setUploadModal] = useState<{
    show: boolean;
    task: Task | null;
    file: File | null;
  }>({ show: false, task: null, file: null });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const currentUploadTaskIdRef = useRef<string | null>(null);

  const fetchData = () => {
    
    // Use either group search or detailed filter
    const name = showDetailedFilter ? filterTaskName : searchText;
    const res = mockApi.getTasks(1, 1000);
    const allTasks = res.data;
    
    let visibleTasks = allTasks.filter(t => t.status !== "CREATE" && !t.parentId);

    if (isSecretaryRole(role)) {
      visibleTasks = visibleTasks.filter(t => {
        const details = mockApi.getTaskDetailRecords(t.id, false);
        return details.some((detail: any) => canSeeDispatchDepartment(role, detail.data?.DISPATCH_DEPT));
      }).map(t => {
        const visible = getVisibleDepartmentNames(role) ?? [];
        const details = mockApi.getTaskDetailRecords(t.id, false).filter((detail: any) => visible.includes(detail.data?.DISPATCH_DEPT));
        const child = allTasks.find((item) => item.parentId === t.id && visible.includes(item.departmentName || DEPARTMENTS[item.departmentId] || ""));
        const derived = isPublicityTask(t)
          ? (t.status === "END" ? "END" : (child?.readConfirmed || child?.status === "COMPLETE" ? "COMPLETE" : "FILLING"))
          : (deriveSubtaskStatus(details, t.status === "END") ?? "FILLING");
        return { ...t, subtaskStatus: derived, departmentNames: visible };
      });
    }

    setFillKpi(summarizeFillKpis(visibleTasks, role));

    let filteredData = visibleTasks;
    if (name) {
      filteredData = filteredData.filter(t => t.name.includes(name));
    }

    // Manual filter for status if detailed filter is shown
    if (showDetailedFilter && filterStatus) {
      filteredData = filteredData.filter(t => {
        const displayed = String((t as any).subtaskStatus || t.status);
        if (filterStatus === "FILLING") return displayed === "FILLING" || displayed === "PUBLISH";
        return displayed === filterStatus;
      });
    }

    // Also hide parent tasks if they have sub-tasks? The prompt says admin sees all. Let's just show all for admin.
    // For department users, they only see their assigned subtasks (dept=3 or 4)

    const startIndex = (page - 1) * 10;
    setTasks(filteredData.slice(startIndex, startIndex + 10));
    setTotal(filteredData.length);
    
  };

  const fetchDataRef = useRef(fetchData);
  fetchDataRef.current = fetchData;

  useEffect(() => {
    fetchData();
  }, [page, showDetailedFilter, role]);

  useEffect(() => {
    const handleUpdated = () => fetchDataRef.current();
    window.addEventListener("task_updated", handleUpdated);
    return () => window.removeEventListener("task_updated", handleUpdated);
  }, []);

  const handleSearch = () => {
    setPage(1);
    fetchData();
  };

  const handleReset = () => {
    setFilterTaskName("");
    setFilterStatus("");
    setPage(1);
    // We delay slightly to let state update or just call fetchData with empty values
    setTimeout(fetchData, 0);
  };

  const handleAction = (type: "submit" | "withdraw" | "read", taskId: string) => {
    setConfirmModal({ show: true, type, taskId });
  };

  const executeAction = () => {
    if (!confirmModal.taskId || !confirmModal.type) return;
    
    const target = tasks.find((item) => item.id === confirmModal.taskId);
    const departmentNames = isSecretaryRole(role) ? getVisibleDepartmentNames(role) : null;
    if (confirmModal.type === "submit") {
      const result = mockApi.submitDepartmentRecords(confirmModal.taskId, departmentNames, role);
      toast(result.ok ? "提交成功" : (result.reason || "提交失败"), result.ok ? "success" : "error");
    } else if (confirmModal.type === "read") {
      const result = mockApi.confirmDepartmentRead(confirmModal.taskId, departmentNames, role);
      toast(result.ok ? (result.completed ? "全部有效科室已读，任务已完成（待管理员结束）" : "确认已读成功") : (result.reason || "确认失败"), result.ok ? "success" : "error");
    } else if (confirmModal.type === "withdraw") {
      if (target && isPublicityTask(target)) {
        toast("公示任务不支持撤回", "info");
      } else {
        const result = mockApi.withdrawDepartmentRecords(confirmModal.taskId, departmentNames, role);
        toast(result.ok ? "撤回成功" : (result.reason || "撤回失败"), result.ok ? "success" : "error");
      }
    }
    
    setConfirmModal({ show: false, type: null, taskId: null });
    fetchData();
  };

  const handleUpload = (taskId: string) => {
    currentUploadTaskIdRef.current = taskId;
    const targetTask = tasks.find(t => t.id === taskId) || null;
    const defaultFile = new File(["demo-binary-data"], `【${targetTask?.name || "任务"}】科室申报明细及佐证材料.xlsx`, {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });
    setUploadModal({
      show: true,
      task: targetTask,
      file: defaultFile
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setUploadModal(prev => ({ ...prev, file: e.target.files![0] }));
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleConfirmUpload = () => {
    const targetId = uploadModal.task?.id || currentUploadTaskIdRef.current;
    if (targetId) {
      const allRecords = mockApi.getTaskDetailRecords(targetId, false);
      if (allRecords && allRecords.length > 0) {
        allRecords.forEach((r: any, idx: number) => {
          mockApi.saveTaskDetailRecord(targetId, {
            ...r,
            fillStatus: 2,
            auditStatus: 2,
            manuallyEdited: true,
            evidence: r.evidence && r.evidence.length > 0 ? r.evidence : ["出院小结_核实证明.pdf"],
            submitter: "当前用户",
            data: {
              ...r.data,
              IS_APPEAL: idx % 2 === 0 ? "申诉" : "不申诉",
              APPEAL_REASON: "经科室核实，该诊疗项目及耗材使用合规，已附相关诊疗佐证材料。"
            }
          });
        });
      }
      setTaskParsing(targetId, true);
      toast("上传申报成功，当前数据解析更新中，请稍候", "warning");
    }
    setUploadModal({ show: false, task: null, file: null });
    fetchData();
  };

  const handleDownloadTask = async (t: Task) => {
    toast("正在准备打包数据...", "info");
    
    // 获取该任务的所有记录
    const allRecords = mockApi.getTaskDetailRecords(t.id, false);
    if (!allRecords || allRecords.length === 0) {
      toast("该任务暂无可用填报明细数据", "info");
      return;
    }

    // 获取该任务关联的模板，用于组装字段名
    const allTemplates = mockApi.getTemplates();
    const tpl = allTemplates.find(tpl => tpl.id === t.templateId) || allTemplates[0];
    
    // 组装表头
    const headers = [
      "序号",
      "填报状态",
      "审核状态"
    ];
    if (tpl && tpl.fields) {
      tpl.fields.forEach(f => {
        headers.push(f.displayName || f.comment || f.name);
      });
    } else {
      headers.push("数据明细内容");
    }

    // 组装行内容
    const rows = allRecords.map((r: any, idx: number) => {
      const getStatusLabel = (s: number) => {
        if (s === 0) return "未填报";
        if (s === 1) return "AI填报";
        if (s === 2) return "已填报";
        if (s === 3) return "审核通过";
        if (s === 4) return "审核变更";
        if (s === 5) return "审核驳回";
        if (s === 6) return "待审核";
        if (s === 51) return "AI填报中";
        if (s === 52) return "AI已暂停";
        return "未填报";
      };
      
      const getAuditStatusLabel = (ast: number) => {
        if (ast === 3) return "审核通过";
        if (ast === 4) return "审核变更";
        if (ast === 5) return "审核驳回";
        if (ast === 6) return "待审核";
        if (ast === 1) return "AI填报";
        if (ast === 2) return "已填报";
        return "-";
      };

      const baseCols = [
        String(idx + 1),
        getStatusLabel(r.fillStatus),
        getAuditStatusLabel(r.auditStatus)
      ];

      if (tpl && tpl.fields) {
        const templateCols = tpl.fields.map(f => {
          const val = r.data[f.name];
          return val === undefined || val === null ? "" : String(val);
        });
        return [...baseCols, ...templateCols];
      } else {
        return [...baseCols, JSON.stringify(r.data)];
      }
    });

    // 收集附件列表
    const attachments: { name: string; recordInfo?: string; folderName?: string }[] = [];
    allRecords.forEach((r: any) => {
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
      const zipName = `${t.name}_全部填报数据及附件.zip`;
      const excelName = `${t.name}_填报数据表.xlsx`;
      await downloadZipWithExcel(zipName, excelName, headers, rows, attachments);
      toast("导出打包成功！开始下载...", "success");
    } catch (e) {
      toast("下载打包失败，请重试", "error");
      console.error(e);
    }
  };

  const statsGroups = [
    {
      title: "任务 / 所有数据",
      cards: [
        { label: "已完成任务", value: fillKpi.completed, icon: CheckCircle2, color: "from-emerald-400 to-teal-500", shadow: "shadow-emerald-200/50" },
        { label: "填报中任务", value: fillKpi.filling, icon: Clock, color: "from-blue-400 to-indigo-500", shadow: "shadow-blue-200/50" },
        { label: "已延期任务", value: fillKpi.overdue, icon: AlertTriangle, color: "from-rose-400 to-red-500", shadow: "shadow-rose-200/50" },
      ]
    },
    {
      title: "数据 / 所有数据",
      cards: [
        { label: "待填报数据", value: fillKpi.pendingFill, icon: FileText, color: "from-orange-400 to-amber-500", shadow: "shadow-orange-200/50" },
        { label: "数据审核中", value: fillKpi.inReview, icon: FileSearch, color: "from-violet-400 to-purple-500", shadow: "shadow-violet-200/50" },
        { label: "驳回重填", value: fillKpi.rejected, icon: RotateCcw, color: "from-slate-400 to-slate-600", shadow: "shadow-slate-200/50" },
      ]
    }
  ];

  const columns: Column<Task>[] = [
    { key: "index", title: "序号", width: "60px", render: (_: Task, index: number) => (page - 1) * 10 + index + 1 },
    { 
      key: "name", 
      title: "任务名称", 
      render: (t: Task) => (
        <Link 
          to={`/task-fill-report/departments/fill-report/index?id=${t.id}`}
          className="text-blue-600 hover:text-blue-800 font-medium transition-colors"
        >
          {t.name}
        </Link>
      )
    },
    { key: "templateName", title: "模板名称" },
    { key: "departmentId", title: "下发科室", render: (t: Task) => DEPARTMENTS[t.departmentId] || "-" },
    { 
      key: "status", 
      title: "任务状态", 
      render: (t: Task) => {
        const isDeptUser = isSecretaryRole(role);
        const statusValue = isDeptUser && (t as any).subtaskStatus ? String((t as any).subtaskStatus) : t.status;
        return (
          <Badge status={workflowStatusTone(statusValue)}>
            {workflowStatusLabel(statusValue)}
          </Badge>
        );
      }
    },
    { key: "creator", title: "任务创建人" },
    { key: "dueDate", title: "截止时间" },
    {
      key: "action",
      title: "操作",
      fixed: "right",
      width: "240px",
      render: (t: Task) => {
        const common = (
          <Button variant="ghost" size="sm" onClick={() => handleDownloadTask(t)} className="text-blue-600 h-7 px-2">
            下载数据
          </Button>
        );

        const displayed = isSecretaryRole(role) && (t as any).subtaskStatus ? String((t as any).subtaskStatus) : t.status;
        const ended = t.status === "END" || displayed === "END";
        const isDeduction = isPublicityTask(t);
        const canSubmit = !ended && !isDeduction && (displayed === "FILLING" || displayed === "REJECTED" || displayed === "PUBLISH");
        const canWithdraw = !ended && !isDeduction && displayed === "SUBMITTED";
        const canRead = !ended && isDeduction && displayed !== "COMPLETE";
        return (
          <div className="flex items-center gap-1">
            {common}
            {canSubmit && (
              <>
                <Button variant="ghost" size="sm" onClick={() => handleUpload(t.id)} className="text-blue-600 h-7 px-2">上传申报</Button>
                <Button variant="ghost" size="sm" onClick={() => handleAction("submit", t.id)} className="text-blue-600 h-7 px-2">提交审核</Button>
              </>
            )}
            {canRead && (
              <Button variant="ghost" size="sm" onClick={() => handleAction("read", t.id)} className="text-blue-600 h-7 px-2">确认已读</Button>
            )}
            {canWithdraw && (
              <Button variant="ghost" size="sm" onClick={() => handleAction("withdraw", t.id)} className="text-blue-600 h-7 px-2">撤回</Button>
            )}
            {displayed === "REJECTED" && !isDeduction && (
              <Button variant="ghost" size="sm" onClick={() => setRejectModalId(t.id)} className="text-orange-600 h-7 px-2">驳回意见</Button>
            )}
          </div>
        );
      }
    }
  ];

  const computedColumns = [
    columns.find(c => c.key === "index")!,
    ...configurableColumns
      .filter(item => item.visible)
      .map(item => columns.find(c => c.key === item.key)!),
    columns.find(c => c.key === "action")!
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-4 h-full overflow-hidden p-4">
      <input type="file" className="hidden" ref={fileInputRef} onChange={handleFileChange} />
      {/* Alarm Bar */}
      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-red-50 border border-red-100 rounded-lg py-2.5 px-4 flex items-center gap-3 shadow-sm"
      >
        <div className="bg-red-500 rounded-full p-1 shadow-lg shadow-red-200">
          <AlertCircle className="w-4 h-4 text-white" />
        </div>
        <p className="text-red-700 text-[13px] font-medium">
          您有<span className="font-bold mx-1 text-red-800">{fillKpi.filling}</span>个智能审核任务填报中，其中<span className="font-bold mx-1 text-red-800">{fillKpi.overdue}</span>个已延期，请尽快完成填报！
        </p>
      </motion.div>

      {/* Stats Section */}
      <div className="grid grid-cols-2 gap-4">
        {statsGroups.map((group, gIdx) => (
          <div key={group.title} className="flex flex-col gap-3">
            <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2 px-1">
              <span className="w-1 h-3 bg-blue-500 rounded-full" />
              {group.title}
            </h3>
            <div className="grid grid-cols-3 gap-3">
              {group.cards.map((card, cIdx) => (
                <motion.div
                  key={card.label}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: (gIdx * 3 + cIdx) * 0.05 }}
                  className={cn(
                    "relative overflow-hidden bg-white rounded-xl p-4 border border-slate-100 shadow-sm transition-all hover:shadow-md hover:-translate-y-0.5 group",
                    card.shadow
                  )}
                >
                  <div className="relative z-10 flex flex-col gap-1">
                    <span className="text-slate-500 text-xs font-medium">{card.label}</span>
                    <div className="flex items-end gap-1">
                      <span className="text-2xl font-bold text-slate-800 leading-tight">{card.value}</span>
                    </div>
                  </div>
                  
                  {/* Decorative Icon Background */}
                  <div className={cn(
                    "absolute -right-2 -bottom-2 w-16 h-16 rounded-2xl flex items-center justify-center opacity-10 rotate-12 transition-transform group-hover:rotate-6 bg-gradient-to-br",
                    card.color
                  )}>
                    <card.icon className="w-10 h-10" />
                  </div>
                  
                  {/* Glossy Overlay */}
                  <div className="absolute inset-0 bg-gradient-to-tr from-white/0 via-white/5 to-white/20 pointer-events-none" />
                </motion.div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Main Content Area */}
      <div className="bg-white rounded-xl flex-1 flex flex-col shadow-sm border border-slate-100 overflow-hidden min-h-0">
        {/* Table Toolbar */}
        <div className="p-4 flex flex-col border-b border-slate-50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex items-center border border-slate-200 rounded-md overflow-hidden bg-slate-50 group focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-500 transition-all">
                <div className="flex items-center px-3 text-slate-400">
                  <Search className="w-4 h-4" />
                </div>
                <input 
                  type="text"
                  placeholder="请输入任务名称"
                  className="flex-1 py-1.5 pr-3 bg-transparent text-sm focus:outline-none w-64"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                />
                <button 
                  onClick={handleSearch}
                  className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium border-l border-slate-200 transition-colors"
                >
                  搜索
                </button>
              </div>

              <button 
                onClick={() => setShowDetailedFilter(!showDetailedFilter)}
                className={cn(
                  "p-2 rounded-md transition-all border shadow-sm flex items-center justify-center",
                  showDetailedFilter 
                    ? "bg-blue-50 border-blue-200 text-blue-600 ring-2 ring-blue-500/10" 
                    : "bg-white border-slate-200 text-slate-500 hover:bg-slate-50"
                )}
              >
                <Filter className="w-4 h-4 shadow-[0_0_8px_rgba(0,0,0,0.1)]" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button className="p-2 border border-slate-200 rounded hover:bg-slate-100 text-slate-400 transition-colors shadow-sm" onClick={() => setIsColumnSettingsOpen(true)}>
                <Settings className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Detailed Filter Panel */}
          <AnimatePresence>
            {showDetailedFilter && (
              <motion.div
                initial={{ height: 0, opacity: 0, marginTop: 0 }}
                animate={{ height: "auto", opacity: 1, marginTop: 16 }}
                exit={{ height: 0, opacity: 0, marginTop: 0 }}
                transition={{ duration: 0.25, ease: "easeInOut" }}
                className="overflow-hidden"
              >
                <div className="p-6 bg-slate-100/50 border border-slate-100/30 rounded flex items-center justify-between gap-12">
                  <div className="flex flex-1 items-center gap-12">
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-medium text-slate-600 whitespace-nowrap">任务名称</span>
                      <input 
                        type="text"
                        placeholder="请输入内容"
                        className="w-72 px-3 py-1.5 bg-white border border-slate-200 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all placeholder:text-slate-300 shadow-inner"
                        value={filterTaskName}
                        onChange={(e) => setFilterTaskName(e.target.value)}
                      />
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-medium text-slate-600 whitespace-nowrap">任务状态</span>
                      <Select
                        value={filterStatus}
                        onChange={(val) => setFilterStatus(val as string)}
                        placeholder="请选择"
                        options={[
                          { label: "请选择", value: "" },
                          ...Object.entries(SUBTASK_STATUS).map(([key, label]) => ({
                            label,
                            value: key
                          }))
                        ]}
                        className="w-72"
                      />
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-3 shrink-0">
                    <Button onClick={handleSearch} className="px-8 py-2 bg-[#1665ff] hover:bg-blue-700 text-white border-none shadow-md h-auto text-sm font-medium rounded-md">
                      查询
                    </Button>
                    <Button variant="ghost" onClick={handleReset} className="px-8 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-sm h-auto text-sm font-medium rounded-md">
                      重置
                    </Button>
                    <button className="p-2 bg-white border border-slate-200 rounded hover:bg-slate-50 transition-colors shadow-sm" onClick={() => toast("切换视图成功", "success")}>
                      <div className="grid grid-cols-2 gap-0.5">
                        <div className="w-1.5 h-1.5 bg-slate-400 rounded-[1px]" />
                        <div className="w-1.5 h-1.5 bg-slate-400 rounded-[1px]" />
                        <div className="w-1.5 h-1.5 bg-slate-400 rounded-[1px]" />
                        <div className="w-1.5 h-1.5 bg-slate-400 rounded-[1px]" />
                      </div>
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Table Section */}
        <div className="flex-1 overflow-auto bg-[#fafbfc]">
          <div className="p-4 h-full">
            <Table<Task>
              columns={computedColumns}
              data={tasks}
              rowKey={(t) => t.id}
              className="bg-white rounded-lg border border-slate-100"
            />
          </div>
        </div>

        {/* Pagination Section */}
        <div className="p-4 bg-white border-t border-slate-50 flex justify-end">
          <Pagination 
            current={page} 
            total={total} 
            pageSize={10}
            onChange={(p) => setPage(p)} 
          />
        </div>
      </div>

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

      {/* Confirm Modal */}
      <Modal
        isOpen={confirmModal.show}
        onClose={() => setConfirmModal({ show: false, type: null, taskId: null })}
        title={confirmModal.type === "submit" ? "确认提交" : confirmModal.type === "read" ? "确认已读" : "确认撤回"}
      >
        <div className="py-4">
          <div className="flex items-center gap-3 mb-4">
            <div className={cn(
              "w-10 h-10 rounded-full flex items-center justify-center",
              confirmModal.type === "submit" || confirmModal.type === "read" ? "bg-blue-50 text-blue-600" : "bg-orange-50 text-orange-600"
            )}>
              <RotateCcw className="w-5 h-5" />
            </div>
            <p className="text-slate-700 font-medium whitespace-pre-wrap">
              {confirmModal.type === "submit" 
                ? "确认提交该任务吗？提交后将无法修改申报数据。" 
                : confirmModal.type === "read"
                  ? "确认后表示已阅读本次院内扣减明细并接受扣减结果，是否继续？"
                  : "确认撤回该任务吗？撤回后任务状态将由“已提交”变为“填报中”。"}
            </p>
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <Button variant="ghost" onClick={() => setConfirmModal({ show: false, type: null, taskId: null })}>取消</Button>
            <Button onClick={executeAction} variant={confirmModal.type === "submit" || confirmModal.type === "read" ? "primary" : "secondary"}>确认</Button>
          </div>
        </div>
      </Modal>

      {/* Rejection Opinion Modal */}
      <Modal
        isOpen={!!rejectModalId}
        onClose={() => setRejectModalId(null)}
        title="驳回意见"
      >
        <div className="py-4">
          <div className="bg-amber-50 border border-amber-100 rounded-lg p-4 flex gap-3 mb-6">
            <div className="p-1.5 bg-amber-500 rounded-lg text-white shrink-0 mt-0.5">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div className="space-y-2 flex-1">
              <p className="text-amber-900 font-bold text-sm">审核未通过</p>
              <p className="text-amber-800 text-sm leading-relaxed">
                申报数据中“医保结算金额”与实际住院明细对账不符，部分患者（如张三、李四）的住院天数计算逻辑有误，请核实数据并完善必填项后再行提交。
              </p>
              <div className="flex items-center gap-2 pt-2 border-t border-amber-200">
                <span className="text-[11px] text-amber-700/70 font-medium">审核人：王主任</span>
                <span className="text-[11px] text-amber-700/70 ml-auto">2024-05-12 10:00</span>
              </div>
            </div>
          </div>
          <div className="flex justify-end">
            <Button onClick={() => setRejectModalId(null)}>关闭</Button>
          </div>
        </div>
      </Modal>

      {/* 上传申报弹窗 */}
      <Modal
        isOpen={uploadModal.show}
        onClose={() => setUploadModal({ show: false, task: null, file: null })}
        title="上传申报数据"
        width="max-w-md"
        footer={
          <>
            <Button variant="outline" onClick={() => setUploadModal({ show: false, task: null, file: null })}>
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
                <div className="text-xs font-semibold text-slate-800 truncate" title={uploadModal.file?.name || "申报明细及佐证材料.xlsx"}>
                  {uploadModal.file?.name || "申报明细及佐证材料.xlsx"}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  486 KB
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
    </div>
  );
}
