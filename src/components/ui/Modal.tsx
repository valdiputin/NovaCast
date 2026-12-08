"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { cn } from "./common";

export function Modal({
  open,
  onClose,
  title,
  icon,
  children,
  width = "max-w-xl",
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  icon?: React.ReactNode;
  children: React.ReactNode;
  width?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2.5 sm:p-4 bg-slate-900/50 backdrop-blur-[1px]"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className={cn(
          "w-full bg-white rounded-2xl sm:rounded-3xl shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden text-left font-normal whitespace-normal",
          width
        )}
      >
        <div className="flex items-center justify-between gap-3 px-4 sm:px-7 pt-4 sm:pt-6 pb-3.5 sm:pb-4 border-b border-slate-100 shrink-0">
          <h3 className="flex items-center gap-2.5 sm:gap-3 text-lg sm:text-2xl font-bold text-[#1E293B] min-w-0">
            <span className="shrink-0">{icon}</span>
            <span className="truncate">{title}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 shrink-0"
            aria-label="Đóng"
          >
            <X className="w-6 h-6 sm:w-7 sm:h-7" />
          </button>
        </div>
        <div className="px-4 sm:px-7 py-4 sm:py-5 overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </div>
  );
}

export const field =
  "w-full min-w-0 max-w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-base sm:text-[15px] text-[#1E293B] focus:outline-none focus:border-blue-500";
export const labelCls = "block text-sm font-semibold text-[#1E293B] mb-1.5";
export const btnPrimary =
  "inline-flex items-center justify-center gap-2 h-11 sm:h-12 px-5 sm:px-6 rounded-xl bg-[#1565F5] hover:bg-[#0F55D8] text-white font-semibold text-[15px] sm:text-[16px] disabled:opacity-50";
export const btnRed =
  "inline-flex items-center justify-center gap-2 h-11 sm:h-12 px-5 sm:px-6 rounded-xl bg-[#E5252A] hover:bg-[#CC1F24] text-white font-semibold text-[15px] sm:text-[16px] disabled:opacity-50";
export const btnGhost =
  "inline-flex items-center justify-center gap-2 h-11 sm:h-12 px-5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[#1E293B] font-semibold text-[15px] sm:text-[16px] disabled:opacity-50";
