import React, { useState, useEffect, useMemo } from "react";
import { Drawer } from "@/src/components/ui/Drawer";
import { Button } from "@/src/components/ui/Button";
import { Table, Column } from "@/src/components/ui/Table";
import { Search } from "lucide-react";
import { mockApi } from "@/src/lib/mockData";
import { getGeneratedTaskMetaMap } from "@/src/lib/deductionGenerationStore";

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
  isGenerated: boolean;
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

  useEffect(() => {
    if (isOpen) {
      loadEndedTasks();
      setSelectedTaskIds([]);
      setKeyword("");
    }
  }, [isOpen]);

  const loadEndedTasks = () => {
    const allTasks = mockApi.getTasks(1, 1000).data;
    const allTemplates = mockApi.getTemplates();
    const metaMap = getGeneratedTaskMetaMap();

    // 筛选所有已结束状态的审核任务（排除子任务、纯扣减下发任务与用户手动导入更新的“其他分类”任务）
    const ended = allTasks.filter(t => 
      !t.parentId && 
      t.status === "END" && 
      t.templateId !== "TPL_DED" &&
      !t.isManual &&
      !t.isDeductionOnly &&
      t.businessCategory !== "其他分类" &&
      !t.name.includes("其他分类")
    );

    const items: EndedTaskItem[] = ended.map(t => {
      const tpl = allTemplates.find(tp => tp.id === t.templateId);
      const bc = t.businessCategory || tpl?.businessCategory || "广州医保（线下）";
      const month = t.belongingMonth || "-";
      const isGenerated = Boolean(metaMap[t.id]);

      return {
        id: t.id,
        name: t.name,
        businessCategory: bc,
        belongingMonth: month,
        isGenerated
      };
    });

    setTasks(items);
  };

  const filteredTasks = useMemo(() => {
    if (!keyword.trim()) return tasks;
    const kw = keyword.trim().toLowerCase();
    return tasks.filter(t => {
      const statusText = t.isGenerated ? "已生成" : "未生成";
      return (
        t.name.toLowerCase().includes(kw) ||
        t.businessCategory.toLowerCase().includes(kw) ||
        t.belongingMonth.toLowerCase().includes(kw) ||
        statusText.includes(kw)
      );
    });
  }, [tasks, keyword]);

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
      key: "isGenerated",
      title: "扣减明细生成状态",
      width: "130px",
      align: "center",
      render: (r) => (
        <span className={`inline-flex items-center text-xs whitespace-nowrap ${
          r.isGenerated ? "text-emerald-600" : "text-slate-400"
        }`}>
          <span className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
            r.isGenerated ? "bg-emerald-500" : "bg-slate-300"
          }`} />
          {r.isGenerated ? "已生成" : "未生成"}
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
        {/* 极简筛选栏：仅搜索框 */}
        <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
          <div className="relative w-80">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              placeholder="搜索任务名称、业务分类、所属年月、状态..."
              value={keyword}
              onChange={e => setKeyword(e.target.value)}
              className="w-full pl-8 pr-3 h-8 bg-white border border-slate-200 rounded text-xs outline-none focus:border-blue-500 transition-colors"
            />
          </div>
        </div>

        {/* 列表区域：单行样式，无多余次要信息 */}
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

        {/* 底部按钮栏：极简克制 */}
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
