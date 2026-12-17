import React, { useState, useEffect } from "react";
import { ColumnSettingsModal, ColumnItem } from "@/src/components/ColumnSettingsModal";
import { Table, Column } from "@/src/components/ui/Table";
import { Button } from "@/src/components/ui/Button";
import { Pagination } from "@/src/components/ui/Pagination";
import { Select } from "@/src/components/ui/Select";
import { toast } from "@/src/components/ui/Toast";
import { mockApi, Task, ReviewTemplate } from "@/src/lib/mockData";
import { downloadZipWithExcel, exportExcelTemplate } from "@/src/lib/exportUtils";
import { TASK_STATUS, DEPARTMENTS, detailStatusLabel, workflowStatusLabel } from "@/src/lib/constants";
import { Search, Plus, MoreVertical, Settings, Filter, Download, Trash2, XCircle, FileSpreadsheet } from "lucide-react";
import { Link } from "react-router-dom";
import { Modal } from "@/src/components/ui/Modal";
import { cn } from "@/src/lib/utils";
import { addImportRecord } from "@/src/components/ImportRecordsView";
import { setTaskParsing, useTaskParsing, taskBusyReason } from "@/src/lib/taskParsingStore";

export function TaskList() {
  useTaskParsing();
  const [dispatchDialog, setDispatchDialog] = useState<"match" | "reissue" | null>(null);
  const [includeRematch, setIncludeRematch] = useState(false);
  const [hoverTip, setHoverTip] = useState<{ text: string; left: number; top: number } | null>(null);
  const showHoverTip = (text: string | undefined, target: HTMLElement) => {
    if (!text) return;
    const rect = target.getBoundingClientRect();
    const maxLeft = typeof window !== "undefined" ? window.innerWidth - 180 : rect.left;
    const left = Math.max(180, Math.min(maxLeft, rect.left + rect.width / 2));
    setHoverTip({ text, left, top: rect.top - 8 });
  };
  const hideHoverTip = () => setHoverTip(null);
  const guardTask = (id: string, allowRematching = false) => {
    const reason = taskBusyReason(id, allowRematching);
    if (reason) toast(reason, "info");
    return !!reason;
  };
  const [isColumnSettingsOpen, setIsColumnSettingsOpen] = useState(false);
  const [configurableColumns, setConfigurableColumns] = useState<ColumnItem[]>([
    { key: "name", title: "任务名称", visible: true },
    { key: "departmentId", title: "创建科室", visible: true },
    { key: "templateName", title: "数据模板", visible: true },
    { key: "belongingMonth", title: "所属年月", visible: true },
    { key: "status", title: "任务状态", visible: true },
    { key: "creator", title: "任务创建人", visible: true },
    { key: "createTime", title: "创建时间", visible: true }
  ]);

  const [data, setData] = useState<Task[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [searchParams, setSearchParams] = useState({ name: "", creator: "", status: "", createTime: "", templateId: "" });
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [templates, setTemplates] = useState<ReviewTemplate[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  // Modal States
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [isNewTaskModalOpen, setIsNewTaskModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isDispatchModalOpen, setIsDispatchModalOpen] = useState(false);
  const [isEndTaskModalOpen, setIsEndTaskModalOpen] = useState(false);
  const [isResultImportModalOpen, setIsResultImportModalOpen] = useState(false);

  // New task form state
  const [newTaskForm, setNewTaskForm] = useState({ name: "", dueDate: "", templateId: "", departmentId: "1", desc: "", belongingMonth: "" });
  const [importFile, setImportFile] = useState<File | null>(null);

  const inputClasses = "h-9 px-3 border border-slate-300 rounded focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none transition-all placeholder:text-slate-400 text-sm w-full bg-white";
  const selectClasses = "h-9 px-2 border border-slate-300 rounded focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none transition-all text-sm w-full bg-white cursor-pointer";

  const fetchData = () => {
    // Fetch a large number to ensure we get subtasks too for calculating counts
    const res = mockApi.getTasks(1, 1000, searchParams);
    
    // Sort and filter handled by mockApi, but we need to merge subtasks
    const parentTasks = res.data.filter(t => !t.parentId && !t.isManual && !t.isDeductionOnly && t.templateId !== "TPL_DED_CUSTOM");
    
    const enhancedData = parentTasks.map(pt => {
      const subTasks = res.data.filter(t => t.parentId === pt.id);
      return {
        ...pt,
        subTasks
      };
    });

    const startIndex = (page - 1) * pageSize;
    setData(enhancedData.slice(startIndex, startIndex + pageSize));
    setTotal(enhancedData.length);
    setSelectedIds([]); // Reset selection on page change
  };

  useEffect(() => {
    fetchData();
    window.addEventListener("task_updated", fetchData);
    window.addEventListener("storage", fetchData);
    return () => {
      window.removeEventListener("task_updated", fetchData);
      window.removeEventListener("storage", fetchData);
    };
  }, [page]);

  useEffect(() => {
    setTemplates(mockApi.getTemplates());
  }, []);

  const handleSearch = () => {
    setPage(1);
    fetchData();
  };

  const resetSearch = () => {
    setSearchParams({ name: "", creator: "", status: "", createTime: "", templateId: "" });
    setPage(1);
    setTimeout(fetchData, 0);
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === data.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(data.map(d => d.id));
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const getStatusBadge = (status: string) => {
    const color = status === "CREATE" ? "bg-blue-500" : status === "PUBLISH" ? "bg-yellow-500" : status === "SUBMITTED" ? "bg-green-500" : status === "COMPLETE" ? "bg-purple-500" : status === "END" ? "bg-slate-400" : "bg-slate-300";
    return <div className="flex items-center gap-1.5"><span className={`w-2 h-2 rounded-full ${color}`}></span><span className="text-slate-700">{workflowStatusLabel(status)}</span></div>;
  };

  // Action handlers
  const handleDownloadTask = async (task: Task) => {
    toast("正在生成下载文件...", "info");
    const tpl = templates.find(t => t.id === task.templateId);
    let headers: string[] = ["序号", "填报状态", "审核状态"];
    if (tpl) {
      headers = [...headers, ...tpl.fields.map(f => f.displayName || f.comment || f.name)];
    } else {
      headers = [...headers, "数据详情"];
    }

    const allRecords = mockApi.getTaskDetailRecords(task.id);
    const rows = allRecords.map((r: any, idx: number) => {
      const getStatusLabel = (s: number) => detailStatusLabel(s);
      const getAuditStatusLabel = (ast: number) => detailStatusLabel(ast);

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

    const attachments: { name: string; recordInfo?: string; folderName?: string }[] = [];
    allRecords.forEach((r: any) => {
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
      const zipName = `${task.name}_全部数据导出.zip`;
      const excelName = `${task.name}_明细表.xlsx`;
      await downloadZipWithExcel(zipName, excelName, headers, rows, attachments);
      toast("导出打包成功！开始下载...", "success");
    } catch (e) {
      toast("下载打包失败，请重试", "error");
      console.error(e);
    }
  };

  // Action generators
  const renderActions = (r: Task) => {
    const actions: Array<{ label: string, onClick: () => void, isLink?: boolean, linkTo?: string, isDanger?: boolean, title?: string }> = [];
    
    // Actions mapping
    const endTask = { label: "结束任务", onClick: () => { setActiveTask(r); setIsEndTaskModalOpen(true); }, isDanger: true };
    const importRecordsAction = { 
      label: "导入记录", 
      isLink: true, 
      linkTo: `/task-management/task-list/import-records/index?taskId=${r.id}&taskName=${encodeURIComponent(r.name)}`, 
      onClick: () => {} 
    };
    const createDemoFile = (name: string) => {
      return new File(["demo-binary-data"], name, {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      });
    };
    const resultImport = { 
      label: "结果导入", 
      onClick: () => { 
        setActiveTask(r); 
        setImportFile(createDemoFile(`${r.name || "医保明细"}_医保局反馈结果.xlsx`));
        setIsResultImportModalOpen(true); 
      } 
    };
    const intelligentFill = { label: "AI填报", onClick: () => { 
      const result = mockApi.startAIFill(r.id);
      toast(result.ok ? "正在进行 AI 填报" : result.reason || "AI 填报失败", result.ok ? "success" : "error");
      fetchData();
    } };
    const importAction = { 
      label: "导入", 
      onClick: () => { 
        setActiveTask(r); 
        setImportFile(createDemoFile(`${r.name || "医保明细"}_数据导入模板.xlsx`));
        setIsImportModalOpen(true); 
      } 
    };
    const dispatchAction = { label: "下发", onClick: () => { setActiveTask(r); setIsDispatchModalOpen(true); } };
    const downloadDataAction = { label: "下载数据", onClick: () => handleDownloadTask(r) };
    const reissueAction = { label: "重新下发", onClick: () => {
      setActiveTask(r);
      setIncludeRematch(false);
      setDispatchDialog("reissue");
    } };

    const rematchAction = {
      label: "匹配就诊",
      title: "数据导入时已自动匹配就诊，点击此处可以手动重新匹配",
      onClick: () => {
        if (!mockApi.getTaskDetailRecords(r.id).some((record: any) => !record.isRemoved)) {
          toast("当前任务暂无已导入数据，无法重新匹配就诊", "warning");
          return;
        }
        setActiveTask(r);
        setDispatchDialog("match");
      },
    };
    const template = templates.find(t => t.id === r.templateId);
    const isDispatchTemplate = template?.templateType === "医保明细下发";

    // Normal logic for all master tasks
    switch(r.status) {
      case "CREATE": // 待下发
        actions.push(importAction, importRecordsAction, dispatchAction, endTask);
        if (!isDispatchTemplate) {
          actions.push(intelligentFill);
        }
        break;
      case "PUBLISH":
      case "SUBMITTED":
      case "COMPLETE":
        actions.push(endTask);
        if (!isDispatchTemplate) {
          actions.push(intelligentFill);
        }
        break;
      case "END":
        actions.push(downloadDataAction);
        if (!isDispatchTemplate) {
          actions.push(resultImport);
        }
        break;
      default:
        break;
    }

    if (template?.templateType === "医保审核反馈" && ["CREATE", "PUBLISH", "SUBMITTED", "COMPLETE"].includes(r.status)) {
      if (!actions.includes(importRecordsAction)) actions.push(importRecordsAction);
      if (r.status === "CREATE") actions.push(rematchAction);
      if (r.status === "PUBLISH" || r.status === "SUBMITTED") actions.push(reissueAction);
    }
    const orderIndex = ["导入", "导入记录", "匹配就诊", "AI填报", "下发", "重新下发", "结束任务", "结果导入", "下载数据"];
    actions.sort((a, b) => {
      const idxA = orderIndex.indexOf(a.label);
      const idxB = orderIndex.indexOf(b.label);
      return (idxA !== -1 ? idxA : 99) - (idxB !== -1 ? idxB : 99);
    });

    return (
      <div className="flex items-center gap-x-3 gap-y-1 flex-nowrap whitespace-nowrap">
        {actions.map((act, i) => {
          const colorClass = act.isDanger ? "text-red-500 hover:text-red-700" : "text-blue-600 hover:text-blue-800";
          return act.isLink ? 
            <Link key={i} to={act.linkTo!} className={`${colorClass} text-sm whitespace-nowrap`}>{act.label}</Link> :
            <button
              key={i}
              aria-label={act.title}
              data-tooltip={act.title}
              onMouseEnter={(e) => showHoverTip(act.title, e.currentTarget)}
              onMouseLeave={hideHoverTip}
              onFocus={(e) => showHoverTip(act.title, e.currentTarget)}
              onBlur={hideHoverTip}
              onClick={() => {
                hideHoverTip();
                if (["导入", "匹配就诊", "AI填报", "下发", "重新下发"].includes(act.label) && guardTask(r.id)) return;
                act.onClick();
              }}
              className={`${colorClass} text-sm whitespace-nowrap`}
            >{act.label}</button>;
        })}
      </div>
    );
  };

  const columns: Column<Task>[] = [
    { 
      key: "checkbox",
      fixed: "left",
      title: (
        <div className="flex items-center justify-center">
          <input 
            type="checkbox" 
            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer" 
            checked={data.length > 0 && selectedIds.length === data.length} 
            onChange={toggleSelectAll} 
          />
        </div>
      ), 
      width: "50px", 
      render: (r: Task) => (
        <div className="flex items-center justify-center">
          <input 
            type="checkbox" 
            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer" 
            checked={selectedIds.includes(r.id)} 
            onChange={() => toggleSelectRow(r.id)} 
          />
        </div>
      )
    },
    { key: "index", title: "序号", width: "60px", render: (r: Task) => (page - 1) * pageSize + data.findIndex(d => d.id === r.id) + 1 },
    { 
      key: "name", 
      title: "任务名称", 
      width: "22%", 
      render: (r: Task) => (
        <Link 
          to={`/task-management/task-list/data-query/index?id=${r.id}`} 
          className="text-blue-600 hover:text-blue-800 font-medium decoration-blue-600/30 underline-offset-4 hover:underline"
        >
          {r.name}
        </Link>
      )
    },
    { key: "departmentId", title: "创建科室", width: "12%", render: (r: any) => DEPARTMENTS[r.departmentId as keyof typeof DEPARTMENTS] || "-" },
    { key: "templateName", title: "数据模板", width: "12%", render: (r: Task) => r.templateName || "-" },
    { key: "belongingMonth", title: "所属年月", width: "10%", render: (r: Task) => r.belongingMonth || "-" },
    { key: "status", title: "任务状态", width: "12%", render: (r: Task) => getStatusBadge(r.status) },
    { key: "creator", title: "任务创建人", width: "10%" },
    { key: "createTime", title: "创建时间", width: "15%" },
    { key: "action", title: "操作", width: "25%", fixed: "right", render: (r: Task) => renderActions(r) },
  ];

  const computedColumns = [
    columns.find(c => c.key === "checkbox")!,
    columns.find(c => c.key === "index")!,
    ...configurableColumns
      .filter(item => item.visible)
      .map(item => columns.find(c => c.key === item.key)!),
    columns.find(c => c.key === "action")!
  ].filter(Boolean);

  // Logic handlers
  const handleCreateTask = () => {
    const tpl = templates.find(t => t.id === newTaskForm.templateId);

    if (!newTaskForm.name || !newTaskForm.dueDate || !newTaskForm.templateId || !newTaskForm.departmentId || !newTaskForm.belongingMonth) {
      toast("请填写带*号的必填项", "error");
      return;
    }
    mockApi.createTask({
      name: newTaskForm.name,
      dueDate: newTaskForm.dueDate,
      templateId: newTaskForm.templateId,
      templateName: tpl ? tpl.name : "",
      departmentId: Number(newTaskForm.departmentId) as Task["departmentId"],
      belongingMonth: newTaskForm.belongingMonth,
      creator: "当前用户",
    });
    setIsNewTaskModalOpen(false);
    toast("新建任务成功", "success");
    setNewTaskForm({ name: "", dueDate: "", templateId: "", departmentId: "1", desc: "", belongingMonth: "" });
    fetchData();
  };

  const handleImport = (isResult = false) => {
    if (activeTask && guardTask(activeTask.id)) return;
    const defaultName = isResult ? `${activeTask?.name || "医保明细"}_医保局反馈结果.xlsx` : `${activeTask?.name || "医保明细"}_数据导入模板.xlsx`;
    const targetFile = importFile || new File(["demo-binary-data"], defaultName, {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });
    if (targetFile.size > 20 * 1024 * 1024) {
      toast("单个文件不超过 20MB", "error");
      return;
    }
    const fileSizeStr = targetFile.size > 1000 ? (targetFile.size / 1024).toFixed(0) + "kb" : "524kb";
    const now = new Date();
    const timeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;

    if (isResult) {
      if (activeTask?.id) {
        setTaskParsing(activeTask.id, true);
      }
      setIsResultImportModalOpen(false);
      toast("医保局反馈结果导入成功，当前数据解析更新中，请稍候", "warning");
      addImportRecord({
        taskId: activeTask?.id,
        taskName: activeTask?.name,
        fileName: targetFile.name,
        fileSize: fileSizeStr,
        operator: "当前用户",
        uploadTime: timeStr,
        status: "全部通过"
      }, "task_import_records_v3");
    } else {
      if (activeTask?.id) {
        setTaskParsing(activeTask.id, true);
      }
      setIsImportModalOpen(false);
      toast("导入成功，当前数据解析中，请稍候", "warning");
      addImportRecord({
        taskId: activeTask?.id,
        taskName: activeTask?.name,
        fileName: targetFile.name,
        fileSize: fileSizeStr,
        operator: "当前用户",
        uploadTime: timeStr,
        status: "存在问题数据",
        problemCount: 2,
        problemData: [
          {
            "序号": 1,
            "住院号/门诊号": "ZY" + Date.now().toString().slice(-6),
            "患者姓名": "赵六",
            "证件号码": "440106198205121234",
            "涉及科室": "心血管内科",
            "违规金额": "680.00",
            "校验未通过原因": "科室名称未在标准科室字典中匹配"
          },
          {
            "序号": 2,
            "住院号/门诊号": "ZY" + (Date.now() + 1).toString().slice(-6),
            "患者姓名": "孙七",
            "证件号码": "440106197509185678",
            "涉及科室": "骨科",
            "违规金额": "1540.00",
            "校验未通过原因": "医疗类别字段为空"
          }
        ]
      }, "task_import_records_v3");
    }
    setImportFile(null);
  };

  const handleDispatch = () => {
    if(!activeTask || guardTask(activeTask.id)) return;
    const success = mockApi.dispatchTask(activeTask.id);
    if (!success) {
      toast("下发失败，可能该任务不在待下发状态", "error");
      setIsDispatchModalOpen(false);
      return;
    }
    setIsDispatchModalOpen(false);
    toast("下发成功", "success");
    fetchData();
  };

  const handleDeleteTasks = () => {
    if (selectedIds.length === 0 || selectedIds.some(id => guardTask(id, true))) return;
    selectedIds.forEach((id) => mockApi.deleteTask(id));
    setIsMoreOpen(false);
    setSelectedIds([]);
    toast(`已删除 ${selectedIds.length} 个任务`, "success");
    fetchData();
  };

  const handleDownloadTemplates = () => {
    const selectedTasks = data.filter((task) => selectedIds.includes(task.id));
    if (selectedTasks.length === 0) {
      toast("请先选择任务", "error");
      return;
    }
    const templatesById = new Map(mockApi.getTemplates().map((template) => [template.id, template]));
    const pending: { headers: string[]; filename: string }[] = [];
    const exported = new Set<string>();
    selectedTasks.forEach((task) => {
      const template = templatesById.get(task.templateId);
      if (!template || exported.has(template.id)) return;
      const headers = (template.fields || []).map((field) => field.displayName || field.comment || field.name);
      if (headers.length === 0) return;
      exported.add(template.id);
      pending.push({
        headers,
        filename: `${template.name || task.name}_导入模板.xlsx`,
      });
    });
    setIsMoreOpen(false);
    if (pending.length === 0) {
      toast("未找到可导出的模板字段", "error");
      return;
    }
    pending.forEach((item, index) => {
      window.setTimeout(() => exportExcelTemplate(item.headers, item.filename), index * 300);
    });
    toast(pending.length > 1 ? `已开始下载 ${pending.length} 个模板` : "模板已开始下载", "success");
  };

  const handleEndTask = () => {
    if(!activeTask || guardTask(activeTask.id, true)) return;
    const ended = mockApi.endTask(activeTask.id);
    setIsEndTaskModalOpen(false);
    if (!ended) {
      toast("结束任务失败，未找到对应任务", "error");
      return;
    }
    toast("任务已结束", "success");
    fetchData();
  };

  return (
    <div className="p-5 flex flex-col h-full bg-slate-50/50">
      {hoverTip && (
        <div
          role="tooltip"
          style={{ left: hoverTip.left, top: hoverTip.top }}
          className="fixed z-50 -translate-x-1/2 -translate-y-full pointer-events-none px-2.5 py-1.5 rounded-md bg-slate-800 text-white text-xs shadow-lg whitespace-nowrap"
        >
          {hoverTip.text}
          <span className="absolute left-1/2 top-full -translate-x-1/2 border-4 border-transparent border-t-slate-800" />
        </div>
      )}
      <Modal isOpen={dispatchDialog !== null} onClose={() => setDispatchDialog(null)}
        title={dispatchDialog === "match" ? "重新匹配就诊确认" : "重新下发确认"} width="max-w-xl"
        footer={<><Button variant="outline" onClick={() => setDispatchDialog(null)}>取消</Button><Button onClick={() => {
          if (!activeTask || guardTask(activeTask.id)) return;
          if (dispatchDialog === "match" || includeRematch) {
            const result = mockApi.startVisitRematch(activeTask.id);
            toast(result.ok ? "重新匹配就诊已启动，请进入任务明细刷新查看结果" : result.reason || "启动失败", result.ok ? "info" : "error");
          } else {
            const result = mockApi.reissueTask(activeTask.id);
            toast(result.ok ? "已按最新映射重新下发，原有填报与审核结果已保留" : result.reason || "重新下发失败", result.ok ? "success" : "error");
          }
          setDispatchDialog(null);
          fetchData();
        }}>{dispatchDialog === "match" ? "确认重新匹配" : "确认重新下发"}</Button></>}
      >
        {dispatchDialog === "reissue" && (
          <>
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input type="checkbox" checked={includeRematch} onChange={e => setIncludeRematch(e.target.checked)} />
              同时重新匹配就诊数据
            </label>
            {includeRematch ? (
              <p className="mt-3 rounded-md border border-amber-200 bg-amber-50/80 px-3 py-2.5 text-sm text-slate-700 leading-relaxed">
                将重新拉取数据湖最新数据并重算下发科室，<strong className="text-amber-700">将覆盖此前通过「导入更新」或手工调整的科室信息</strong>，是否继续？
              </p>
            ) : (
              <p className="mt-3 rounded-md border border-blue-200 bg-blue-50/70 px-3 py-2.5 text-sm text-slate-700 leading-relaxed">
                确认后将按照最新的映射配置重新下发，保留已有填报、审核结果及手工切换的科室，是否继续？
              </p>
            )}
          </>
        )}
        {dispatchDialog === "match" && (
          <p className="mt-3 text-sm text-slate-700 leading-relaxed">
            确认后将重新拉取数据湖最新数据并重算下发科室，<strong className="text-amber-700">将覆盖此前通过「导入更新」或手工调整的科室信息</strong>，是否继续？
          </p>
        )}
      </Modal>
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-5 flex flex-col h-full">
        {/* Toolbar Top */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="relative">
              <input
                type="text"
                placeholder="请输入任务名称"
                className={cn(inputClasses, "w-64 pl-9")}
                value={searchParams.name}
                onChange={(e) => setSearchParams({ ...searchParams, name: e.target.value })}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            </div>
            <Button variant="primary" size="sm" onClick={handleSearch} className="h-9 px-5">搜索</Button>
            <button 
              className={cn(
                "w-9 h-9 flex items-center justify-center rounded border transition-colors",
                isFilterOpen ? "bg-blue-50 text-blue-600 border-blue-200" : "bg-white text-slate-500 border-slate-300 hover:bg-slate-50"
              )}
              onClick={() => setIsFilterOpen(!isFilterOpen)}
              title="高级筛选"
            >
              <Filter className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="primary" size="sm" onClick={() => setIsNewTaskModalOpen(true)} className="h-9 px-4">
              <Plus className="w-4 h-4 mr-1"/> 新建
            </Button>
            
            {/* More Actions Dropdown */}
            <div className="relative z-50">
              <button 
                className={cn(
                  "flex items-center gap-1 px-4 h-9 rounded border transition-all text-sm font-medium",
                  selectedIds.length > 0 
                    ? "bg-white border-slate-300 text-slate-700 hover:bg-slate-50 shadow-sm active:bg-slate-100" 
                    : "bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed opacity-70"
                )}
                disabled={selectedIds.length === 0}
                onClick={() => setIsMoreOpen(!isMoreOpen)}
              >
                更多 <MoreVertical className="w-3.5 h-3.5 ml-0.5 opacity-60" />
              </button>
              
              {isMoreOpen && selectedIds.length > 0 && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setIsMoreOpen(false)} />
                  <div className="absolute right-0 top-10 w-40 bg-white rounded-lg shadow-xl border border-slate-100 py-1 z-50 animate-in zoom-in-95 duration-100 flex flex-col">
                    <button className="flex items-center px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 text-left transition-colors" onClick={() => { setIsMoreOpen(false); setDeleteConfirmOpen(true); }}>
                      <Trash2 className="w-4 h-4 mr-2" /> 删除任务
                    </button>
                    <button className="flex items-center px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 text-left transition-colors" onClick={handleDownloadTemplates}>
                      <Download className="w-4 h-4 mr-2" /> 模板下载
                    </button>
                    <button className="flex items-center px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 text-left transition-colors" onClick={() => { setIsMoreOpen(false); setSelectedIds([]); }}>
                      <XCircle className="w-4 h-4 mr-2" /> 取消选择
                    </button>
                  </div>
                </>
              )}
            </div>

            <button className="text-slate-500 hover:text-slate-800 p-1.5 border border-transparent hover:bg-slate-50 rounded transition-colors" title="设置" onClick={() => setIsColumnSettingsOpen(true)}>
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Expandable Filter Panel */}
        {isFilterOpen && (
          <div className="mb-4 p-5 bg-slate-50/50 rounded-xl border border-slate-100 flex flex-wrap gap-x-8 gap-y-4 animate-in fade-in slide-in-from-top-2">
            <div className="flex flex-col gap-2">
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">任务创建人</label>
              <input 
                type="text" 
                className={cn(inputClasses, "w-48")}
                placeholder="请输入"
                value={searchParams.creator}
                onChange={e => setSearchParams({...searchParams, creator: e.target.value})}
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">任务状态</label>
              <Select
                value={searchParams.status}
                onChange={(val) => setSearchParams({ ...searchParams, status: val as string })}
                placeholder="全部状态"
                options={[
                  { label: "全部状态", value: "" },
                  ...Object.entries(TASK_STATUS).map(([k, v]) => ({ label: v, value: k }))
                ]}
                className="w-48"
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">创建日期</label>
              <input 
                type="date" 
                className={cn(inputClasses, "w-48")}
                value={searchParams.createTime}
                onChange={e => setSearchParams({...searchParams, createTime: e.target.value})}
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">数据模板</label>
              <Select
                value={searchParams.templateId}
                onChange={(val) => setSearchParams({ ...searchParams, templateId: val as string })}
                placeholder="全部模板"
                options={[
                  { label: "全部模板", value: "" },
                  ...templates.map(t => ({ label: t.name, value: t.id }))
                ]}
                className="w-48"
              />
            </div>
            <div className="flex items-end gap-3 ml-auto">
              <Button size="sm" variant="outline" onClick={resetSearch} className="h-9 px-6 border-slate-300 font-medium">重置</Button>
              <Button size="sm" variant="primary" onClick={handleSearch} className="h-9 px-6 font-medium">筛选</Button>
            </div>
          </div>
        )}

        {/* Table Area */}
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-auto border border-slate-100 rounded-md mb-4 shadow-inner">
            <Table<Task>
              columns={computedColumns}
              data={data}
              rowKey={(r) => r.id}
            />
          </div>
          <div className="flex-shrink-0 flex items-center justify-between py-2 px-1">
            <span className="text-sm text-slate-500">共 {total} 条记录</span>
            <Pagination current={page} total={total} pageSize={pageSize} onChange={setPage} />
          </div>
        </div>
      </div>

      {/* --- Modals --- */}
      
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

      <Modal
        isOpen={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        title="删除任务"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleteConfirmOpen(false)}>取消</Button>
            <Button variant="danger" onClick={() => { setDeleteConfirmOpen(false); handleDeleteTasks(); }}>确认删除</Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">确认删除已选的 {selectedIds.length} 个任务吗？删除后将级联清理关联明细，且不可恢复。</p>
      </Modal>
      
      {/* 新建任务 */}
      <Modal isOpen={isNewTaskModalOpen} onClose={() => setIsNewTaskModalOpen(false)} title="新建任务" width="max-w-xl"
        footer={<><Button variant="outline" onClick={() => setIsNewTaskModalOpen(false)}>取消</Button><Button variant="primary" onClick={handleCreateTask}>确认</Button></>}
      >
        <div className="flex flex-col gap-4 text-sm">
          <div className="grid grid-cols-[100px_1fr] items-center gap-2">
            <label className="text-right font-medium text-slate-700"><span className="text-red-500 mr-1">*</span>任务名称</label>
            <input type="text" placeholder="请输入限制在50字符内" maxLength={50} className={inputClasses} 
              value={newTaskForm.name} onChange={e => setNewTaskForm({...newTaskForm, name: e.target.value})} />
          </div>
          <div className="grid grid-cols-[100px_1fr] items-center gap-2">
            <label className="text-right font-medium text-slate-700"><span className="text-red-500 mr-1">*</span>截止日期</label>
            <input type="date" className={inputClasses} 
              value={newTaskForm.dueDate} onChange={e => setNewTaskForm({...newTaskForm, dueDate: e.target.value})} />
          </div>
          <div className="grid grid-cols-[100px_1fr] items-center gap-2">
            <label className="text-right font-medium text-slate-700"><span className="text-red-500 mr-1">*</span>模板选择</label>
            <select className={selectClasses}
              value={newTaskForm.templateId} onChange={e => setNewTaskForm({...newTaskForm, templateId: e.target.value})}>
              <option value="">请选择模板</option>
              {templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-[100px_1fr] items-center gap-2">
            <label className="text-right font-medium text-slate-700"><span className="text-red-500 mr-1">*</span>所属年月</label>
            <input type="month" className={inputClasses} 
              value={newTaskForm.belongingMonth} onChange={e => setNewTaskForm({...newTaskForm, belongingMonth: e.target.value})} />
          </div>
          <div className="grid grid-cols-[100px_1fr] items-center gap-2">
            <label className="text-right font-medium text-slate-700"><span className="text-red-500 mr-1">*</span>创建科室</label>
            <select className={selectClasses} disabled
              value={newTaskForm.departmentId} onChange={e => setNewTaskForm({...newTaskForm, departmentId: e.target.value})}>
              <option value="1">医保办</option>
            </select>
          </div>
          <div className="grid grid-cols-[100px_1fr] items-start gap-2">
            <label className="text-right font-medium text-slate-700 mt-2">任务描述</label>
            <textarea placeholder="请输入" className={cn(inputClasses, "h-24 py-2 resize-none")} 
              value={newTaskForm.desc} onChange={e => setNewTaskForm({...newTaskForm, desc: e.target.value})}></textarea>
          </div>
        </div>
      </Modal>

      {/* 导入弹窗 / 结果导入 */}
      <Modal isOpen={isImportModalOpen || isResultImportModalOpen} onClose={() => { setIsImportModalOpen(false); setIsResultImportModalOpen(false); }} 
        title={isResultImportModalOpen ? "结果导入" : "数据导入"} width="max-w-md"
        footer={<><Button variant="outline" onClick={() => { setIsImportModalOpen(false); setIsResultImportModalOpen(false); }}>取消</Button><Button variant="primary" onClick={() => handleImport(isResultImportModalOpen)}>确认</Button></>}
      >
        <div className="flex flex-col gap-4 text-sm py-3">
          <input type="file" id="file_upload" className="hidden" accept=".xls,.xlsx" onChange={(e) => { 
            const files = e.target.files;
            if(files && files.length > 0) setImportFile(files[0]);
          }}/>
          
          <div className="border border-slate-200 bg-slate-50/80 rounded-lg p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-200">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div className="text-left truncate">
                <div className="text-xs font-semibold text-slate-800 truncate" title={importFile?.name || (isResultImportModalOpen ? `${activeTask?.name || "医保明细"}_医保局反馈结果.xlsx` : `${activeTask?.name || "医保明细"}_数据导入模板.xlsx`)}>
                  {importFile?.name || (isResultImportModalOpen ? `${activeTask?.name || "医保明细"}_医保局反馈结果.xlsx` : `${activeTask?.name || "医保明细"}_数据导入模板.xlsx`)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  524 KB
                </div>
              </div>
            </div>
            <Button size="sm" variant="outline" className="shrink-0 h-8 px-2.5 text-xs text-slate-600 hover:bg-white" onClick={() => document.getElementById("file_upload")?.click()}>
              更换文件
            </Button>
          </div>

          <div className="text-slate-400 text-xs text-left space-y-1">
            <p>支持格式：.xls, .xlsx，单个文件不超过 20MB</p>
          </div>

          {isResultImportModalOpen && (
            <div className="text-orange-700 bg-orange-50/80 border border-orange-200 rounded-md p-2.5 text-left text-xs">
              <span className="font-semibold">注意：</span>结果导入将更新医保局反馈结论及审核状态字段。
            </div>
          )}
        </div>
      </Modal>

      {/* 下发弹窗 */}
      <Modal isOpen={isDispatchModalOpen} onClose={() => setIsDispatchModalOpen(false)} title="下发提示" width="max-w-md"
        footer={<><Button variant="outline" onClick={() => setIsDispatchModalOpen(false)}>取消</Button><Button variant="primary" onClick={handleDispatch}>确认下发</Button></>}
      >
        <div className="text-sm text-slate-700 flex flex-col gap-3">
          <div className="bg-orange-50 text-orange-700 p-3 rounded border border-orange-100">
            <span className="font-medium">温馨提示：</span> 下发任务后，任务只能进行详情查看、撤回、结束操作。
          </div>
          <p className="font-medium text-slate-800 mt-2">任务下发规则：</p>
          <ul className="list-disc list-inside text-slate-600 space-y-1">
            <li>登录账号科室 = 下发目标科室名称</li>
          </ul>
        </div>
      </Modal>

      {/* 结束任务 */}
      <Modal isOpen={isEndTaskModalOpen} onClose={() => setIsEndTaskModalOpen(false)} title="结束任务" width="max-w-sm"
        footer={<><Button variant="outline" onClick={() => setIsEndTaskModalOpen(false)}>取消</Button><Button variant="primary" className="bg-red-600 hover:bg-red-700 text-white" onClick={handleEndTask}>确认结束</Button></>}
      >
        <div className="text-sm text-slate-700 py-4 text-center">
          结束任务后该填报任务的数据不可修改，只能查询。确定要结束任务吗？
        </div>
      </Modal>
      
    </div>
  );
}
