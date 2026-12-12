import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { put } from "@vercel/blob";
import { prisma } from "@/lib/prisma";
import { getCurrentStore } from "@/lib/auth";
import { sellable } from "@/lib/retailStats";

export const dynamic = "force-dynamic";

type Period = "Q1" | "Q2" | "Q3" | "Q4" | "YEAR";

function getPeriodBounds(period: Period, year: number) {
  if (period === "Q1") return { start: new Date(year, 0, 1), end: new Date(year, 3, 1), months: [1, 2, 3], label: `Quý 1/${year}` };
  if (period === "Q2") return { start: new Date(year, 3, 1), end: new Date(year, 6, 1), months: [4, 5, 6], label: `Quý 2/${year}` };
  if (period === "Q3") return { start: new Date(year, 6, 1), end: new Date(year, 9, 1), months: [7, 8, 9], label: `Quý 3/${year}` };
  if (period === "Q4") return { start: new Date(year, 9, 1), end: new Date(year + 1, 0, 1), months: [10, 11, 12], label: `Quý 4/${year}` };
  return {
    start: new Date(year, 0, 1),
    end: new Date(year + 1, 0, 1),
    months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    label: `Cả năm ${year}`,
  };
}

async function buildReportData(storeId: string, storeName: string, period: Period, year: number) {
  const bounds = getPeriodBounds(period, year);

  const [orders, receipts, variants] = await Promise.all([
    prisma.order.findMany({
      where: { storeId, status: { not: "CANCELLED" }, createdAt: { gte: bounds.start, lt: bounds.end } },
      include: { items: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.stockReceipt.findMany({
      where: { storeId, status: "APPROVED", createdAt: { gte: bounds.start, lt: bounds.end } },
      select: { createdAt: true, totalAmount: true },
    }),
    prisma.productVariant.findMany({
      where: { deletedAt: null, product: { storeId, deletedAt: null } },
      include: { product: { include: { category: { select: { name: true } } } } },
    }),
  ]);

  const variantCostMap = new Map(variants.map((v) => [v.id, Number(v.costPrice)]));

  // Thống kê theo tháng
  const monthlyMap = new Map<number, { month: number; label: string; orders: number; revenue: number; importCost: number; cogs: number; profit: number }>();
  for (const m of bounds.months) {
    monthlyMap.set(m, { month: m, label: `Tháng ${m}/${year}`, orders: 0, revenue: 0, importCost: 0, cogs: 0, profit: 0 });
  }

  // Thống kê tiêu thụ theo sản phẩm
  const productPerfMap = new Map<
    string,
    {
      code: string;
      name: string;
      category: string;
      soldQty: number;
      revenue: number;
      cogs: number;
      profit: number;
      stockQty: number;
      ageDays: number;
      velocity: string;
      action: string;
    }
  >();

  for (const v of variants) {
    const key = v.product.id;
    const ageDays = Math.floor((Date.now() - v.product.createdAt.getTime()) / 86_400_000);
    const existing = productPerfMap.get(key);
    if (existing) {
      existing.stockQty += sellable(v);
    } else {
      productPerfMap.set(key, {
        code: v.product.code ?? v.sku,
        name: v.product.name,
        category: v.product.category?.name ?? "Chưa phân loại",
        soldQty: 0,
        revenue: 0,
        cogs: 0,
        profit: 0,
        stockQty: sellable(v),
        ageDays,
        velocity: "Ổn định",
        action: "Duy trì tồn kho hiện tại",
      });
    }
  }

  const variantToProductId = new Map(variants.map((v) => [v.id, v.product.id]));

  let totalRevenue = 0;
  let totalCogs = 0;

  for (const o of orders) {
    const m = o.createdAt.getMonth() + 1;
    let orderCogs = 0;
    let orderItemsRev = 0;
    for (const it of o.items) {
      const unitCost = it.variantId ? (variantCostMap.get(it.variantId) ?? 0) : 0;
      const itemCogs = unitCost * it.quantity;
      const itemRev = Number(it.totalPrice);
      orderCogs += itemCogs;
      orderItemsRev += itemRev;

      const prodId = it.variantId ? variantToProductId.get(it.variantId) : undefined;
      if (prodId && productPerfMap.has(prodId)) {
        const p = productPerfMap.get(prodId)!;
        p.soldQty += it.quantity;
        p.revenue += itemRev;
        p.cogs += itemCogs;
        p.profit += itemRev - itemCogs;
      }
    }
    const rev = o.items.length > 0 && orderItemsRev > 0 ? orderItemsRev : Number(o.totalAmount);
    totalRevenue += rev;
    totalCogs += orderCogs;

    const bucket = monthlyMap.get(m);
    if (bucket) {
      bucket.orders += 1;
      bucket.revenue += rev;
      bucket.cogs += orderCogs;
      bucket.profit += rev - orderCogs;
    }
  }

  let totalImportCost = 0;
  for (const r of receipts) {
    const amt = Number(r.totalAmount);
    totalImportCost += amt;
    const m = r.createdAt.getMonth() + 1;
    const bucket = monthlyMap.get(m);
    if (bucket) bucket.importCost += amt;
  }

  const grossProfit = totalRevenue - totalCogs;
  const netCashflow = totalRevenue - totalImportCost;
  const grossMarginPct = totalRevenue > 0 ? Number(((grossProfit / totalRevenue) * 100).toFixed(1)) : 0;
  const totalInventoryValue = variants.reduce((s, v) => s + sellable(v) * Number(v.costPrice), 0);

  const products = [...productPerfMap.values()]
    .map((p) => {
      if (p.soldQty >= 20 || (p.soldQty > 0 && p.stockQty <= p.soldQty * 0.5)) {
        p.velocity = "Bán chạy";
        p.action = p.stockQty < 10 ? "Ưu tiên nhập thêm hàng ngay" : "Duy trì nguồn hàng ổn định";
      } else if (p.stockQty > 0 && p.soldQty === 0 && p.ageDays >= 90) {
        p.velocity = "Tồn lâu > 3 tháng";
        p.action = "Tạo voucher giảm 15-20% xả kho";
      } else if (p.stockQty >= 20 && p.soldQty <= 2) {
        p.velocity = "Bán rất chậm";
        p.action = "Chạy combo khuyến mãi / giảm nhập";
      } else if (p.soldQty === 0) {
        p.velocity = "Chưa có đơn";
        p.action = "Theo dõi thêm nhu cầu thị trường";
      } else {
        p.velocity = "Ổn định";
        p.action = "Giữ mức tồn kho tiêu chuẩn";
      }
      return p;
    })
    .sort((a, b) => b.revenue - a.revenue || b.stockQty - a.stockQty);

  const topSellers = products.filter((p) => p.soldQty > 0).slice(0, 3);
  const slowItems = products.filter((p) => p.velocity === "Tồn lâu > 3 tháng" || p.velocity === "Bán rất chậm");

  // Sinh nhận định AI dựa trên số liệu thực tế của kỳ báo cáo
  const aiInsights: string[] = [
    `Kỳ ${bounds.label} ghi nhận tổng doanh thu ${totalRevenue.toLocaleString("vi-VN")} ₫ từ ${orders.length} đơn hàng, vốn nhập hàng ${totalImportCost.toLocaleString("vi-VN")} ₫ và lợi nhuận gộp ước tính ${grossProfit.toLocaleString("vi-VN")} ₫ (biên lãi gộp ${grossMarginPct}%).`,
    grossMarginPct >= 30
      ? `Biên lợi nhuận gộp ở mức tốt (${grossMarginPct}%), cho thấy cơ cấu giá bán và giá vốn đang hiệu quả.`
      : totalRevenue > 0
        ? `Biên lợi nhuận gộp hiện ở mức ${grossMarginPct}%. Nên rà soát lại chiết khấu nhập hàng hoặc tối ưu giá bán nhóm hàng chủ lực.`
        : `Chưa phát sinh đơn hàng trong kỳ ${bounds.label}. Bạn có thể chọn kỳ khác hoặc bắt đầu ghi nhận bán hàng tại POS.`,
    topSellers.length > 0
      ? `Nhóm sản phẩm tiêu thụ mạnh nhất: ${topSellers.map((p) => `${p.name} (${p.soldQty} sp, ${p.revenue.toLocaleString("vi-VN")} ₫)`).join("; ")}.`
      : `Chưa có sản phẩm nổi bật về sản lượng bán ra trong kỳ này.`,
    slowItems.length > 0
      ? `Cảnh báo tồn đọng: Có ${slowItems.length} sản phẩm tồn kho lâu (> 3 tháng) hoặc bán rất chậm (${slowItems.slice(0, 3).map((p) => `${p.name} - tồn ${p.stockQty}`).join(", ")}). Đề xuất giảm giá 10–20% để thu hồi vốn (tổng giá trị hàng tồn hiện tại: ${totalInventoryValue.toLocaleString("vi-VN")} ₫).`
      : `Tốc độ luân chuyển hàng hóa ổn định, chưa phát hiện nhóm hàng tồn kho lâu trên 3 tháng (giá trị kho hiện tại: ${totalInventoryValue.toLocaleString("vi-VN")} ₫).`,
  ];

  // Gọi lần lượt Gemini API với x-goog-api-key
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    const prompt = `Bạn là chuyên gia phân tích tài chính bán lẻ. Dựa trên số liệu kỳ ${bounds.label} của cửa hàng "${storeName}": Doanh thu ${totalRevenue} VND, Vốn nhập ${totalImportCost} VND, Giá vốn bán ${totalCogs} VND, Lãi gộp ${grossProfit} VND (${grossMarginPct}%), Tổng đơn ${orders.length}, Top bán chạy: ${topSellers.map((p) => `${p.name} (${p.soldQty} sp)`).join(", ") || "chưa có"}, Hàng tồn chậm: ${slowItems.length} mã. Viết 2 câu khuyến nghị hành động ngắn gọn, cụ thể bằng tiếng Việt (không markdown).`;
    const endpoints: { url: string; label: string }[] = [
      {
        url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
        label: "Gemini 3.5 Flash-Lite",
      },
      {
        url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
        label: "Gemini 2.5 Flash",
      },
    ];
    if (geminiKey.startsWith("AQ.")) {
      endpoints.push({
        url: "https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent",
        label: "Vertex Gemini 2.5 Flash",
      });
    }

    let added = false;
    let lastErrorStatus = "";

    for (const { url, label } of endpoints) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": geminiKey,
          },
          body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }] }),
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (res.ok) {
          const data = await res.json();
          const text: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (text) {
            aiInsights.push(`Đề xuất AI mở rộng (${label}): ${text}`);
            added = true;
            break;
          } else {
            lastErrorStatus = `Lỗi HTTP ${res.status} - Phản hồi không có nội dung đề xuất`;
          }
        } else {
          let detail = res.statusText || "Không xác định";
          try {
            const errJson = await res.json();
            const msg = errJson?.error?.message;
            if (typeof msg === "string" && msg.trim()) {
              detail = msg.trim();
            }
          } catch {
            // ignore JSON parse error
          }
          const shortDetail = detail.length > 120 ? `${detail.slice(0, 120)}...` : detail;
          lastErrorStatus = `Lỗi HTTP ${res.status} - ${shortDetail}`;
        }
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        const shortReason = reason.length > 120 ? `${reason.slice(0, 120)}...` : reason;
        lastErrorStatus = `Lỗi kết nối - ${shortReason}`;
      }
    }

    if (!added) {
      aiInsights.push(`Trạng thái Gemini: ${lastErrorStatus || "Không thể kết nối tới Gemini API"}`);
    }
  } else {
    aiInsights.push(`Trạng thái Gemini: Không tìm thấy GEMINI_API_KEY trong biến môi trường.`);
  }

  return {
    storeName,
    period,
    year,
    periodLabel: bounds.label,
    summary: {
      totalOrders: orders.length,
      totalRevenue,
      totalImportCost,
      totalCogs,
      grossProfit,
      netCashflow,
      grossMarginPct,
      totalInventoryValue,
      slowMovingCount: slowItems.length,
    },
    monthly: [...monthlyMap.values()],
    products,
    aiInsights,
  };
}

