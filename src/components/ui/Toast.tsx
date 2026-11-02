import React, { useState, useEffect } from "react";
import { cn } from "@/src/lib/utils";
import { CheckCircle2, XCircle, Info, AlertTriangle, X, Loader2 } from "lucide-react";

export type ToastType = "success" | "error" | "info" | "warning" | "loading";

export interface ToastMessage {
  id: string;
  message: string;
  type: ToastType;
  duration?: number;
}

type ToastAction = 
  | { action: "add_or_update"; toast: ToastMessage }
  | { action: "dismiss"; id: string };

let dispatchToastAction: (action: ToastAction) => void = () => {};

export function toast(
  message: string, 
  type: ToastType = "info", 
  duration?: number, 
  id?: string
): string {
  const toastId = id || Math.random().toString(36).substring(2, 9);
  const defaultDuration = type === "loading" ? 0 : 3000;
  const actualDuration = duration !== undefined ? duration : defaultDuration;

  dispatchToastAction({
    action: "add_or_update",
    toast: {
      id: toastId,
      message,
      type,
      duration: actualDuration
    }
  });

  return toastId;
}

toast.loading = (message: string, id?: string) => {
  return toast(message, "loading", 0, id);
};

toast.success = (message: string, duration = 3000, id?: string) => {
  return toast(message, "success", duration, id);
};

toast.info = (message: string, duration = 3000, id?: string) => {
  return toast(message, "info", duration, id);
};

toast.warning = (message: string, duration = 3000, id?: string) => {
  return toast(message, "warning", duration, id);
};

toast.error = (message: string, duration = 3000, id?: string) => {
  return toast(message, "error", duration, id);
};

toast.dismiss = (id: string) => {
  dispatchToastAction({ action: "dismiss", id });
};

export function ToastContainer() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const timerMap = new Map<string, NodeJS.Timeout>();

    dispatchToastAction = (action: ToastAction) => {
      if (action.action === "dismiss") {
        if (timerMap.has(action.id)) {
          clearTimeout(timerMap.get(action.id)!);
          timerMap.delete(action.id);
        }
        setToasts((prev) => prev.filter((t) => t.id !== action.id));
        return;
      }

      if (action.action === "add_or_update") {
        const item = action.toast;

        // Clear existing timer for this id if any
        if (timerMap.has(item.id)) {
          clearTimeout(timerMap.get(item.id)!);
          timerMap.delete(item.id);
        }

        setToasts((prev) => {
          const index = prev.findIndex((t) => t.id === item.id);
          if (index > -1) {
            const next = [...prev];
            next[index] = item;
            return next;
          }
          return [...prev, item];
        });

        // If duration > 0, auto-dismiss
        if (item.duration && item.duration > 0) {
          const timer = setTimeout(() => {
            setToasts((prev) => prev.filter((t) => t.id !== item.id));
            timerMap.delete(item.id);
          }, item.duration);
          timerMap.set(item.id, timer);
        }
      }
    };

    return () => {
      timerMap.forEach((timer) => clearTimeout(timer));
      timerMap.clear();
    };
  }, []);

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[120] flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            "flex items-center gap-2.5 px-4 py-2.5 rounded-lg shadow-lg border text-sm font-medium animate-in fade-in slide-in-from-top-3 min-w-[280px] bg-white pointer-events-auto transition-all",
            t.type === "success" && "border-green-200 text-green-800",
            t.type === "error" && "border-red-200 text-red-800",
            t.type === "info" && "border-blue-200 text-blue-800",
            t.type === "warning" && "border-amber-200 text-amber-800",
            t.type === "loading" && "border-blue-200 text-blue-900 bg-white"
          )}
        >
          {t.type === "success" && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
          {t.type === "error" && <XCircle className="w-4 h-4 text-red-500 shrink-0" />}
          {t.type === "info" && <Info className="w-4 h-4 text-blue-500 shrink-0" />}
          {t.type === "warning" && <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />}
          {t.type === "loading" && <Loader2 className="w-4 h-4 text-blue-600 animate-spin shrink-0" />}
          
          <span className="flex-1 text-slate-700 text-xs font-normal">{t.message}</span>
          
          {t.type !== "loading" && (
            <button
              onClick={() => {
                toast.dismiss(t.id);
              }}
              className="text-slate-400 hover:text-slate-600 ml-1 p-0.5 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
