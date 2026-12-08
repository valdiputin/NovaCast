import { Header } from "@/components/layout/Header";
import { Card, PageBody } from "@/components/ui/kit";
import { getCurrentStore, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { roleLabel } from "@/lib/guard";
import { logoutAction } from "@/app/actions/auth";
import { ChangePasswordForm } from "./ChangePasswordForm";
import { StaffManager } from "./StaffManager";
import Link from "next/link";

export async function AccountView({ type }: { type: "FOOD" | "RETAIL" | "WAREHOUSE" }) {
  const store = await getCurrentStore(type);
  const user = await getCurrentUser();
  const members = await prisma.storeMember.findMany({ where: { storeId: store.id }, include: { user: true }, orderBy: { role: "asc" } });
  const memberList = members.map((m) => ({
    id: m.id,
    userId: m.userId,
    fullName: m.user.fullName,
    phone: m.user.phone,
    email: m.user.email,
    role: m.role,
  }));

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Tài khoản" subtitle={store.name} />
      <PageBody className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-5 space-y-0">
        <Card className="p-4 sm:p-6 space-y-5">
          <div className="flex items-center gap-3.5 sm:gap-4">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#1D4ED8] text-white text-xl sm:text-2xl font-bold flex items-center justify-center shrink-0">
              {user?.fullName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-lg sm:text-xl font-bold text-slate-800 truncate">{user?.fullName}</div>
              <div className="text-xs sm:text-sm text-slate-500 break-words">
                SĐT: {user?.phone} · Email: {user?.email ?? "–"}
              </div>
              <div className="mt-1 inline-block px-3 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs sm:text-sm font-semibold">
                {roleLabel(store.currentRole)} – {store.name}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5 sm:gap-3">
            <Link href="/stores" className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold hover:bg-slate-50">
              Đổi loại hình cửa hàng
            </Link>
            <form action={logoutAction}>
              <button className="px-4 py-2.5 rounded-xl border border-rose-200 text-rose-600 text-sm font-semibold hover:bg-rose-50">
                Đăng xuất
              </button>
            </form>
          </div>
          <StaffManager storeId={store.id} currentUserId={user?.id ?? ""} currentRole={store.currentRole} members={memberList} />
        </Card>
        <Card className="p-4 sm:p-6">
          <h3 className="font-bold text-slate-800 mb-4">Đổi mật khẩu</h3>
          <ChangePasswordForm />
        </Card>
      </PageBody>
    </div>
  );
}
