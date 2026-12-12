"use client";

import { Fragment, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronDown, ScanBarcode, Trash2, Printer, Info, HelpCircle, ChevronsUpDown, Plus, Minus } from "lucide-react";
import { Thumb, BarcodeImg } from "@/components/ui/Thumb";
import { Pill, TD, TH } from "@/components/ui/kit";
import { ActionButton } from "@/components/ui/ActionButton";
import { ProductEditor, type RetailProductValue } from "./ProductEditor";
import { deleteProductAction } from "@/app/actions/catalog";
import { quickAdjustVariantStockAction } from "@/app/actions/inventory";
import { formatCurrency } from "@/lib/format";
import type { Tone } from "@/lib/labels";
import { cn } from "@/components/ui/common";

export interface ProductRow {
  id: string;
  code: string;
  name: string;
  img: string | null;
  barcodeSvg: string;
  variantSummary: string;
  cost: number;
  price: number;
  afterDiscount: number | null;
  total: number;
  shelf: number;
  warehouse: number;
  sold: number;
  status: { label: string; tone: Tone };
  edit: RetailProductValue;
  variants: {
    id: string;
    sku: string;
    name: string;
    color?: string;
    size?: string;
    barcode: string;
    shelf: number;
    warehouse: number;
    min: number;
    max?: number;
    cost: number;
    status: { label: string; tone: Tone };
  }[];
}

