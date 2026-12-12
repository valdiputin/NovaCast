import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentStore } from "@/lib/auth";
import { Header } from "@/components/layout/Header";
import { Card, CardTitle, Change, KpiStat, PageBody, Pill, pctChange, TH, TD, IconTile } from "@/components/ui/kit";
import { LinkTabs } from "@/components/ui/Tabs";
import { Thumb } from "@/components/ui/Thumb";
import { RetailComboChart, TopProductsChart } from "@/components/charts/Charts";
import { RangeSelect } from "@/components/ui/RangeSelect";
import { LowStockConfigModal } from "@/components/retail/LowStockConfigModal";
import { dayRange, lastDays, bucketByDay } from "@/lib/stats";
import { lowStockVariants, sellable, slowMovingVariants, syncRetailAlerts } from "@/lib/retailStats";
import { stockState } from "@/lib/labels";
import { startOfVnDay } from "@/lib/date";
import {
  ShoppingBag, Box, ShoppingCart, Users, BarChart3, AlertTriangle, ArrowRight, ChevronRight, Undo2, Tag, CircleDollarSign, Clock3, Sparkles,
} from "lucide-react";

export const dynamic = "force-dynamic";
const money = (n: number) => `${n.toLocaleString("vi-VN")} ₫`;

export default async function RetailDashboard({ searchParams }: { searchParams: Promise<{ tab?: string; days?: string }> }) {
  const store = await getCurrentStore("RETAIL");
  const sp = await searchParams;
  const tab = sp.tab === "stock" ? "stock" : "sales";
  await syncRetailAlerts(store.id);

  const tabs = (
    <div className="flex items-center gap-2.5 flex-wrap">
      <LinkTabs
        active={tab}
        tabs={[
          { key: "sales", label: "Bán hàng", href: "/retail" },
          { key: "stock", label: "Tồn kho", href: "/retail?tab=stock" },
        ]}
      />
      <Link
        href="/retail/reports"
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 text-indigo-700 text-xs sm:text-sm font-semibold hover:bg-indigo-100 transition"
      >
        <Sparkles className="w-4 h-4" /> Báo cáo AI &amp; Excel
      </Link>
    </div>
  );

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Tổng quan" actions={tabs} />
      <PageBody>
        {tab === "sales" ? <SalesTab storeId={store.id} /> : <StockTab storeId={store.id} days={sp.days === "30" ? 30 : 7} />}
      </PageBody>
    </div>
  );
}

