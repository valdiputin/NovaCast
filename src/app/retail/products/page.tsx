import { prisma } from "@/lib/prisma";
import { getCurrentStore } from "@/lib/auth";
import { Header } from "@/components/layout/Header";
import { Card, PageBody, Pagination, withParams } from "@/components/ui/kit";
import { SearchBox, RangeSelect } from "@/components/ui/RangeSelect";
import { ProductEditor } from "./ProductEditor";
import { ProductTable, type ProductRow } from "./ProductRows";
import { barcodeSvg } from "@/lib/barcode";
import { discounted, saleState, stockState } from "@/lib/labels";
import { sellable, slowMovingVariants } from "@/lib/retailStats";
import { rangeFilter } from "@/lib/stats";
import type { Prisma } from "@prisma/client";
import Link from "next/link";

export const dynamic = "force-dynamic";

type SP = {
  q?: string;
  cat?: string;
  color?: string;
  sizeFilter?: string;
  range?: string;
  stock?: string;
  sort?: string;
  page?: string;
  size?: string;
};

export default async function RetailProductsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const store = await getCurrentStore("RETAIL");
  const sp = await searchParams;
  const pageSize = [5, 10, 20, 50].includes(Number(sp.size)) ? Number(sp.size) : 10;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = sp.q?.trim();
  const selectedColor = sp.color?.trim() || "";
  const selectedSize = sp.sizeFilter?.trim() || "";

  const where: Prisma.ProductWhereInput = {
    storeId: store.id,
    deletedAt: null,
    ...(sp.cat ? { categoryId: sp.cat } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { code: { contains: q, mode: "insensitive" } },
            { variants: { some: { OR: [{ sku: { contains: q, mode: "insensitive" } }, { barcode: { contains: q } }] } } },
          ],
        }
      : {}),
  };

  const [all, categories, allAttrVariants, slowData] = await Promise.all([
    prisma.product.findMany({
      where,
      include: { variants: { where: { deletedAt: null }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
      orderBy: sp.sort === "name" ? { name: "asc" } : sp.sort === "-name" ? { name: "desc" } : { createdAt: "asc" },
    }),
    prisma.category.findMany({
      where: { storeId: store.id, deletedAt: null },
      orderBy: { order: "asc" },
      select: { id: true, name: true },
    }),
    prisma.productVariant.findMany({
      where: { deletedAt: null, product: { storeId: store.id, deletedAt: null } },
      select: { color: true, size: true },
    }),
    sp.stock === "slow" ? slowMovingVariants(store.id, 500) : Promise.resolve(null),
  ]);

  // Tách riêng danh sách Màu và Size để tạo 2 thanh lọc độc lập
  const colorOptions = [...new Set(allAttrVariants.map((v) => v.color?.trim()).filter((x): x is string => !!x))].sort((a, b) =>
    a.localeCompare(b, "vi")
  );
  const sizeOptions = [...new Set(allAttrVariants.map((v) => v.size?.trim()).filter((x): x is string => !!x))].sort((a, b) =>
    a.localeCompare(b, "vi", { numeric: true })
  );

  // "Đã bán" theo khoảng thời gian (mặc định: tổng tích lũy)
  const range = sp.range ?? "all";
  const soldInRange =
    range === "all"
      ? null
      : await prisma.orderItem.groupBy({
          by: ["variantId"],
          where: { order: { storeId: store.id, status: { not: "CANCELLED" }, createdAt: rangeFilter(range) }, variantId: { not: null } },
          _sum: { quantity: true },
        });
  const soldMap = new Map(soldInRange?.map((s) => [s.variantId, s._sum.quantity ?? 0]));

  let rows: ProductRow[] = all
    .map((p) => {
      const matchedVariants = p.variants.filter((v) => {
        const okColor = !selectedColor || (v.color?.trim() ?? "") === selectedColor;
        const okSize = !selectedSize || (v.size?.trim() ?? "") === selectedSize;
        return okColor && okSize;
      });
      if ((selectedColor || selectedSize) && matchedVariants.length === 0) return null;

      const activeVariants = selectedColor || selectedSize ? matchedVariants : p.variants;
      const shelf = activeVariants.reduce((s, v) => s + v.shelfQty, 0);
      const warehouse = activeVariants.reduce((s, v) => s + v.warehouseQty, 0);
      const min = activeVariants.reduce((s, v) => s + v.minStock, 0);
      const price = Number(p.basePrice);
      const first = activeVariants[0] ?? p.variants[0];

      return {
        id: p.id,
        code: p.code ?? first?.sku ?? "",
        name: p.name,
        img: p.imageUrl,
        barcodeSvg: first?.barcode ? barcodeSvg(first.barcode, { height: 9 }) : "",
        variantSummary: activeVariants.map((v) => v.name).join(", "),
        cost: Number(p.costPrice),
        price,
        afterDiscount: p.discountPercent ? discounted(price, p.discountPercent) : null,
        total: shelf + warehouse,
        shelf,
        warehouse,
        sold: soldInRange ? activeVariants.reduce((s, v) => s + (soldMap.get(v.id) ?? 0), 0) : p.soldCount,
        status: saleState(p.status, shelf + warehouse, min),
        edit: {
          id: p.id,
          code: p.code ?? "",
          name: p.name,
          description: p.description ?? "",
          categoryId: p.categoryId ?? "",
          costPrice: Number(p.costPrice),
          price,
          discountPercent: p.discountPercent,
          minStock: first?.minStock ?? 5,
          maxStock: first?.maxStock ?? 100,
          imageUrl: p.imageUrl ?? "",
        },
        variants: activeVariants.map((v) => ({
          id: v.id,
          sku: v.sku,
          name: v.name,
          color: v.color ?? "",
          size: v.size ?? "",
          barcode: v.barcode ?? "",
          shelf: v.shelfQty,
          warehouse: v.warehouseQty,
          min: v.minStock,
          max: v.maxStock,
          cost: Number(v.costPrice),
          status: stockState(sellable(v), v.minStock, undefined, v.maxStock),
        })),
      };
    })
    .filter((r): r is ProductRow => r !== null);

  if (sp.stock === "low") rows = rows.filter((r) => r.variants.some((v) => v.shelf + v.warehouse <= v.min));
  if (sp.stock === "slow" && slowData) rows = rows.filter((r) => r.variants.some((v) => slowData.allIds.has(v.id)));

  const total = rows.length;
  const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);
  const params = {
    q: sp.q,
    cat: sp.cat,
    color: sp.color,
    sizeFilter: sp.sizeFilter,
    range: sp.range,
    stock: sp.stock,
    sort: sp.sort,
    size: sp.size,
  };
  const hasFilters = !!(sp.q || sp.cat || selectedColor || selectedSize || sp.stock);

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Sản phẩm & Biến thể" variant="bell" />
      <PageBody>
        <Card className="p-4 sm:p-5">
          {/* Hàng tìm kiếm + nút thêm */}
          <div className="flex flex-wrap items-center gap-3 mb-3">
            <SearchBox
              placeholder="Tìm kiếm sản phẩm, mã SKU, mã vạch..."
              value={sp.q}
              className="w-full sm:flex-1 sm:min-w-[240px] [&_input]:h-11 [&_input]:text-sm"
            />
            <ProductEditor categories={categories} buttonClass="h-11 px-5 text-sm sm:text-base rounded-xl" />
          </div>

          {/* Thanh lọc tách riêng: Loại hàng | Màu sắc | Size | Trạng thái tồn | Thời gian */}
          <div className="flex flex-wrap items-center gap-2.5 mb-4 pb-3 border-b border-slate-100">
            <RangeSelect
              param="cat"
              value={sp.cat}
              placeholder="Tất cả loại hàng"
              className="h-10 text-sm min-w-[160px]"
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
            />
            <RangeSelect
              param="color"
              value={selectedColor}
              placeholder="Tất cả màu sắc"
              className="h-10 text-sm min-w-[150px]"
              options={colorOptions.map((c) => ({ value: c, label: `Màu: ${c}` }))}
            />
            <RangeSelect
              param="sizeFilter"
              value={selectedSize}
              placeholder="Tất cả size"
              className="h-10 text-sm min-w-[135px]"
              options={sizeOptions.map((s) => ({ value: s, label: `Size: ${s}` }))}
            />
            <RangeSelect
              param="stock"
              value={sp.stock}
              placeholder="Tất cả tồn kho"
              className="h-10 text-sm min-w-[165px]"
              options={[
                { value: "low", label: "Sắp hết / Hết hàng" },
                { value: "slow", label: "Tồn lâu > 3 tháng" },
              ]}
            />
            <RangeSelect
              param="range"
              value={range}
              icon
              className="h-10 text-sm min-w-[165px]"
              options={[
                { value: "all", label: "Tất cả thời gian" },
                { value: "7d", label: "7 ngày gần nhất" },
                { value: "30d", label: "30 ngày gần nhất" },
              ]}
            />
            {hasFilters && (
              <Link
                href="/retail/products"
                className="h-10 px-3 inline-flex items-center rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Xóa bộ lọc
              </Link>
            )}
          </div>

          {sp.stock === "low" && (
            <div className="mb-3 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
              Đang lọc: sản phẩm có biến thể sắp hết / hết hàng
            </div>
          )}
          {sp.stock === "slow" && (
            <div className="mb-3 px-3 py-2 rounded-xl bg-purple-50 border border-purple-200 text-xs font-semibold text-purple-800">
              Đang lọc: hàng tồn kho lâu trên 3 tháng không bán được hoặc bán quá ít &amp; tồn nhiều
            </div>
          )}

          <ProductTable
            rows={pageRows}
            categories={categories}
            sortHref={withParams("/retail/products", params, { sort: sp.sort === "name" ? "-name" : "name", page: undefined })}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
            <Pagination
              page={page}
              totalPages={Math.max(1, Math.ceil(total / pageSize))}
              hrefFor={(p) => withParams("/retail/products", params, { page: p })}
            />
            <div className="flex items-center gap-2.5 text-sm text-[#1E293B]">
              Hiển thị
              <RangeSelect
                param="size"
                value={String(pageSize)}
                className="h-10 text-sm"
                options={[5, 10, 20, 50].map((n) => ({ value: String(n), label: `${n} / trang` }))}
              />
            </div>
          </div>
        </Card>
      </PageBody>
    </div>
  );
}
