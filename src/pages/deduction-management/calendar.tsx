import React, { useState, useEffect, useMemo } from "react";
import { isPublicityTask, mockApi } from "@/src/lib/mockData";
import { Check, RefreshCw } from "lucide-react";
import { Table, Column } from "@/src/components/ui/Table";
import { Button } from "@/src/components/ui/Button";
import { Drawer } from "@/src/components/ui/Drawer";
import { buildCalendarYearOptions, builtinCalendarCategoryNames } from "@/src/lib/deductionCalendarModel";

const CATEGORIES = builtinCalendarCategoryNames();

export default function DeductionCalendar() {
  const [year, setYear] = useState("2024");
  const [yearOptions, setYearOptions] = useState<string[]>(() => buildCalendarYearOptions([]));
  const [isLoading, setIsLoading] = useState(false);
  const [tasks, setTasks] = useState<any[]>([]);

  // Drawer state
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [selectedCell, setSelectedCell] = useState<{ category: string, month: number } | null>(null);

  useEffect(() => {
    loadData();
    const handleUpdated = () => loadData();
    window.addEventListener("task_updated", handleUpdated);
    return () => window.removeEventListener("task_updated", handleUpdated);
  }, [year]);

  const loadData = () => {
    setIsLoading(true);
    setTimeout(() => {
      const allTasks = mockApi.getTasks(1, 1000).data;
      const dedTasks = allTasks.filter(t => !t.parentId && isPublicityTask(t));
      const options = buildCalendarYearOptions(allTasks.flatMap((task) => [task.year, task.belongingMonth]));
      setYearOptions(options);
      setYear((current) => options.includes(current) ? current : (options.includes("2024") ? "2024" : options[0]));
      setTasks(dedTasks);
      setIsLoading(false);
    }, 400);
  };

  // 辅助函数：判断记录是否匹配选中的日历格（医保业务分类）
  const isRecordMatchCategory = (record: any, category: string) => {
    const data = record.data;
    if (!data) return false;

    // 匹配医保业务分类
    let recCategory = data._PERSON_CATEGORY || "";
    if (data._IS_ONLINE) {
      recCategory += `（${data._IS_ONLINE}）`;
    }
    
    // Exact match is required
    return recCategory === category;
  };

  // Build matrix data
  const matrixData = useMemo(() => {
    return CATEGORIES.map((category, index) => {
      const row: any = { id: category, index: index + 1, category };
      for (let m = 1; m <= 12; m++) {
        
        let status = "";
        const targetMonthStr = `${year}-${m.toString().padStart(2, '0')}`;
        
        // Find if this category+month has any deduction tasks
        const monthTasks = tasks.filter(t => !t.parentId && (t.belongingMonth === targetMonthStr || (!t.belongingMonth && t.name.includes(`${year}年${m.toString().padStart(2, '0')}月`))));

        let allTasksEnded = true;
        let anyTaskExists = false;

        for (const task of monthTasks) {
           const records = mockApi.getTaskDetailRecords(task.id, true).filter((record: any) => !record.isRemoved);
           const hasMatch = records.some((r: any) => isRecordMatchCategory(r, category));
           if (hasMatch) {
             anyTaskExists = true;
             if (task.status !== "END") {
               allTasksEnded = false;
             }
           }
        }

        if (anyTaskExists) {
           status = allTasksEnded ? "已完成" : "进行中";
        }
        
        row[`month_${m}`] = status;
      }
      return row;
    });
  }, [tasks, year]);

  const handleCellClick = (category: string, month: number, status: string) => {
    if (!status) return; // Ignore empty cells
    setSelectedCell({ category, month });
    setIsDrawerOpen(true);
  };

  // Get matching tasks and calculate summary for Drawer based on clicked cell
  const drawerData = useMemo(() => {
    if (!selectedCell) return { tasks: [], totalViolation: "0.00", totalDeduction: "0.00" };
    const monthStr = selectedCell.month.toString().padStart(2, '0');
    const targetMonthStr = `${year}-${monthStr}`;
    
    // Parent deduction tasks for the period
    const monthTasks = tasks.filter(t => !t.parentId && (t.belongingMonth === targetMonthStr || (!t.belongingMonth && t.name.includes(`${year}年${monthStr}月`))));
    
    let globalViolation = 0;
    let globalDeduction = 0;

    const mappedTasks = monthTasks.map(parent => {
       const isAllConfirmed = parent.status === "END"; // If parent is END, meaning all sub tasks ended
       
       const records = mockApi.getTaskDetailRecords(parent.id, true).filter((record: any) => !record.isRemoved);
       const cellRecords = records.filter((r: any) => isRecordMatchCategory(r, selectedCell.category));

       if (cellRecords.length === 0) return null; // Not relevant for this category

       const taskViolation = cellRecords.reduce((sum: number, d: any) => sum + (Number(d.data?.VIOLATION_AMOUNT || 0)), 0);
       const taskDeduction = cellRecords.reduce((sum: number, d: any) => {
         const explicit = d.data?._DEDUCTION_AMOUNT;
         if (explicit !== undefined && explicit !== null && explicit !== "") return sum + (Number(explicit) || 0);
         return sum + (Number(d.data?._DEDUCTION_MED_COM) || 0) + (Number(d.data?._DEDUCTION_OTHER) || 0);
       }, 0);

       globalViolation += taskViolation;
       globalDeduction += taskDeduction;

       return {
           id: parent.id,
           name: parent.name,
           status: parent.status,
           publishTime: parent.createTime,
           confirmedStatus: isAllConfirmed ? "已全部确认" : "部分确认/未确认", 
           violationAmount: taskViolation.toFixed(2),
           deductionAmount: taskDeduction.toFixed(2)
       };
    }).filter(Boolean);

    return {
       tasks: mappedTasks,
       totalViolation: globalViolation.toFixed(2),
       totalDeduction: globalDeduction.toFixed(2)
    };
  }, [selectedCell, tasks, year]);

  const columns: Column<any>[] = [
    { key: "index", title: "序号", width: "60px", align: "center", fixed: "left", className: "bg-slate-50/80 !bg-slate-50" },
    { key: "category", title: "医保分类", width: "160px", fixed: "left", className: "bg-slate-50/80 !bg-slate-50", render: (r) => <span className="font-medium text-slate-700">{r.category}</span> },
    ...Array.from({ length: 12 }).map((_, i) => ({
      key: `month_${i + 1}`,
      title: `${i + 1}月`,
      minWidth: "90px",
      align: "center" as const,
      render: (r: any) => {
        const status = r[`month_${i + 1}`];
        if (!status) return null;
        const isComplete = status === "已完成";
        return (
          <div 
            onClick={() => handleCellClick(r.category, i + 1, status)}
            className={`
              inline-flex items-center justify-center gap-1 px-2 py-1 rounded text-xs font-medium cursor-pointer transition-colors
            ${isComplete ? "bg-emerald-50 text-emerald-600 hover:bg-emerald-100" : "bg-sky-50 text-sky-600 hover:bg-sky-100"}
          `}
        >
          {isComplete && <Check className="w-3.5 h-3.5" />}
          {status}
        </div>
        );
      }
    }))
  ];

  return (
    <div className="h-full flex flex-col space-y-4">
      {/* 顶部操作区 */}
      <div className="flex items-center justify-between bg-white p-4 rounded-md shadow-sm border border-slate-200 shrink-0">
        <div className="flex items-center space-x-2">
          <span className="text-sm font-medium text-slate-700">统计年份</span>
          <select 
            className="text-sm border border-slate-300 rounded px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-500 min-w-[120px]"
            value={year}
            onChange={(e) => setYear(e.target.value)}
          >
            {yearOptions.map((option) => (
              <option key={option} value={option}>{option}年</option>
            ))}
          </select>
        </div>
        <Button variant="outline" size="sm" onClick={loadData} disabled={isLoading} className="gap-2">
          <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          刷新
        </Button>
      </div>

      {/* 主表格 */}
      <div className="flex-1 min-h-0 bg-white rounded-md shadow-sm border border-slate-200 flex flex-col">
        <div className="flex items-center justify-center py-4 border-b border-slate-200 bg-slate-50/50">
          <h2 className="text-lg font-bold text-slate-800 tracking-wide">{year}年院内扣减台历</h2>
        </div>
        
        <div className="flex-1 overflow-hidden p-4">
          <Table 
            data={matrixData} 
            columns={columns} 
            rowKey={(r) => r.id} 
            className="h-full" 
            // 题头浅橙色/浅米色
            headerClassName="bg-amber-50/60 text-amber-900 font-semibold"
          />
        </div>
      </div>

      {/* 详情抽屉 */}
      <Drawer
        title={selectedCell ? `${year}年${selectedCell.month}月 - ${selectedCell.category} 相关关联任务` : "相关任务"}
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        width="max-w-[500px]"
      >
        <div className="p-4">
            {drawerData.tasks.length > 0 ? (
                <div className="space-y-4">
                    {/* 日历格整体统计汇总 */}
                    <div className="bg-sky-50/50 rounded-lg p-4 border border-sky-100 mb-6">
                        <div className="text-sm font-semibold text-sky-900 mb-3 flex items-center">
                            <span className="w-1.5 h-4 bg-sky-500 rounded-sm mr-2"></span>
                            台历格汇总
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="bg-white p-3 rounded shadow-sm border border-slate-100 flex flex-col justify-between">
                                <span className="text-xs text-slate-500 mb-1">违规金额汇总</span>
                                <span className="text-rose-600 font-bold text-lg">￥{drawerData.totalViolation}</span>
                            </div>
                            <div className="bg-white p-3 rounded shadow-sm border border-slate-100 flex flex-col justify-between">
                                <span className="text-xs text-slate-500 mb-1">扣减金额汇总</span>
                                <span className="text-rose-600 font-bold text-lg">￥{drawerData.totalDeduction}</span>
                            </div>
                        </div>
                    </div>

                    <div className="text-sm font-medium text-slate-700 pb-2 border-b border-slate-100">关联任务列表</div>

                    {drawerData.tasks.map(task => (
                        <div key={task.id} className="p-5 border border-slate-200 rounded-lg bg-white shadow-sm flex flex-col space-y-3 relative overflow-hidden transition-all hover:shadow-md">
                            <div className={`absolute left-0 top-0 bottom-0 w-1 ${task.status === "END" ? "bg-slate-300" : "bg-sky-500"}`}></div>
                            
                            <div className="font-semibold text-slate-800 text-base">{task.name}</div>
                            
                            <div className="flex items-center justify-between text-sm text-slate-600 bg-slate-50 px-3 py-2.5 rounded-md border border-slate-100">
                                <div><span className="text-slate-400">任务状态：</span>
                                  <span className={task.status === "END" ? "text-slate-500" : "text-sky-600 font-medium"}>
                                    {task.status === "END" ? "已结束" : "进行中"}
                                  </span>
                                </div>
                                <div><span className="text-slate-400">下发时间：</span>{task.publishTime}</div>
                            </div>
                            
                            <div className="grid grid-cols-2 gap-3 pt-2">
                                <div className="flex flex-col">
                                    <span className="text-slate-500 text-xs mb-1">违规金额合计</span>
                                    <span className="text-slate-800 font-semibold">￥{task.violationAmount}</span>
                                </div>
                                <div className="flex flex-col">
                                    <span className="text-slate-500 text-xs mb-1">扣减金额合计</span>
                                    <span className="text-rose-600 font-semibold">￥{task.deductionAmount}</span>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="py-16 text-center text-slate-400 flex flex-col items-center">
                    <div className="w-16 h-16 mb-4 rounded-full bg-slate-50 flex items-center justify-center border border-slate-100 shadow-sm">
                        <span className="text-2xl opacity-60">📅</span>
                    </div>
                    <p className="text-base text-slate-500">暂无相关院内扣减任务</p>
                </div>
            )}
        </div>
      </Drawer>
    </div>
  );
}