async function SalesTab({ storeId }: { storeId: string }) {
  const days = lastDays(7);
  const weekAgo = new Date(startOfVnDay().getTime() - 6 * 86_400_000);
  const [ordersToday, ordersY, chartOrders, variants, variantsOld, custToday, custY, pending, returnsToday, low, categories, weekItems, moves7] =
    await Promise.all([
      prisma.order.findMany({ where: { storeId, createdAt: dayRange(0), status: { not: "CANCELLED" } }, select: { totalAmount: true } }),
      prisma.order.findMany({ where: { storeId, createdAt: dayRange(1), status: { not: "CANCELLED" } }, select: { totalAmount: true } }),
      prisma.order.findMany({ where: { storeId, createdAt: { gte: days[0].start }, status: { not: "CANCELLED" } }, select: { createdAt: true, totalAmount: true } }),
      prisma.productVariant.findMany({ where: { deletedAt: null, product: { storeId, deletedAt: null } }, select: { shelfQty: true, warehouseQty: true } }),
      prisma.productVariant.count({ where: { deletedAt: null, product: { storeId, deletedAt: null }, createdAt: { lt: weekAgo } } }),
      prisma.partner.count({ where: { storeId, type: "CUSTOMER", createdAt: dayRange(0) } }),
      prisma.partner.count({ where: { storeId, type: "CUSTOMER", createdAt: dayRange(1) } }),
      prisma.order.count({ where: { storeId, status: "PENDING" } }),
      prisma.returnSlip.count({ where: { storeId, kind: "CUSTOMER_RETURN", slipDate: dayRange(0), status: { not: "CANCELLED" } } }),
      lowStockVariants(storeId, 5),
      prisma.category.findMany({ where: { storeId, deletedAt: null }, orderBy: { order: "asc" }, select: { id: true, name: true, minStock: true } }),
      prisma.orderItem.groupBy({ by: ["productName"], where: { order: { storeId, createdAt: { gte: weekAgo }, status: { not: "CANCELLED" } } }, _sum: { quantity: true }, orderBy: { _sum: { quantity: "desc" } }, take: 1 }),
      prisma.stockMovement.aggregate({ where: { storeId, createdAt: { gte: weekAgo }, variantId: { not: null }, toLocation: { kind: { not: "DAMAGED" } } }, _sum: { quantityChange: true } }),
    ]);

  const sum = (r: { totalAmount: bigint }[]) => r.reduce((s, o) => s + Number(o.totalAmount), 0);
  const revenue = bucketByDay(days, chartOrders, (o) => o.createdAt, (o) => Number(o.totalAmount));
  const counts = bucketByDay(days, chartOrders, (o) => o.createdAt, () => 1);
  const stockNow = variants.reduce((s, v) => s + sellable(v), 0);
  const stockWeekAgo = stockNow - (moves7._sum.quantityChange ?? 0);

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
        <KpiStat icon={<ShoppingBag className="w-7 h-7" strokeWidth={2.2} />} tileClass="bg-blue-50 text-[#1565F5]" value={money(sum(ordersToday))} label="Doanh thu hôm nay" sub={<Change value={pctChange(sum(ordersToday), sum(ordersY))} />} />
        <KpiStat icon={<Box className="w-7 h-7" />} tileClass="bg-blue-50 text-[#1565F5]" value={variants.length.toLocaleString("vi-VN")} label="Tổng biến thể SP" sub={<Change value={pctChange(variants.length, variantsOld)} />} />
        <KpiStat icon={<ShoppingCart className="w-7 h-7" fill="currentColor" />} tileClass="bg-emerald-50 text-emerald-600" value={ordersToday.length.toLocaleString("vi-VN")} label="Đơn hàng hôm nay" sub={<Change value={pctChange(ordersToday.length, ordersY.length)} />} />
        <KpiStat icon={<Users className="w-7 h-7" fill="currentColor" />} tileClass="bg-blue-50 text-[#1565F5]" value={custToday} label="Khách hàng mới" sub={<Change value={pctChange(custToday, custY)} />} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_590px] gap-5">
        <Card className="p-5 sm:p-6">
          <CardTitle icon={<BarChart3 className="w-6 h-6 text-[#1565F5]" />}>Doanh thu 7 ngày gần nhất</CardTitle>
          <RetailComboChart data={days.map((d, i) => ({ label: d.label, revenue: revenue[i], orders: counts[i] }))} />
        </Card>
        <Card className="p-5 sm:p-6">
          <CardTitle
            icon={<AlertTriangle className="w-7 h-7 text-white" fill="#E5252A" />}
            right={
              <div className="flex items-center gap-2 flex-wrap">
                <LowStockConfigModal categories={categories} />
                <Link href="/retail/products?stock=low" className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-50 text-[#1565F5] text-xs font-semibold hover:bg-blue-100">
                  Xem tất cả <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            }
          >
            Cảnh báo sắp hết hàng ({low.count})
          </CardTitle>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[440px]">
              <thead className="bg-[#F1F5FD]">
                <tr>
                  <th className={TH + " text-xs rounded-l-xl"}>Sản phẩm / Loại</th>
                  <th className={TH + " text-xs text-center"}>Tồn / Ngưỡng</th>
                  <th className={TH + " text-xs text-center rounded-r-xl"}>Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {low.rows.map(({ v, qty }) => {
                  const s = stockState(qty, v.minStock);
                  return (
                    <tr key={v.id}>
                      <td className={TD + " py-2.5"}>
                        <span className="flex items-center gap-2.5">
                          <Thumb src={v.product.imageUrl} alt={v.product.name} size={38} />
                          <span className="min-w-0">
                            <span className="block font-semibold text-[#1E293B] truncate">{v.product.name}</span>
                            <span className="flex items-center gap-1.5 text-xs text-slate-500">
                              <span>{v.name}</span>
                              {v.product.category?.name && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px]">
                                  {v.product.category.name}
                                </span>
                              )}
                            </span>
                          </span>
                        </span>
                      </td>
                      <td className={TD + " text-center whitespace-nowrap"}>
                        <span className="font-bold text-rose-600">{qty}</span>
                        <span className="text-slate-400"> / {v.minStock}</span>
                      </td>
                      <td className={TD + " text-center"}>
                        <Pill label={s.label} tone={s.tone} className="text-xs" />
                      </td>
                    </tr>
                  );
                })}
                {low.rows.length === 0 && (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-sm text-slate-400">Không có sản phẩm nào sắp hết</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
        <BottomCard icon={<Box className="w-7 h-7" />} tile="bg-blue-50 text-[#1565F5]" label="Tồn kho hiện tại" value={<>{stockNow.toLocaleString("vi-VN")} <span className="text-sm font-medium">sản phẩm</span></>} extra={<Change value={pctChange(stockNow, stockWeekAgo)} />} />
        <BottomCard icon={<ShoppingCart className="w-7 h-7" fill="currentColor" />} tile="bg-purple-50 text-purple-600" label="Đơn hàng chờ xử lý" value={`${pending} đơn`} href="/retail/orders?status=PENDING" />
        <BottomCard icon={<Undo2 className="w-7 h-7" />} tile="bg-emerald-50 text-emerald-600" label="Trả hàng hôm nay" value={`${returnsToday} đơn`} href="/retail/returns" />
        <BottomCard icon={<Tag className="w-7 h-7" />} tile="bg-purple-50 text-purple-600" label="Sản phẩm bán chạy" value={<>{weekItems[0]?.productName ?? "—"} 🔥</>} href="/retail?tab=stock" />
      </div>
    </>
  );
}

