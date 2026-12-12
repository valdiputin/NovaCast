"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { SlidersHorizontal } from "lucide-react";
import { Modal, field, btnGhost } from "@/components/ui/Modal";
import { updateCategoryMinStockAction } from "@/app/actions/catalog";

export interface CategoryThresholdItem {
  id: string;
  name: string;
  minStock: number;
}

export function LowStockConfigModal({ categories }: { categories: CategoryThresholdItem[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, number>>(
    Object.fromEntries(categories.map((c) => [c.id, c.minStock]))
  );
  const [savingId, setSavingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function handleSave(cat: CategoryThresholdItem) {
    const minStock = Math.max(0, Number(values[cat.id] ?? cat.minStock));
    setSavingId(cat.id);
    startTransition(async () => {
      const res = await updateCategoryMinStockAction({ categoryId: cat.id, minStock });
      setSavingId(null);
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      toast.success(`Đã cập nhật ngưỡng sắp hết của "${cat.name}" = ${minStock} (áp dụng ${res.updatedVariants} biến thể)`);
      router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setValues(Object.fromEntries(categories.map((c) => [c.id, c.minStock])));
          setOpen(true);
        }}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100 transition"
        title="Chỉnh ngưỡng cảnh báo sắp hết theo từng loại sản phẩm"
      >
        <SlidersHorizontal className="w-3.5 h-3.5" /> Chỉnh theo loại SP
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Cấu hình cảnh báo sắp hết theo loại sản phẩm"
        icon={<SlidersHorizontal className="w-6 h-6 text-amber-600" />}
        width="max-w-xl"
      >
        <div className="space-y-3">
          <p className="text-xs sm:text-sm text-slate-500">
            Khi thay đổi định mức tối thiểu của một loại hàng, hệ thống sẽ áp dụng cho toàn bộ sản phẩm thuộc loại đó để cảnh báo kịp thời.
          </p>
          {categories.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-400">Chưa có loại sản phẩm nào</div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
              {categories.map((cat) => (
                <div key={cat.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="font-medium text-sm text-slate-800">{cat.name}</div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      value={values[cat.id] ?? cat.minStock}
                      onChange={(e) => setValues({ ...values, [cat.id]: Number(e.target.value) })}
                      className={field + " w-24 h-9 text-sm text-center"}
                      aria-label={`Định mức tối thiểu cho ${cat.name}`}
                    />
                    <button
                      type="button"
                      disabled={savingId === cat.id}
                      onClick={() => handleSave(cat)}
                      className="px-3 h-9 rounded-xl bg-[#1565F5] text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
                    >
                      {savingId === cat.id ? "Đang lưu..." : "Áp dụng"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="flex justify-end pt-2">
            <button type="button" onClick={() => setOpen(false)} className={btnGhost}>
              Đóng
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
