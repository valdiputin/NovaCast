"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { cn } from "../ui/common";

/** Khung panel chứng từ có thanh tiêu đề xanh (ảnh Nhập hàng / Trả hàng) */
export function DocPanel({
  title,
  icon,
  closeHref,
  children,
  footer,
  badge,
}: {
  title: React.ReactNode;
  icon: React.ReactNode;
  closeHref: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  badge?: React.ReactNode;
}) {
  return (
    <section className="bg-white rounded-2xl border border-slate-100 shadow-[0_4px_20px_rgba(15,23,42,0.06)] overflow-hidden min-w-0">
      <div className="min-h-[56px] sm:min-h-[60px] bg-[#1565F5] text-white flex items-center justify-between gap-3 px-4 sm:px-6 py-2.5">
        <h2 className="flex flex-wrap items-center gap-2.5 sm:gap-3 text-lg sm:text-[22px] font-bold min-w-0">
          <span className="shrink-0">{icon}</span>
          <span className="truncate">{title}</span>
          {badge}
        </h2>
        <Link href={closeHref} scroll={false} className="p-1 hover:bg-white/10 rounded-lg shrink-0" aria-label="Đóng">
          <X className="w-6 h-6 sm:w-7 sm:h-7" />
        </Link>
      </div>
      <div className="p-3.5 sm:p-5 space-y-4">{children}</div>
      {footer && <div className="px-3.5 sm:px-5 pb-4 sm:pb-5 flex flex-wrap items-center justify-end gap-2.5 sm:gap-4">{footer}</div>}
    </section>
  );
}

export function FieldBox({
  label,
  required,
  icon,
  children,
  className,
}: {
  label: string;
  required?: boolean;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0 w-full", className)}>
      <div className="text-[15px] sm:text-[17px] font-semibold text-[#1E293B] mb-1.5 sm:mb-2">
        {label} {required && <span className="text-[#E5252A]">*</span>}
      </div>
      <div className="relative flex items-center min-w-0">
        {icon && <span className="absolute left-3.5 sm:left-4 text-[#1E293B] pointer-events-none">{icon}</span>}
        {children}
      </div>
    </div>
  );
}

export const panelInput =
  "w-full min-w-0 h-12 sm:h-[52px] rounded-xl border border-slate-200 bg-white text-base sm:text-[17px] text-[#1E293B] focus:outline-none focus:border-blue-500 disabled:bg-slate-50";
