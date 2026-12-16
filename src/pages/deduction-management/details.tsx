import React, { useState, useEffect } from "react";
import { Table, Column } from "@/src/components/ui/Table";
import { Button } from "@/src/components/ui/Button";
import { Select } from "@/src/components/ui/Select";
import { Settings, RotateCcw, ArrowDownToLine, FileText, Upload, Loader2 } from "lucide-react";
import { mockApi } from "@/src/lib/mockData";
import { toast } from "@/src/components/ui/Toast";
import { exportToExcel } from "@/src/lib/exportUtils";
import { ColumnSettingsModal, ColumnItem } from "@/src/components/ColumnSettingsModal";
import { Modal } from "@/src/components/ui/Modal";
import { useNavigate } from "react-router-dom";
import { ImportDeductionModal } from "./ImportDeductionModal";
import { getInsuranceCategories } from "@/src/lib/insuranceCategoryStore";
import { GenerateDeductionDrawer } from "./GenerateDeductionDrawer";
import { 
  getGenerationState, 
  subscribeGenerationState, 
  startDeductionGeneration, 
  isTaskGenerated,
  GenerationProgressState 
} from "@/src/lib/deductionGenerationStore";

// --- Types ---
interface TaskSummary {
  id: string;
  name: string;
  businessCategory: string;
  belongingMonth: string;
  deductibleCount: number;
  totalViolationAmount: number;
  totalDeductionAmount: number;
  taskIds: string[];
  isNew: boolean;
  isManual?: boolean;
}

