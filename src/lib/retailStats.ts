import { prisma } from "./prisma";
import { NotificationType } from "@prisma/client";

/** Tồn bán được của biến thể = Kệ + Kho (không tính vị trí Hàng lỗi) */
export const sellable = (v: { shelfQty: number; warehouseQty: number }) => v.shelfQty + v.warehouseQty;

/** Danh sách biến thể sắp hết / hết hàng, sắp theo tỉ lệ tồn / định mức (thấp nhất trước) */
export async function lowStockVariants(storeId: string, take = 5) {
  const variants = await prisma.productVariant.findMany({
    where: { deletedAt: null, product: { storeId, deletedAt: null, status: { not: "INACTIVE" } } },
    include: { product: { include: { category: { select: { id: true, name: true, minStock: true } } } } },
  });
  const low = variants
    .map((v) => ({ v, qty: sellable(v), ratio: v.minStock ? sellable(v) / v.minStock : 99 }))
    .filter((x) => x.qty <= x.v.minStock)
    .sort((a, b) => a.ratio - b.ratio || a.qty - b.qty);
  return { count: low.length, rows: low.slice(0, take) };
}

/**
 * Danh sách biến thể tồn kho lâu (> 90 ngày không bán được hoặc bán quá ít <= 2 trong 90 ngày nhưng tồn >= 20 hoặc >= 3x minStock)
 */
export async function slowMovingVariants(storeId: string, take = 10) {
  const ninetyDaysAgo = new Date(Date.now() - 90 * 86_400_000);
  const [variants, recentSales] = await Promise.all([
    prisma.productVariant.findMany({
      where: { deletedAt: null, product: { storeId, deletedAt: null, status: { not: "INACTIVE" } } },
      include: { product: { include: { category: { select: { id: true, name: true } } } } },
    }),
    prisma.orderItem.groupBy({
      by: ["variantId"],
      where: {
        variantId: { not: null },
        order: { storeId, status: { not: "CANCELLED" }, createdAt: { gte: ninetyDaysAgo } },
      },
      _sum: { quantity: true },
    }),
  ]);

  const sold90Map = new Map(recentSales.map((r) => [r.variantId!, r._sum.quantity ?? 0]));

  const slow = variants
    .map((v) => {
      const qty = sellable(v);
      const sold90 = sold90Map.get(v.id) ?? 0;
      const ageDays = Math.floor((Date.now() - v.product.createdAt.getTime()) / 86_400_000);
      const unusedOver3Months = qty > 0 && sold90 === 0 && ageDays >= 90;
      const highStockSlowSales = qty >= Math.max(20, v.minStock * 3) && sold90 <= 2;
      const reason = unusedOver3Months
        ? `Không bán > 3 tháng (${ageDays} ngày)`
        : highStockSlowSales
          ? `Bán rất chậm (${sold90} sp / 90 ngày) & tồn nhiều (${qty})`
          : "";
      return { v, qty, sold90, ageDays, isSlow: unusedOver3Months || highStockSlowSales, reason };
    })
    .filter((x) => x.isSlow)
    .sort((a, b) => b.qty - a.qty || a.sold90 - b.sold90);

  return { count: slow.length, rows: slow.slice(0, take), allIds: new Set(slow.map((x) => x.v.id)) };
}

/**
 * Tự động đồng bộ thông báo LOW_STOCK & OVERSTOCK (tồn lâu > 3 tháng) vào bảng Notification (không tạo trùng)
 */
export async function syncRetailAlerts(storeId: string) {
  const [low, slow, existingUnread] = await Promise.all([
    lowStockVariants(storeId, 5),
    slowMovingVariants(storeId, 5),
    prisma.notification.findMany({
      where: { storeId, isRead: false, type: { in: [NotificationType.LOW_STOCK, NotificationType.OVERSTOCK] } },
      select: { title: true },
    }),
  ]);

  const existingTitles = new Set(existingUnread.map((n) => n.title));
  const toCreate: { storeId: string; type: NotificationType; title: string; message: string; linkUrl: string }[] = [];

  for (const { v, qty } of low.rows.slice(0, 3)) {
    const title = `Sắp hết hàng: ${v.product.name} (${v.name})`;
    if (!existingTitles.has(title)) {
      existingTitles.add(title);
      toCreate.push({
        storeId,
        type: NotificationType.LOW_STOCK,
        title,
        message: `SKU ${v.sku} chỉ còn ${qty} sản phẩm (mức tối thiểu: ${v.minStock}). Cần nhập thêm!`,
        linkUrl: "/retail/products?stock=low",
      });
    }
  }

  for (const { v, qty, reason } of slow.rows.slice(0, 2)) {
    const title = `Tồn kho lâu > 3 tháng: ${v.product.name} (${v.name})`;
    if (!existingTitles.has(title)) {
      existingTitles.add(title);
      toCreate.push({
        storeId,
        type: NotificationType.OVERSTOCK,
        title,
        message: `SKU ${v.sku} tồn ${qty} sản phẩm — ${reason}. Nên tạo khuyến mãi xả kho.`,
        linkUrl: "/retail/products?stock=slow",
      });
    }
  }

  if (toCreate.length > 0) {
    await prisma.notification.createMany({ data: toCreate });
  }
}
