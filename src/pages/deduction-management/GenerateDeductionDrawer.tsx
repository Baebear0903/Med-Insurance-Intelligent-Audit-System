import React, { useState, useEffect, useMemo } from "react";
import { Drawer } from "@/src/components/ui/Drawer";
import { Button } from "@/src/components/ui/Button";
import { Table, Column } from "@/src/components/ui/Table";
import { Search, Calendar, X } from "lucide-react";
import { isPublicityTask, mockApi } from "@/src/lib/mockData";

interface GenerateDeductionDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (selectedTaskIds: string[]) => void;
  isGenerating?: boolean;
}

interface EndedTaskItem {
  id: string;
  name: string;
  businessCategory: string;
  belongingMonth: string;
  createTime: string;
}

export function GenerateDeductionDrawer({
  isOpen,
  onClose,
  onConfirm,
  isGenerating = false,
}: GenerateDeductionDrawerProps) {
  const [tasks, setTasks] = useState<EndedTaskItem[]>([]);
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [keyword, setKeyword] = useState("");
  const [startMonth, setStartMonth] = useState<string>("");
  const [endMonth, setEndMonth] = useState<string>("");

  // 计算当前所在年份的默认年月范围（例如 2024-01 至 2024-03）
  const defaultRange = useMemo(() => {
    const currentSysYear = String(new Date().getFullYear());
    const hasSysYear = tasks.some(t => t.createTime && t.createTime.startsWith(currentSysYear));
    const targetYear = hasSysYear ? currentSysYear : (
      Array.from(new Set(tasks.map(t => t.createTime.slice(0, 4)).filter(y => /^\d{4}$/.test(y)))).sort().reverse()[0] || currentSysYear
    );

    const yearTasks = tasks.filter(t => t.createTime && t.createTime.startsWith(targetYear));
    const months = yearTasks
      .map(t => t.createTime.slice(0, 7))
      .filter(m => /^\d{4}-\d{2}$/.test(m))
      .sort();

    const start = months[0] || `${targetYear}-01`;
    const end = months[months.length - 1] || `${targetYear}-12`;
    return { start, end };
  }, [tasks]);

  useEffect(() => {
    if (isOpen) {
      loadEndedTasks();
      setSelectedTaskIds([]);
      setKeyword("");
    }
  }, [isOpen]);

  useEffect(() => {
    if (defaultRange.start && defaultRange.end) {
      setStartMonth(defaultRange.start);
      setEndMonth(defaultRange.end);
    }
  }, [defaultRange.start, defaultRange.end]);

  const loadEndedTasks = () => {
    const allTasks = mockApi.getTasks(1, 1000).data;
    const allTemplates = mockApi.getTemplates();

    // 筛选所有已结束状态的审核任务（排除子任务、纯扣减下发任务与用户手动导入更新的“其他分类”任务）
    const ended = allTasks.filter(t => 
      !t.parentId && 
      t.status === "END" && 
      !isPublicityTask(t) &&
      !t.isManual &&
      !t.isDeductionOnly &&
      t.templateId !== "TPL_DED_CUSTOM" &&
      t.businessCategory !== "其他分类" &&
      !t.name.includes("其他分类")
    );

    const items: EndedTaskItem[] = ended.map(t => {
      const tpl = allTemplates.find(tp => tp.id === t.templateId);
      const bc = t.businessCategory || tpl?.businessCategory || "广州医保（线下）";
      const month = t.belongingMonth || "-";

      return {
        id: t.id,
        name: t.name,
        businessCategory: bc,
        belongingMonth: month,
        createTime: t.createTime || "-"
      };
    });

    // 按照任务创建时间倒序排列
    items.sort((a, b) => new Date(b.createTime).getTime() - new Date(a.createTime).getTime());

    setTasks(items);
  };

  const filteredTasks = useMemo(() => {
    let result = tasks;

    // 创建时间年月范围筛选
    if (startMonth && endMonth) {
      result = result.filter(t => {
        if (!t.createTime || t.createTime === "-") return false;
        const taskMonth = t.createTime.slice(0, 7);
        return taskMonth >= startMonth && taskMonth <= endMonth;
      });
    } else if (startMonth) {
      result = result.filter(t => {
        if (!t.createTime || t.createTime === "-") return false;
        const taskMonth = t.createTime.slice(0, 7);
        return taskMonth >= startMonth;
      });
    } else if (endMonth) {
      result = result.filter(t => {
        if (!t.createTime || t.createTime === "-") return false;
        const taskMonth = t.createTime.slice(0, 7);
        return taskMonth <= endMonth;
      });
    }

    // 关键词筛选
    if (keyword.trim()) {
      const kw = keyword.trim().toLowerCase();
      result = result.filter(t => {
        return (
          t.name.toLowerCase().includes(kw) ||
          t.businessCategory.toLowerCase().includes(kw) ||
          t.belongingMonth.toLowerCase().includes(kw) ||
          t.createTime.toLowerCase().includes(kw)
        );
      });
    }

    return result;
  }, [tasks, startMonth, endMonth, keyword]);

  const handleConfirm = () => {
    if (selectedTaskIds.length === 0 || isGenerating) return;
    onConfirm(selectedTaskIds);
  };

  const columns: Column<EndedTaskItem>[] = [
    {
      key: "name",
      title: "任务名称",
      render: (r) => (
        <span className="truncate block text-xs text-slate-800" title={r.name}>
          {r.name}
        </span>
      )
    },
    {
      key: "businessCategory",
      title: "医保业务分类",
      width: "160px",
      render: (r) => (
        <span className="text-xs text-slate-600 whitespace-nowrap">
          {r.businessCategory}
        </span>
      )
    },
    {
      key: "belongingMonth",
      title: "所属年月",
      width: "100px",
      align: "center",
      render: (r) => (
        <span className="text-xs text-slate-600 font-mono whitespace-nowrap">
          {r.belongingMonth}
        </span>
      )
    },
    {
      key: "createTime",
      title: "创建时间",
      width: "150px",
      align: "center",
      render: (r) => (
        <span className="text-xs text-slate-600 font-mono whitespace-nowrap">
          {r.createTime}
        </span>
      )
    }
  ];

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="生成扣减明细"
      size="lg"
    >
      <div className="flex flex-col h-full bg-white">
        {/* 极简筛选栏：搜索框与创建时间年月筛选 */}
        <div className="px-5 py-2.5 border-b border-slate-100 flex items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="搜索任务名称、业务分类、所属年月..."
                value={keyword}
                onChange={e => setKeyword(e.target.value)}
                className="w-full pl-8 pr-3 h-8 bg-white border border-slate-200 rounded text-xs outline-none focus:border-blue-500 transition-colors"
              />
            </div>

            {/* 创建时间年月范围筛选组件 (例如 2024-01 至 2024-03) */}
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <span className="text-slate-500 whitespace-nowrap">创建时间：</span>
              <div className="inline-flex items-center border border-slate-200 rounded bg-white overflow-hidden h-8 px-2.5 hover:border-slate-300 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 transition-all">
                <Calendar className="w-3.5 h-3.5 text-slate-400 mr-2 flex-shrink-0" />
                <input
                  type="month"
                  value={startMonth}
                  max={endMonth || undefined}
                  onChange={e => setStartMonth(e.target.value)}
                  className="bg-transparent text-xs text-slate-700 outline-none w-24 cursor-pointer font-mono"
                  placeholder="开始年月"
                />
                <span className="text-slate-400 mx-1 select-none text-xs">至</span>
                <input
                  type="month"
                  value={endMonth}
                  min={startMonth || undefined}
                  onChange={e => setEndMonth(e.target.value)}
                  className="bg-transparent text-xs text-slate-700 outline-none w-24 cursor-pointer font-mono"
                  placeholder="结束年月"
                />
                {(startMonth || endMonth) && (
                  <button
                    type="button"
                    onClick={() => {
                      setStartMonth("");
                      setEndMonth("");
                    }}
                    className="ml-1 text-slate-400 hover:text-slate-600 p-0.5 rounded hover:bg-slate-100 transition-colors"
                    title="清空范围"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              {(startMonth !== defaultRange.start || endMonth !== defaultRange.end) && (
                <button
                  type="button"
                  onClick={() => {
                    setStartMonth(defaultRange.start);
                    setEndMonth(defaultRange.end);
                  }}
                  className="text-xs text-blue-600 hover:text-blue-700 px-1 hover:underline whitespace-nowrap"
                  title="重置为默认范围"
                >
                  重置
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 列表区域：单行样式，按创建时间倒序 */}
        <div className="flex-1 overflow-auto p-4">
          <Table
            data={filteredTasks}
            columns={columns}
            rowKey={r => r.id}
            selectable
            selectedRowKeys={selectedTaskIds}
            onSelectChange={setSelectedTaskIds}
          />
        </div>

        {/* 底部按钮栏 */}
        <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="text-xs text-slate-500">
            {selectedTaskIds.length > 0 && `已选 ${selectedTaskIds.length} 项`}
          </div>
          <div className="flex items-center space-x-2.5">
            <Button variant="outline" size="sm" onClick={onClose} disabled={isGenerating}>
              取消
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleConfirm}
              disabled={selectedTaskIds.length === 0 || isGenerating}
            >
              {isGenerating ? "生成中..." : "确认生成"}
            </Button>
          </div>
        </div>
      </div>
    </Drawer>
  );
}
