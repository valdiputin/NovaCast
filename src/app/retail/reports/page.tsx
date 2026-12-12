import { getCurrentStore } from "@/lib/auth";
import { Header } from "@/components/layout/Header";
import { PageBody } from "@/components/ui/kit";
import { AiReportClient } from "@/components/retail/AiReportClient";

export const dynamic = "force-dynamic";

export default async function RetailReportsPage() {
  const store = await getCurrentStore("RETAIL");
  const currentYear = new Date().getFullYear();

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Báo cáo AI & Xuất Excel" subtitle={store.name} variant="bell" />
      <PageBody>
        <AiReportClient defaultYear={currentYear} />
      </PageBody>
    </div>
  );
}