/** Bảng "Sản phẩm & Biến thể": chọn nhiều để in tem, chỉnh nhanh +/- tồn kho, bấm ⌄ để xem từng biến thể */
export function ProductTable({
  rows,
  categories,
  sortHref,
}: {
  rows: ProductRow[];
  categories: { id: string; name: string }[];
  sortHref: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [adjustingId, setAdjustingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const ids = rows.filter((r) => selected[r.id]).map((r) => r.id);
  const allChecked = rows.length > 0 && ids.length === rows.length;

  function handleQuickAdjust(variantId: string, delta: number, label: string) {
    setAdjustingId(variantId);
    startTransition(async () => {
      const res = await quickAdjustVariantStockAction({ variantId, delta });
      setAdjustingId(null);
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      toast.success(`${delta > 0 ? "+" : ""}${delta} (${label}) → Tồn hiện tại: ${res.total}`);
      router.refresh();
    });
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px]">
        <thead className="bg-[#F1F5FD]">
          <tr>
            <th className={TH + " w-12 text-center"}>
              <input
                type="checkbox"
                className="w-4 h-4 rounded border-slate-300"
                aria-label="Chọn tất cả"
                checked={allChecked}
                onChange={(e) => setSelected(Object.fromEntries(rows.map((r) => [r.id, e.target.checked])))}
              />
            </th>
            <th className={TH + " text-sm"}>Ảnh &amp; Mã vạch</th>
            <th className={TH + " text-sm"}>
              <Link href={sortHref} className="inline-flex items-center gap-1.5">
                Tên sản phẩm <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400" />
              </Link>
            </th>
            <th className={TH + " text-sm"}>
              Giá vốn / Giá bán <Info className="inline w-3.5 h-3.5 text-slate-400 -mt-0.5" />
            </th>
            <th className={TH + " text-sm"}>Tồn kho (Kệ / Kho)</th>
            <th className={TH + " text-sm text-center"}>
              Đã bán <HelpCircle className="inline w-3.5 h-3.5 text-slate-400 -mt-0.5" />
            </th>
            <th className={TH + " text-sm text-center"}>Trạng thái</th>
            <th className={TH + " text-sm text-center"}>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {ids.length > 0 && (
            <tr>
              <td colSpan={8} className="px-4 py-2 bg-blue-50 text-sm">
                <span className="font-semibold text-[#1E293B] mr-4">Đã chọn {ids.length} sản phẩm</span>
                <Link
                  href={`/print/labels?ids=${ids.join(",")}`}
                  target="_blank"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-blue-200 text-[#1565F5] text-xs font-semibold"
                >
                  <Printer className="w-3.5 h-3.5" /> In tem mã vạch
                </Link>
                <button onClick={() => setSelected({})} className="ml-3 text-xs text-slate-500 hover:text-slate-800">
                  Bỏ chọn
                </button>
              </td>
            </tr>
          )}
          {rows.map((r) => {
            const primaryVariant = r.variants[0];
            const isPrimaryBusy = primaryVariant ? adjustingId === primaryVariant.id : false;

            return (
              <Fragment key={r.id}>
                <tr className="border-t border-slate-100 hover:bg-slate-50/40">
                  <td className={TD + " text-center py-3"}>
                    <input
                      type="checkbox"
                      className="w-4 h-4 rounded border-slate-300"
                      checked={!!selected[r.id]}
                      onChange={(e) => setSelected({ ...selected, [r.id]: e.target.checked })}
                      aria-label={`Chọn ${r.name}`}
                    />
                  </td>
                  <td className={TD + " py-3"}>
                    <div className="flex items-center gap-2.5">
                      <Thumb src={r.img} alt={r.name} size={56} />
                      <div className="w-[84px]">
                        <BarcodeImg svg={r.barcodeSvg} className="h-6 w-[80px]" />
                        <div className="text-xs text-[#1E293B] mt-0.5 text-center font-medium">{r.code}</div>
                      </div>
                    </div>
                  </td>
                  <td className={TD + " py-3"}>
                    <button
                      className="flex items-center gap-2 text-left"
                      onClick={() => setOpen({ ...open, [r.id]: !open[r.id] })}
                      title="Xem biến thể"
                    >
                      <span>
                        <span className="block text-[15px] font-semibold text-[#1E293B] leading-snug">{r.name}</span>
                        <span className="block text-xs text-slate-500 mt-0.5">
                          {r.variants.length} biến thể · {r.variantSummary}
                        </span>
                      </span>
                      <ChevronDown className={cn("w-4 h-4 shrink-0 text-slate-400 transition-transform", open[r.id] && "rotate-180")} />
                    </button>
                  </td>
                  <td className={TD + " whitespace-nowrap py-3"}>
                    <div className="text-xs text-slate-500">
                      Vốn: <span className="line-through">{formatCurrency(r.cost)}</span>
                    </div>
                    <div className="text-[15px] font-bold text-[#1565F5]">Bán: {formatCurrency(r.price)}</div>
                    {r.afterDiscount !== null && (
                      <div className="text-xs font-semibold text-emerald-600">Sau KM: {formatCurrency(r.afterDiscount)}</div>
                    )}
                  </td>
                  <td className={TD + " whitespace-nowrap py-3"}>
                    <div className="flex items-center gap-2">
                      {primaryVariant && (
                        <button
                          type="button"
                          disabled={isPrimaryBusy || primaryVariant.shelf + primaryVariant.warehouse <= 0}
                          onClick={() => handleQuickAdjust(primaryVariant.id, -1, `${r.name} - ${primaryVariant.name}`)}
                          title={`Giảm 1 (${primaryVariant.name})`}
                          className="w-7 h-7 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 disabled:opacity-40 flex items-center justify-center transition"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <span className="text-[15px] font-bold text-[#1E293B] min-w-[2.5rem] text-center tabular-nums">
                        {r.total}
                      </span>
                      {primaryVariant && (
                        <button
                          type="button"
                          disabled={isPrimaryBusy}
                          onClick={() => handleQuickAdjust(primaryVariant.id, 1, `${r.name} - ${primaryVariant.name}`)}
                          title={`Tăng 1 (${primaryVariant.name})`}
                          className="w-7 h-7 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-emerald-50 hover:text-emerald-600 hover:border-emerald-200 disabled:opacity-40 flex items-center justify-center transition"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      Kệ: {r.shelf} | Kho: {r.warehouse}
                    </div>
                  </td>
                  <td className={TD + " text-center text-[15px] font-semibold text-[#1E293B] py-3"}>
                    {r.sold.toLocaleString("vi-VN")}
                  </td>
                  <td className={TD + " text-center py-3"}>
                    <Pill label={r.status.label} tone={r.status.tone} className="text-xs px-3 py-1" />
                  </td>
                  <td className={TD + " py-3"}>
                    <div className="flex items-center justify-center gap-2">
                      <Link
                        href={`/print/labels?ids=${r.id}`}
                        target="_blank"
                        className="w-9 h-9 rounded-xl bg-blue-50 text-[#1565F5] flex items-center justify-center hover:bg-blue-100"
                        title="In tem mã vạch"
                      >
                        <ScanBarcode className="w-5 h-5" />
                      </Link>
                      <ProductEditor
                        categories={categories}
                        product={r.edit}
                        buttonClass="w-9 h-9 rounded-xl bg-blue-50 text-[#1565F5] flex items-center justify-center hover:bg-blue-100"
                      />
                      <ActionButton
                        action={deleteProductAction.bind(null, r.id)}
                        confirmText={`Xóa sản phẩm "${r.name}"? Nếu đã có giao dịch kho, sản phẩm sẽ chuyển sang "Ngừng bán".`}
                        successText="Đã xóa sản phẩm"
                        altSuccess={{ key: "deactivated", text: "Sản phẩm đã có giao dịch kho → chuyển sang Ngừng bán" }}
                        className="w-9 h-9 rounded-xl bg-rose-50 text-[#E5252A] flex items-center justify-center hover:bg-rose-100"
                        title="Xóa"
                      >
                        <Trash2 className="w-5 h-5" fill="currentColor" stroke="white" />
                      </ActionButton>
                    </div>
                  </td>
                </tr>
                {open[r.id] &&
                  r.variants.map((v) => {
                    const vTotal = v.shelf + v.warehouse;
                    const isBusy = adjustingId === v.id;
                    return (
                      <tr key={v.id} className="bg-slate-50/70 text-xs sm:text-sm">
                        <td />
                        <td className={TD + " py-2 text-slate-500"}>
                          <div className="font-medium text-slate-700">{v.sku}</div>
                          <div className="text-[11px] text-slate-400">{v.barcode}</div>
                        </td>
                        <td className={TD + " py-2 text-[#1E293B]"}>
                          <span className="font-medium">↳ {v.name}</span>
                          <div className="flex flex-wrap gap-1.5 mt-1">
                            {v.color && (
                              <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] text-slate-600">
                                Màu: {v.color}
                              </span>
                            )}
                            {v.size && (
                              <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] text-slate-600">
                                Size: {v.size}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className={TD + " py-2 text-slate-500"}>Vốn TB: {formatCurrency(v.cost)}</td>
                        <td className={TD + " py-2 whitespace-nowrap"}>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy || vTotal <= 0}
                              onClick={() => handleQuickAdjust(v.id, -1, `${r.name} - ${v.name}`)}
                              className="w-6 h-6 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 flex items-center justify-center"
                              title="Giảm 1"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="font-semibold text-[#1E293B] min-w-[2rem] text-center tabular-nums">{vTotal}</span>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleQuickAdjust(v.id, 1, `${r.name} - ${v.name}`)}
                              className="w-6 h-6 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-emerald-50 hover:text-emerald-600 disabled:opacity-40 flex items-center justify-center"
                              title="Tăng 1"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                            <span className="text-xs text-slate-500">
                              (Kệ: {v.shelf} | Kho: {v.warehouse} · Min: {v.min})
                            </span>
                          </div>
                        </td>
                        <td />
                        <td className={TD + " py-2 text-center"}>
                          <Pill label={v.status.label} tone={v.status.tone} className="text-xs" />
                        </td>
                        <td />
                      </tr>
                    );
                  })}
              </Fragment>
            );
          })}
          {rows.length === 0 && (
            <tr>
              <td colSpan={8} className="py-10 text-center text-sm text-slate-400">
                Không có sản phẩm phù hợp với bộ lọc hiện tại
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