export default function DeductionDetails() {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState<TaskSummary[]>([]);
  
  // Get latest categories dynamically on render
  const configCategories = getInsuranceCategories().filter(c => c.enabled).map(c => c.categoryName);
  
  // Filters
  const [filterMonth, setFilterMonth] = useState("");
  const [filterBelongingMonth, setFilterBelongingMonth] = useState("");
  
  // Selection
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([]);
  
  // Modal & Drawer States
  const [isMergeModalOpen, setIsMergeModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isGenerateDrawerOpen, setIsGenerateDrawerOpen] = useState(false);
  const [generationState, setGenerationState] = useState<GenerationProgressState>(getGenerationState);

  useEffect(() => {
    loadTasks();
    let prevGenerating = false;
    const unsub = subscribeGenerationState((st) => {
      setGenerationState(st);
      if (prevGenerating && !st.isGenerating) {
        loadTasks();
      }
      prevGenerating = st.isGenerating;
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const handleTaskUpdated = () => {
      loadTasks();
    };
    window.addEventListener("task_updated", handleTaskUpdated);
    return () => window.removeEventListener("task_updated", handleTaskUpdated);
  }, []);

  const loadTasks = () => {
    setTimeout(() => {
      const allTasks = mockApi.getTasks(1, 1000).data;
      const allTemplates = mockApi.getTemplates();
      // "扣减明细" lists deduction management tasks that have generated deduction details
      const validTasks = allTasks.filter(t => 
        (t.templateId === "TPL_GZ_YB" || t.templateId === "TPL_DED" || t.templateId === "TPL_DED_CUSTOM" || t.isDeductionOnly || t.isManual) && 
        t.status === "END" && 
        !t.parentId &&
        (isTaskGenerated(t.id) || t.isManual || t.isDeductionOnly)
      );
      
      const viewedIds = JSON.parse(localStorage.getItem("viewed_deduction_tasks") || "[]");

      const groups: Record<string, TaskSummary> = {};

      validTasks.forEach(t => {
        const template = allTemplates.find(tpl => tpl.id === t.templateId);
        const bc = t.businessCategory || template?.businessCategory || "广州医保（线下）";
        const month = t.belongingMonth || "-";
        const groupId = t.isManual ? t.id : `${bc}_${month}`;

        if (!groups[groupId]) {
          groups[groupId] = {
            id: groupId,
            name: t.isManual ? t.name : `${bc} ${month} 扣减明细`,
            businessCategory: bc,
            belongingMonth: month,
            deductibleCount: 0,
            totalViolationAmount: 0,
            totalDeductionAmount: 0,
            taskIds: [],
            isNew: false,
            isManual: t.isManual
          };
        }

        const details = mockApi.getTaskDetailRecords(t.id, true);
        const validDetails = details.filter(d => {
          if (!d.data) return false;
          // 排除已标记移除的明细记录（IS_INCLUDED_IN_DEDUCTION === "否" 或 isRemoved === true）
          if (d.isRemoved || d.data.IS_INCLUDED_IN_DEDUCTION === "否") return false;
          return d.data.IS_APPEAL === "不申诉" || d.data.IS_APPEAL === "否" || d.data._PROJECT_CLASS || t.isManual || t.isDeductionOnly;
        }).map(d => d.data);

        let sumViolation = 0;
        let sumDeduction = 0;
        validDetails.forEach(d => {
          sumViolation += Number(d.VIOLATION_AMOUNT) || 0;
          sumDeduction += (Number(d._DEDUCTION_MED_COM) || 0) + (Number(d._DEDUCTION_OTHER) || 0) || (Number(d._DEDUCTION_AMOUNT) || 0);
        });

        groups[groupId].deductibleCount += validDetails.length;
        groups[groupId].totalViolationAmount += sumViolation;
        groups[groupId].totalDeductionAmount += sumDeduction;
        groups[groupId].taskIds.push(t.id);
        
        if (!viewedIds.includes(groupId)) {
          groups[groupId].isNew = true;
        }
      });

      setTasks(Object.values(groups));
    }, 300);
  };

  const handleOpenGenerateDrawer = () => {
    if (generationState.isGenerating) {
      toast("当前有在途的生成任务正在执行，请等待完成", "info");
      return;
    }
    setIsGenerateDrawerOpen(true);
  };

  const handleConfirmGenerate = async (selectedTaskIds: string[]) => {
    setIsGenerateDrawerOpen(false);
    const count = selectedTaskIds.length;
    // 常驻 Toast 提示
    toast(`有${count}条任务正在生成扣减明细。`, "loading", 0, "deduction-gen-toast");
    try {
      await startDeductionGeneration(selectedTaskIds);
      // 完成后更新常驻 Toast 为已完成提示，并自动刷新
      toast("已完成扣减明细生成。", "success", 3000, "deduction-gen-toast");
      loadTasks();
    } catch (err: any) {
      toast(err.message || "生成失败", "error", 3000, "deduction-gen-toast");
    }
  };

  const handleView = (id: string) => {
    const viewedIds = JSON.parse(localStorage.getItem("viewed_deduction_tasks") || "[]");
    if (!viewedIds.includes(id)) {
      viewedIds.push(id);
      localStorage.setItem("viewed_deduction_tasks", JSON.stringify(viewedIds));
    }
    // Update local state to remove NEW badge
    setTasks(prev => prev.map(t => t.id === id ? { ...t, isNew: false } : t));
    navigate(`/deduction-management/task-details/index?taskId=${id}`);
  };

  const handleMockDownload = (task: TaskSummary) => {
    let allDetails: any[] = [];
    task.taskIds.forEach(tId => {
      const details = mockApi.getTaskDetailRecords(tId, true);
      const validDetails = details.filter(d => {
        if (!d.data) return false;
        if (d.isRemoved || d.data.IS_INCLUDED_IN_DEDUCTION === "否") return false;
        return d.data.IS_APPEAL === "否" || d.data.IS_APPEAL === "不申诉" || d.data._PROJECT_CLASS || task.isManual;
      }).map(d => ({
        ...d.data,
        DEDUCTION_DETAIL_ID: d.data.DEDUCTION_DETAIL_ID || "",
        IS_INCLUDED_IN_DEDUCTION: d.isRemoved || d.data.IS_INCLUDED_IN_DEDUCTION === "否" ? "否" : "是",
        ORIGIN_TASK_DETAIL_ID: d.data.ORIGIN_TASK_DETAIL_ID !== undefined ? d.data.ORIGIN_TASK_DETAIL_ID : (d.id || ""),
        _DATA_SOURCE: d.data._DATA_SOURCE || "审核任务自动生成"
      }));
      allDetails = allDetails.concat(validDetails);
    });
    exportToExcel(allDetails, `${task.name}明细.xlsx`);
    toast("下载完成", "success");
  };

  const handleMergeDownloadClick = () => {
    if (selectedRowKeys.length === 0) {
      toast("请先选择需要合并下载的任务", "info");
      return;
    }
    setIsMergeModalOpen(true);
  };

  const handleOpenImportUpdate = () => {
    setIsImportModalOpen(true);
  };

  const handleNavigateToImportRecords = () => {
    navigate("/deduction-management/import-records/index");
  };

  const executeMergeDownload = () => {
    const selectedTasks = tasks.filter(t => selectedRowKeys.includes(t.id));
    let allDetails: any[] = [];
    selectedTasks.forEach(task => {
      task.taskIds.forEach(tId => {
        const details = mockApi.getTaskDetailRecords(tId, true);
        const validDetails = details.filter(d => {
          if (!d.data) return false;
          if (d.isRemoved || d.data.IS_INCLUDED_IN_DEDUCTION === "否") return false;
          return d.data.IS_APPEAL === "否" || d.data.IS_APPEAL === "不申诉" || d.data._PROJECT_CLASS || task.isManual;
        }).map(d => ({
          ...d.data,
          DEDUCTION_DETAIL_ID: d.data.DEDUCTION_DETAIL_ID || "",
          IS_INCLUDED_IN_DEDUCTION: d.isRemoved || d.data.IS_INCLUDED_IN_DEDUCTION === "否" ? "否" : "是",
          ORIGIN_TASK_DETAIL_ID: d.data.ORIGIN_TASK_DETAIL_ID !== undefined ? d.data.ORIGIN_TASK_DETAIL_ID : (d.id || ""),
          _DATA_SOURCE: d.data._DATA_SOURCE || "审核任务自动生成"
        }));
        allDetails = allDetails.concat(validDetails);
      });
    });

    if (allDetails.length === 0) {
      toast("所选任务缺少可扣减金额", "info");
      setIsMergeModalOpen(false);
      return;
    }

    exportToExcel(allDetails, "合并扣减明细.xlsx");
    toast("合并扣减明细下载完成", "success");
    setIsMergeModalOpen(false);
    setSelectedRowKeys([]);
  };

  const [isColumnSettingsOpen, setIsColumnSettingsOpen] = useState(false);
  const [configurableColumns, setConfigurableColumns] = useState<ColumnItem[]>([
    { key: "businessCategory", title: "医保业务分类", visible: true },
    { key: "belongingMonth", title: "所属年月", visible: true },
    { key: "deductibleCount", title: "可扣减记录数", visible: true },
    { key: "totalDeductionAmount", title: "扣减金额合计 (元)", visible: true }
  ]);

  const allAvailableCategories = Array.from(new Set([...configCategories, ...tasks.map(t => t.businessCategory)]));

  const filteredTasks = tasks.filter(t => 
    (filterMonth ? t.businessCategory === filterMonth : true) &&
    (filterBelongingMonth ? t.belongingMonth === filterBelongingMonth : true)
  );

  const selectedTaskObjects = tasks.filter(t => selectedRowKeys.includes(t.id));
  const mergeTotalRecords = selectedTaskObjects.reduce((acc, t) => acc + t.deductibleCount, 0);
  const mergeTotalDeduction = selectedTaskObjects.reduce((acc, t) => acc + t.totalDeductionAmount, 0);
  const uniqueMonths = Array.from(new Set(selectedTaskObjects.map(t => t.businessCategory))).join("、");

  const columns: Column<TaskSummary>[] = [
    { key: "index", title: "序号", width: "70px", render: (_, idx) => idx + 1 },
    ...configurableColumns.filter(c => c.visible).map(c => {
      let align: "right" | "center" | "left" | undefined = undefined;
      let width: string | undefined = undefined;
      let render: ((r: TaskSummary) => React.ReactNode) | undefined = undefined;

      if (c.key === "name") {
        width = "250px";
        render = (r) => (
          <div className="flex items-center space-x-2">
            <span className="truncate">{r.name}</span>
            {r.isNew && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-green-100 text-green-700 select-none">
                NEW
              </span>
            )}
          </div>
        );
      } else if (c.key === "businessCategory") {
        width = "180px";
        render = (r) => (
          <div className="flex items-center space-x-2">
            <span className="truncate">{r.businessCategory}</span>
            {r.isNew && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-green-100 text-green-700 select-none">
                NEW
              </span>
            )}
          </div>
        );
      } else if (c.key === "belongingMonth") {
        width = "120px";
        render = (r) => r.belongingMonth;
      } else if (c.key === "deductibleCount") {
        width = "130px";
        align = "center";
      } else if (c.key === "totalDeductionAmount") {
        width = "160px";
        align = "right";
        render = (r) => r.totalDeductionAmount.toFixed(2);
      }
      return { key: c.key, title: c.title, width, align, render };
    }),
    { key: "action", title: "操作", width: "140px", align: "left", fixed: "right", render: (r) => (
      <div className="flex items-center justify-start space-x-3">
        <button onClick={() => handleView(r.id)} className="text-blue-600 hover:text-blue-800 text-sm font-medium">查看详情</button>
        <button onClick={() => handleMockDownload(r)} className="text-blue-600 hover:text-blue-800 text-sm font-medium">下载明细</button>
      </div>
    )}
  ];

  return (
    <div className="h-full flex flex-col space-y-4">
      {/* Search Header */}
      <div className="bg-white p-4 rounded-md shadow-sm border border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="w-48">
              <Select
                value={filterMonth}
                onChange={val => setFilterMonth(val || "")}
                placeholder="全部业务分类"
                size="sm"
                allowClear
                options={[
                  { label: "全部业务分类", value: "" },
                  ...allAvailableCategories.map(cat => ({ label: cat, value: cat }))
                ]}
              />
            </div>
            <div className="flex items-center bg-white border border-slate-300 rounded px-2.5 h-8 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 transition-all">
              <input 
                type="month" 
                value={filterBelongingMonth}
                onChange={e => setFilterBelongingMonth(e.target.value)}
                className="bg-transparent text-xs outline-none text-slate-700 w-32" 
              />
            </div>
            <div className="flex items-center space-x-2 pl-1">
               <Button variant="primary" size="sm" onClick={() => {}}>查询</Button>
               <Button variant="outline" size="sm" className="gap-1.5" onClick={() => { setFilterMonth(""); setFilterBelongingMonth(""); }}>
                 <RotateCcw className="w-3.5 h-3.5" />
                 重置
               </Button>
            </div>
          </div>
      </div>

      <div className="flex-1 flex flex-col bg-white rounded-md shadow-sm border border-slate-200 min-h-0">
        <div className="flex items-center justify-between p-4 border-b border-slate-100">
           <h2 className="text-base font-semibold text-slate-800">医保扣减清单</h2>
           <div className="flex items-center space-x-2.5">
              <Button
                variant="outline"
                size="sm"
                onClick={handleNavigateToImportRecords}
                className="gap-1.5 text-slate-700 hover:text-blue-600 hover:border-blue-300"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>导入记录</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleOpenImportUpdate}
                className="gap-1.5 text-[#1677ff] border-blue-200 hover:bg-blue-50"
              >
                <Upload className="w-3.5 h-3.5 text-[#1677ff]" />
                <span>导入更新</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleMergeDownloadClick}
                className="gap-1.5 text-slate-700 hover:text-blue-600 hover:border-blue-300"
              >
                <ArrowDownToLine className="w-3.5 h-3.5" />
                <span>合并下载</span>
              </Button>

              <Button
                variant="primary"
                size="sm"
                onClick={handleOpenGenerateDrawer}
                disabled={generationState.isGenerating}
                className="gap-1.5"
                title={generationState.isGenerating ? "生成进行中，请稍候" : "生成扣减明细"}
              >
                {generationState.isGenerating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>生成中...</span>
                  </>
                ) : (
                  <span>生成扣减明细</span>
                )}
              </Button>

              <button 
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded hover:bg-slate-100 transition-colors flex items-center justify-center cursor-pointer" 
                onClick={() => setIsColumnSettingsOpen(true)}
                title="表格列设置"
              >
                <Settings className="w-4 h-4" />
              </button>
           </div>
        </div>

        <div className="flex-1 overflow-auto p-4">
          <Table 
             data={filteredTasks} 
             columns={columns} 
             rowKey={r => r.id} 
             selectable 
             selectedRowKeys={selectedRowKeys}
             onSelectChange={setSelectedRowKeys}
          />
        </div>
      </div>

      {/* Merge Modal */}
      <Modal isOpen={isMergeModalOpen} onClose={() => setIsMergeModalOpen(false)} title="合并下载统计" width="max-w-3xl">
         <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-slate-50 p-4 rounded-lg border border-slate-100">
               <div>
                 <div className="text-xs text-slate-500 mb-1">选择任务数</div>
                 <div className="font-semibold text-slate-800 text-lg">{selectedTaskObjects.length} 个</div>
               </div>
               <div>
                 <div className="text-xs text-slate-500 mb-1">包含分类</div>
                 <div className="font-semibold text-slate-800 truncate" title={uniqueMonths}>{uniqueMonths}</div>
               </div>
               <div>
                 <div className="text-xs text-slate-500 mb-1">记录总数</div>
                 <div className="font-semibold text-slate-800 text-lg">{mergeTotalRecords} 条</div>
               </div>
               <div>
                 <div className="text-xs text-slate-500 mb-1">扣减合计</div>
                 <div className="font-semibold items-baseline flex gap-1 text-red-600">
                    <span className="text-lg">{mergeTotalDeduction.toFixed(2)}</span>
                    <span className="text-xs font-normal">元</span>
                 </div>
               </div>
            </div>

            <div>
              <h3 className="text-sm font-medium text-slate-800 mb-3">将合并以下任务信息：</h3>
               <div className="border border-slate-200 rounded-lg overflow-hidden max-h-[300px] overflow-y-auto">
                 <Table<any> 
                   columns={[
                     { key: "name", title: "任务名称" },
                     { key: "businessCategory", title: "医保业务分类" },
                     { key: "belongingMonth", title: "所属年月" },
                     { key: "deductibleCount", title: "可扣减记录数", align: "center" },
                     { key: "totalDeductionAmount", title: "扣减金额合计 (元)", align: "right", render: (r: any) => r.totalDeductionAmount.toFixed(2) }
                   ]}
                   data={selectedTaskObjects}
                   rowKey={(r: any) => r.id}
                 />
               </div>
            </div>
            
            <div className="pt-2 flex justify-end gap-3">
               <Button variant="outline" onClick={() => setIsMergeModalOpen(false)}>取消</Button>
               <Button variant="primary" onClick={executeMergeDownload}>确认并导出 Excel</Button>
            </div>
         </div>
      </Modal>
      <ColumnSettingsModal
        isOpen={isColumnSettingsOpen}
        onClose={() => setIsColumnSettingsOpen(false)}
        columns={configurableColumns as ColumnItem[]}
        onConfirm={(newCols) => {
          setConfigurableColumns(newCols);
          setIsColumnSettingsOpen(false);
        }}
      />
      <ImportDeductionModal 
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onSuccess={() => {
          loadTasks();
        }}
      />
      <GenerateDeductionDrawer
        isOpen={isGenerateDrawerOpen}
        onClose={() => setIsGenerateDrawerOpen(false)}
        onConfirm={handleConfirmGenerate}
        isGenerating={generationState.isGenerating}
      />
    </div>
  );
}