function BottomCard({ icon, tile, label, value, extra, href }: { icon: React.ReactNode; tile: string; label: string; value: React.ReactNode; extra?: React.ReactNode; href?: string }) {
  const body = (
    <Card className="p-4 sm:p-5 flex items-center gap-3.5 h-full hover:border-blue-200 transition">
      <IconTile className={tile}>{icon}</IconTile>
      <div className="flex-1 min-w-0">
        <div className="text-xs sm:text-sm text-slate-600">{label}</div>
        <div className="text-lg sm:text-xl font-bold text-[#1E293B] flex items-center gap-2 flex-wrap">
          {value} {extra}
        </div>
      </div>
      {href && <ChevronRight className="w-5 h-5 text-slate-500" />}
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

async function StockTab({ storeId, days }: { storeId: string; days: number }) {
  const since = new Date(startOfVnDay().getTime() - (days - 1) * 86_400_000);
  const [ordersToday, ordersY, variants, low, slow, categories, top] = await Promise.all([
    prisma.order.findMany({ where: { storeId, createdAt: dayRange(0), status: { not: "CANCELLED" } }, select: { subtotal: true } }),
    prisma.order.findMany({ where: { storeId, createdAt: dayRange(1), status: { not: "CANCELLED" } }, select: { subtotal: true } }),
    prisma.productVariant.findMany({ where: { deletedAt: null, product: { storeId, deletedAt: null } }, select: { id: true, shelfQty: true, warehouseQty: true, costPrice: true } }),
    lowStockVariants(storeId, 6),
    slowMovingVariants(storeId, 8),
    prisma.category.findMany({ where: { storeId, deletedAt: null }, orderBy: { order: "asc" }, select: { id: true, name: true, minStock: true } }),
    prisma.orderItem.groupBy({ by: ["productName"], where: { order: { storeId, createdAt: { gte: since }, status: { not: "CANCELLED" } } }, _sum: { quantity: true }, orderBy: { _sum: { quantity: "desc" } }, take: 5 }),
  ]);

  const sumSub = (r: { subtotal: bigint }[]) => r.reduce((s, o) => s + Number(o.subtotal), 0);
  const value = variants.reduce((s, v) => s + sellable(v) * Number(v.costPrice), 0);
  const imgs = await prisma.product.findMany({ where: { storeId, name: { in: top.map((t) => t.productName) } }, select: { name: true, imageUrl: true } });

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
        <KpiStat icon={<CircleDollarSign className="w-7 h-7" fill="currentColor" stroke="white" />} tileClass="bg-blue-50 text-[#1565F5]" value={money(sumSub(ordersToday))} label="Doanh thu hôm nay" sub={<Change value={pctChange(sumSub(ordersToday), sumSub(ordersY))} />} />
        <KpiStat icon={<Box className="w-7 h-7" />} tileClass="bg-blue-50 text-[#1565F5]" value={money(value)} label="Tổng giá trị hàng tồn" />
        <KpiStat icon={<AlertTriangle className="w-7 h-7" fill="currentColor" stroke="white" />} tileClass="bg-amber-50 text-amber-500" value={low.count} label="Cảnh báo sắp hết hàng" sub={<span className="text-xs font-semibold text-rose-500">Cần nhập thêm hàng</span>} href="/retail/products?stock=low" />
        <KpiStat icon={<Clock3 className="w-7 h-7" />} tileClass="bg-purple-50 text-purple-600" value={slow.count} label="Tồn kho lâu (> 3 tháng / bán chậm)" sub={<span className="text-xs font-semibold text-purple-600">Xem hàng cần xả kho</span>} href="/retail/products?stock=slow" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_640px] gap-5">
        <Card className="p-5 sm:p-6">
          <CardTitle
            icon={<BarChart3 className="w-6 h-6 text-[#1565F5]" />}
            right={<RangeSelect param="days" value={String(days)} options={[{ value: "7", label: "7 ngày gần nhất" }, { value: "30", label: "30 ngày gần nhất" }]} />}
          >
            Top 5 sản phẩm bán chạy nhất {days === 7 ? "tuần" : "30 ngày"}
          </CardTitle>
          <TopProductsChart data={top.map((t) => ({ name: t.productName, qty: t._sum.quantity ?? 0, img: imgs.find((i) => i.name === t.productName)?.imageUrl ?? "" }))} />
        </Card>

        <Card className="p-5 sm:p-6">
          <CardTitle
            icon={<AlertTriangle className="w-7 h-7 text-white" fill="#E5252A" />}
            right={
              <div className="flex items-center gap-2 flex-wrap">
                <LowStockConfigModal categories={categories} />
                <Link href="/retail/products?stock=low" className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-50 text-[#1565F5] text-xs font-semibold hover:bg-blue-100">
                  Xem tất cả <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            }
          >
            Cảnh báo hàng sắp hết ({low.count})
          </CardTitle>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px]">
              <thead className="bg-[#F1F5FD]">
                <tr>
                  <th className={TH + " text-xs rounded-l-xl"}>Sản phẩm</th>
                  <th className={TH + " text-xs"}>Loại</th>
                  <th className={TH + " text-xs text-center"}>Tồn / Min</th>
                  <th className={TH + " text-xs text-center rounded-r-xl"}>Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {low.rows.map(({ v, qty }) => {
                  const s = stockState(qty, v.minStock);
                  return (
                    <tr key={v.id}>
                      <td className={TD + " py-2.5"}>
                        <span className="flex items-center gap-2.5">
                          <Thumb src={v.product.imageUrl} alt={v.product.name} size={36} />
                          <span>
                            <span className="block font-medium text-[#1E293B]">{v.product.name}</span>
                            <span className="block text-xs text-slate-400">{v.sku} · {v.name}</span>
                          </span>
                        </span>
                      </td>
                      <td className={TD + " text-xs text-slate-600"}>{v.product.category?.name ?? "—"}</td>
                      <td className={TD + " text-center whitespace-nowrap"}>
                        <span className="font-bold text-rose-600">{qty}</span>
                        <span className="text-slate-400"> / {v.minStock}</span>
                      </td>
                      <td className={TD + " text-center"}><Pill label={s.label} tone={s.tone} className="text-xs" /></td>
                    </tr>
                  );
                })}
                {low.rows.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-sm text-slate-400">Không có sản phẩm nào sắp hết</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Bảng cảnh báo tồn kho lâu > 3 tháng hoặc bán rất chậm & tồn nhiều */}
      <Card className="p-5 sm:p-6">
        <CardTitle
          icon={<Clock3 className="w-6 h-6 text-purple-600" />}
          right={
            <Link href="/retail/products?stock=slow" className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-purple-50 text-purple-700 text-xs font-semibold hover:bg-purple-100">
              Xem tất cả ({slow.count}) <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          }
        >
          Cảnh báo tồn kho lâu (&gt; 3 tháng không bán / bán quá ít &amp; tồn nhiều)
        </CardTitle>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px]">
            <thead className="bg-purple-50/70">
              <tr>
                <th className={TH + " text-xs rounded-l-xl"}>Sản phẩm &amp; SKU</th>
                <th className={TH + " text-xs"}>Loại</th>
                <th className={TH + " text-xs text-center"}>Tồn kho</th>
                <th className={TH + " text-xs text-center"}>Bán trong 90 ngày</th>
                <th className={TH + " text-xs rounded-r-xl"}>Lý do cảnh báo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {slow.rows.map(({ v, qty, sold90, reason }) => (
                <tr key={v.id}>
                  <td className={TD + " py-2.5"}>
                    <span className="flex items-center gap-2.5">
                      <Thumb src={v.product.imageUrl} alt={v.product.name} size={36} />
                      <span>
                        <span className="block font-medium text-[#1E293B]">{v.product.name} ({v.name})</span>
                        <span className="block text-xs text-slate-400">{v.sku}</span>
                      </span>
                    </span>
                  </td>
                  <td className={TD + " text-xs text-slate-600"}>{v.product.category?.name ?? "—"}</td>
                  <td className={TD + " text-center font-bold text-purple-700"}>{qty}</td>
                  <td className={TD + " text-center text-slate-600"}>{sold90}</td>
                  <td className={TD}>
                    <span className="inline-flex px-2.5 py-1 rounded-full bg-purple-50 text-purple-700 text-xs font-semibold">
                      {reason}
                    </span>
                  </td>
                </tr>
              ))}
              {slow.rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-sm text-slate-400">
                    Chưa có mặt hàng nào tồn kho lâu trên 3 tháng hoặc bán quá chậm
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
