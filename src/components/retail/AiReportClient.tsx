"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Sparkles, FileSpreadsheet, CloudUpload, Mail, ExternalLink, RefreshCw, TrendingUp, DollarSign, Package } from "lucide-react";
import { Card, CardTitle, TH, TD, Pill } from "@/components/ui/kit";

interface ReportPayload {
  storeName: string;
  period: "Q1" | "Q2" | "Q3" | "Q4" | "YEAR";
  year: number;
  periodLabel: string;
  summary: {
    totalOrders: number;
    totalRevenue: number;
    totalImportCost: number;
    totalCogs: number;
    grossProfit: number;
    netCashflow: number;
    grossMarginPct: number;
    totalInventoryValue: number;
    slowMovingCount: number;
  };
  monthly: {
    month: number;
    label: string;
    orders: number;
    revenue: number;
    importCost: number;
    cogs: number;
    profit: number;
  }[];
  products: {
    code: string;
    name: string;
    category: string;
    soldQty: number;
    revenue: number;
    cogs: number;
    profit: number;
    stockQty: number;
    velocity: string;
    action: string;
  }[];
  aiInsights: string[];
}

const money = (n: number) => `${Math.round(n).toLocaleString("vi-VN")} ₫`;

export function AiReportClient({ defaultYear }: { defaultYear: number }) {
  const [period, setPeriod] = useState<"Q1" | "Q2" | "Q3" | "Q4" | "YEAR">("Q4");
  const [year, setYear] = useState<number>(defaultYear);
  const [data, setData] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudUrl, setCloudUrl] = useState<string | null>(null);
  const [emailTo, setEmailTo] = useState("");

  async function fetchReport(p = period, y = year) {
    setLoading(true);
    setCloudUrl(null);
    try {
      const res = await fetch(`/api/reports/ai-excel?period=${p}&year=${y}&mode=json`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Không tải được báo cáo");
      setData(json);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Lỗi tải báo cáo AI");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchReport(period, year);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, year]);

  function handleDownloadExcel() {
    window.location.href = `/api/reports/ai-excel?period=${period}&year=${year}&mode=download`;
    toast.success(`Đang tải file Excel báo cáo ${data?.periodLabel ?? ""}`);
  }

  async function handleSaveCloud() {
    setCloudLoading(true);
    try {
      const res = await fetch(`/api/reports/ai-excel?period=${period}&year=${year}&mode=cloud`);
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "Chưa cấu hình lưu trữ đám mây");
        return;
      }
      setCloudUrl(json.url);
      toast.success("Đã lưu file Excel lên đám mây thành công!");
    } catch {
      toast.error("Lỗi khi lưu lên đám mây");
    } finally {
      setCloudLoading(false);
    }
  }

  function handleSendEmail() {
    if (!data) return;
    const recipient = emailTo.trim();
    const subject = encodeURIComponent(`[NovaCast AI] Báo cáo Doanh thu - Lãi - Vốn (${data.periodLabel})`);
    const bodyLines = [
      `BÁO CÁO PHÂN TÍCH AI — ${data.storeName} (${data.periodLabel})`,
      ``,
      `- Tổng đơn hàng: ${data.summary.totalOrders}`,
      `- Doanh thu: ${money(data.summary.totalRevenue)}`,
      `- Vốn nhập hàng: ${money(data.summary.totalImportCost)}`,
      `- Lợi nhuận gộp: ${money(data.summary.grossProfit)} (${data.summary.grossMarginPct}%)`,
      `- Giá trị tồn kho hiện tại: ${money(data.summary.totalInventoryValue)}`,
      ``,
      `NHẬN ĐỊNH TỪ AI:`,
      ...data.aiInsights.map((line, i) => `${i + 1}. ${line}`),
      ``,
      cloudUrl
        ? `Link tải file Excel trên đám mây: ${cloudUrl}`
        : `(Vui lòng đính kèm file NovaCast_BaoCao_AI_${period}_${year}.xlsx vừa tải về máy)`,
    ];
    window.location.href = `mailto:${encodeURIComponent(recipient)}?subject=${subject}&body=${encodeURIComponent(bodyLines.join("\n"))}`;
  }

  const years = [defaultYear - 2, defaultYear - 1, defaultYear, defaultYear + 1];

  return (
    <div className="space-y-5">
      {/* Thanh điều khiển kỳ báo cáo + Xuất Excel / Cloud / Email */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as ReportPayload["period"])}
              className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-800 focus:outline-none focus:border-blue-500"
            >
              <option value="Q1">Báo cáo Quý 1 (T1–T3)</option>
              <option value="Q2">Báo cáo Quý 2 (T4–T6)</option>
              <option value="Q3">Báo cáo Quý 3 (T7–T9)</option>
              <option value="Q4">Báo cáo Quý 4 (T10–T12)</option>
              <option value="YEAR">Báo cáo Cả Năm</option>
            </select>

            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-800 focus:outline-none focus:border-blue-500"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  Năm {y}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => fetchReport(period, year)}
              disabled={loading}
              className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Phân tích lại
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={loading || !data}
              className="h-10 px-4 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-2"
            >
              <FileSpreadsheet className="w-4 h-4" /> Tải file Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={handleSaveCloud}
              disabled={cloudLoading || loading || !data}
              className="h-10 px-4 rounded-xl bg-[#1565F5] text-white text-xs sm:text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 inline-flex items-center gap-2"
            >
              <CloudUpload className="w-4 h-4" /> {cloudLoading ? "Đang lưu..." : "Lưu lên Đám mây"}
            </button>
          </div>
        </div>

        {/* Gửi Email + kết quả link Cloud */}
        <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
            <input
              type="email"
              value={emailTo}
              onChange={(e) => setEmailTo(e.target.value)}
              placeholder="Nhập email người nhận báo cáo (tùy chọn)..."
              className="h-9 px-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs sm:text-sm flex-1 min-w-[220px] max-w-md focus:outline-none focus:border-blue-500"
            />
            <button
              type="button"
              onClick={handleSendEmail}
              disabled={loading || !data}
              className="h-9 px-3.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100 inline-flex items-center gap-1.5"
            >
              <Mail className="w-3.5 h-3.5" /> Gửi báo cáo qua Mail
            </button>
          </div>

          {cloudUrl && (
            <a
              href={cloudUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold hover:bg-emerald-100"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Mở link file Excel trên Đám mây
            </a>
          )}
        </div>
      </Card>

      {loading || !data ? (
        <Card className="p-10 text-center text-sm text-slate-400">Đang tổng hợp số liệu và chạy phân tích AI...</Card>
      ) : (
        <>
          {/* 4 Thẻ KPI Tài chính */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <Card className="p-4">
              <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                <DollarSign className="w-4 h-4 text-blue-600" /> Doanh thu ({data.periodLabel})
              </div>
              <div className="text-xl font-bold text-[#1E293B] mt-1 tabular-nums">{money(data.summary.totalRevenue)}</div>
              <div className="text-xs text-slate-400 mt-0.5">{data.summary.totalOrders} đơn hàng</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                <Package className="w-4 h-4 text-amber-600" /> Vốn nhập hàng
              </div>
              <div className="text-xl font-bold text-[#1E293B] mt-1 tabular-nums">{money(data.summary.totalImportCost)}</div>
              <div className="text-xs text-slate-400 mt-0.5">Giá vốn bán: {money(data.summary.totalCogs)}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-emerald-600" /> Lợi nhuận gộp
              </div>
              <div className={`text-xl font-bold mt-1 tabular-nums ${data.summary.grossProfit >= 0 ? "text-emerald-600" : "text-rose-600"}`}>{money(data.summary.grossProfit)}</div>
              <div className="text-xs text-emerald-700 font-semibold mt-0.5">Biên lãi: {data.summary.grossMarginPct}%</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-purple-600" /> Giá trị tồn kho hiện tại
              </div>
              <div className="text-xl font-bold text-[#1E293B] mt-1 tabular-nums">{money(data.summary.totalInventoryValue)}</div>
              <div className="text-xs text-purple-600 font-semibold mt-0.5">
                {data.summary.slowMovingCount} SP tồn lâu / bán chậm
              </div>
            </Card>
          </div>

          {/* Khối Nhận định & Đề xuất của AI */}
          <Card className="p-5 border-indigo-100 bg-gradient-to-br from-indigo-50/40 to-white">
            <CardTitle icon={<Sparkles className="w-6 h-6 text-indigo-600" />}>
              Nhận định &amp; Đề xuất từ AI ({data.periodLabel})
            </CardTitle>
            <ul className="space-y-2.5 text-sm text-slate-700">
              {data.aiInsights.map((line, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <span className="leading-relaxed">{line}</span>
                </li>
              ))}
            </ul>
          </Card>

          {/* Bảng Doanh thu - Vốn - Lãi theo tháng */}
          <Card className="p-5">
            <CardTitle icon={<TrendingUp className="w-6 h-6 text-[#1565F5]" />}>
              Chi tiết Doanh thu — Vốn nhập — Lợi nhuận theo tháng
            </CardTitle>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px]">
                <thead className="bg-[#F1F5FD]">
                  <tr>
                    <th className={TH + " text-xs rounded-l-xl"}>Tháng</th>
                    <th className={TH + " text-xs text-center"}>Số đơn</th>
                    <th className={TH + " text-xs text-right"}>Doanh thu</th>
                    <th className={TH + " text-xs text-right"}>Vốn nhập</th>
                    <th className={TH + " text-xs text-right"}>Giá vốn bán</th>
                    <th className={TH + " text-xs text-right rounded-r-xl"}>Lợi nhuận gộp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {data.monthly.map((m) => (
                    <tr key={m.month}>
                      <td className={TD + " font-semibold text-[#1E293B]"}>{m.label}</td>
                      <td className={TD + " text-center"}>{m.orders}</td>
                      <td className={TD + " text-right font-semibold text-[#1565F5] whitespace-nowrap tabular-nums"}>{money(m.revenue)}</td>
                      <td className={TD + " text-right text-slate-600 whitespace-nowrap tabular-nums"}>{money(m.importCost)}</td>
                      <td className={TD + " text-right text-slate-600 whitespace-nowrap tabular-nums"}>{money(m.cogs)}</td>
                      <td className={`${TD} text-right font-bold whitespace-nowrap tabular-nums ${m.profit >= 0 ? "text-emerald-600" : "text-rose-600"}`}>{money(m.profit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Bảng phân tích mức độ tiêu thụ hàng hóa */}
          <Card className="p-5">
            <CardTitle icon={<Package className="w-6 h-6 text-[#1565F5]" />}>
              Phân tích mức độ tiêu thụ hàng hóa ({data.products.length} sản phẩm)
            </CardTitle>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px]">
                <thead className="bg-[#F1F5FD]">
                  <tr>
                    <th className={TH + " text-xs rounded-l-xl"}>Sản phẩm</th>
                    <th className={TH + " text-xs text-center"}>Đã bán</th>
                    <th className={TH + " text-xs text-right"}>Doanh thu</th>
                    <th className={TH + " text-xs text-right"}>Lãi gộp</th>
                    <th className={TH + " text-xs text-center"}>Tồn kho</th>
                    <th className={TH + " text-xs text-center"}>Mức độ tiêu thụ</th>
                    <th className={TH + " text-xs rounded-r-xl"}>Đề xuất AI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {data.products.map((p) => {
                    const tone =
                      p.velocity === "Bán chạy"
                        ? "green"
                        : p.velocity === "Tồn lâu > 3 tháng"
                          ? "purple"
                          : p.velocity === "Bán rất chậm"
                            ? "amber"
                            : "gray";
                    return (
                      <tr key={p.code + p.name}>
                        <td className={TD}>
                          <div className="font-semibold text-[#1E293B]">{p.name}</div>
                          <div className="text-xs text-slate-400">
                            {p.code} · {p.category}
                          </div>
                        </td>
                        <td className={TD + " text-center font-semibold"}>{p.soldQty}</td>
                        <td className={TD + " text-right text-[#1565F5] font-medium whitespace-nowrap tabular-nums"}>{money(p.revenue)}</td>
                        <td className={`${TD} text-right font-medium whitespace-nowrap tabular-nums ${p.profit >= 0 ? "text-emerald-600" : "text-rose-600"}`}>{money(p.profit)}</td>
                        <td className={TD + " text-center font-semibold"}>{p.stockQty}</td>
                        <td className={TD + " text-center"}>
                          <Pill label={p.velocity} tone={tone} className="text-xs" />
                        </td>
                        <td className={TD + " text-xs text-slate-600"}>{p.action}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