async function generateExcelBuffer(data: Awaited<ReturnType<typeof buildReportData>>) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "NovaCast AI";
  wb.created = new Date();

  const headerFill: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1565F5" } };
  const headerFont: Partial<ExcelJS.Font> = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };

  // Sheet 1: Tổng quan & Phân tích AI
  const ws1 = wb.addWorksheet("Phân tích AI & Tổng quan");
  ws1.columns = [
    { width: 34 },
    { width: 26 },
    { width: 55 },
  ];
  ws1.addRow([`BÁO CÁO PHÂN TÍCH TÀI CHÍNH & TIÊU THỤ AI — ${data.storeName.toUpperCase()}`]).font = { bold: true, size: 14, color: { argb: "FF1E293B" } };
  ws1.addRow([`Kỳ báo cáo: ${data.periodLabel}`, `Ngày xuất: ${new Date().toLocaleString("vi-VN")}`]);
  ws1.addRow([]);

  const h1 = ws1.addRow(["Chỉ số tài chính", "Giá trị", "Ghi chú"]);
  h1.eachCell((c) => {
    c.fill = headerFill;
    c.font = headerFont;
  });

  const kpis: [string, number | string, string][] = [
    ["Tổng số đơn hàng", data.summary.totalOrders, "Đơn không bị hủy trong kỳ"],
    ["Tổng doanh thu (VND)", data.summary.totalRevenue, "Tổng giá trị bán ra"],
    ["Tổng vốn nhập hàng (VND)", data.summary.totalImportCost, "Phiếu nhập kho đã duyệt trong kỳ"],
    ["Giá vốn hàng bán - COGS (VND)", data.summary.totalCogs, "Tính theo giá vốn bình quân từng biến thể"],
    ["Lợi nhuận gộp (VND)", data.summary.grossProfit, "Doanh thu - Giá vốn hàng bán"],
    ["Biên lợi nhuận gộp (%)", `${data.summary.grossMarginPct}%`, "Lợi nhuận gộp / Doanh thu"],
    ["Dòng tiền thuần (Doanh thu - Vốn nhập)", data.summary.netCashflow, "Chênh lệch thu bán hàng và chi nhập kho"],
    ["Tổng giá trị tồn kho hiện tại (VND)", data.summary.totalInventoryValue, "Tồn khả dụng × Giá vốn"],
    ["Số mã hàng tồn lâu / bán chậm", data.summary.slowMovingCount, "> 3 tháng không bán hoặc bán rất chậm"],
  ];
  for (const row of kpis) {
    const r = ws1.addRow(row);
    if (typeof row[1] === "number" && row[0].includes("VND")) {
      r.getCell(2).numFmt = "#,##0";
    }
  }

  ws1.addRow([]);
  const aiHeader = ws1.addRow(["NHẬN ĐỊNH & ĐỀ XUẤT PHÂN TÍCH TỪ AI"]);
  aiHeader.getCell(1).font = { bold: true, size: 12, color: { argb: "FF1565F5" } };
  data.aiInsights.forEach((line, idx) => {
    const r = ws1.addRow([`${idx + 1}.`, line]);
    ws1.mergeCells(r.number, 2, r.number, 3);
    r.getCell(2).alignment = { wrapText: true };
  });

  // Sheet 2: Báo cáo Doanh thu - Lãi - Vốn theo tháng
  const ws2 = wb.addWorksheet("Doanh thu - Lãi - Vốn");
  ws2.columns = [
    { header: "Tháng", key: "label", width: 18 },
    { header: "Số đơn", key: "orders", width: 12 },
    { header: "Doanh thu (VND)", key: "revenue", width: 20 },
    { header: "Vốn nhập (VND)", key: "importCost", width: 20 },
    { header: "Giá vốn bán (VND)", key: "cogs", width: 20 },
    { header: "Lợi nhuận gộp (VND)", key: "profit", width: 22 },
  ];
  ws2.getRow(1).eachCell((c) => {
    c.fill = headerFill;
    c.font = headerFont;
  });
  for (const m of data.monthly) {
    const r = ws2.addRow(m);
    for (const col of [3, 4, 5, 6]) r.getCell(col).numFmt = "#,##0";
  }

  // Sheet 3: Phân tích mức độ tiêu thụ hàng hóa
  const ws3 = wb.addWorksheet("Tiêu thụ hàng hóa");
  ws3.columns = [
    { header: "Mã SP", key: "code", width: 16 },
    { header: "Tên sản phẩm", key: "name", width: 32 },
    { header: "Loại hàng", key: "category", width: 18 },
    { header: "SL đã bán", key: "soldQty", width: 12 },
    { header: "Doanh thu (VND)", key: "revenue", width: 18 },
    { header: "Giá vốn (VND)", key: "cogs", width: 18 },
    { header: "Lãi gộp (VND)", key: "profit", width: 18 },
    { header: "Tồn hiện tại", key: "stockQty", width: 14 },
    { header: "Mức độ tiêu thụ", key: "velocity", width: 20 },
    { header: "Đề xuất AI", key: "action", width: 34 },
  ];
  ws3.getRow(1).eachCell((c) => {
    c.fill = headerFill;
    c.font = headerFont;
  });
  for (const p of data.products) {
    const r = ws3.addRow(p);
    for (const col of [5, 6, 7]) r.getCell(col).numFmt = "#,##0";
  }

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export async function GET(req: NextRequest) {
  try {
    const store = await getCurrentStore("RETAIL");
    const { searchParams } = new URL(req.url);
    const rawPeriod = (searchParams.get("period") ?? "Q4").toUpperCase();
    const period: Period = ["Q1", "Q2", "Q3", "Q4", "YEAR"].includes(rawPeriod) ? (rawPeriod as Period) : "Q4";
    const year = Math.min(2100, Math.max(2020, Number(searchParams.get("year")) || new Date().getFullYear()));
    const mode = searchParams.get("mode") ?? "json";

    const data = await buildReportData(store.id, store.name, period, year);

    if (mode === "json") {
      return NextResponse.json(data);
    }

    const buffer = await generateExcelBuffer(data);
    const filename = `NovaCast_BaoCao_AI_${period}_${year}.xlsx`;

    if (mode === "cloud") {
      if (!process.env.BLOB_READ_WRITE_TOKEN) {
        return NextResponse.json(
          { error: "Chưa cấu hình BLOB_READ_WRITE_TOKEN (Vercel Blob Storage). Vui lòng tải file trực tiếp về máy." },
          { status: 400 }
        );
      }
      const blob = await put(`reports/${store.id}/${Date.now()}_${filename}`, buffer, {
        access: "public",
        contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      return NextResponse.json({ success: true, url: blob.url, filename });
    }

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Không thể tạo báo cáo AI" },
      { status: 500 }
    );
  }
}
