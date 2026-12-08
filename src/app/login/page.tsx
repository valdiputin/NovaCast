"use client";

import { useState } from "react";
import { ArrowRight, Lock } from "lucide-react";
import { toast } from "sonner";
import { loginAction } from "@/app/actions/auth";
import { BlueBackdrop } from "@/components/shell/BlueBackdrop";

const input =
  "w-full min-w-0 h-12 sm:h-14 px-4 sm:px-5 rounded-2xl border border-slate-200 bg-white text-base sm:text-[17px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#1565F5] focus:ring-4 focus:ring-blue-100 transition";

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [identifier, setIdentifier] = useState("");

  return (
    <BlueBackdrop>
      <form
        action={async (fd) => {
          setLoading(true);
          const res = await loginAction(fd);
          if (res?.error) {
            toast.error(res.error);
            setLoading(false);
          }
        }}
        className="w-full max-w-[520px] bg-white rounded-3xl sm:rounded-[28px] shadow-2xl shadow-blue-950/30 px-6 py-7 sm:px-10 sm:py-10"
      >
        <h1 className="flex items-center gap-3 sm:gap-4 text-2xl sm:text-[30px] font-bold text-[#1E293B]">
          <Lock className="w-8 h-8 sm:w-9 sm:h-9 text-[#1565F5] shrink-0" fill="currentColor" stroke="white" />
          Đăng nhập
        </h1>
        <p className="text-slate-500 text-sm sm:text-lg mt-2 sm:mt-3 mb-5 sm:mb-6">
          Vui lòng đăng nhập để truy cập bảng điều khiển
        </p>

        <label className="block font-bold text-[#1E293B] text-sm sm:text-base mb-2">SĐT/Email</label>
        <input
          name="identifier"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          className={input}
          placeholder="Nhập số điện thoại hoặc email"
          autoComplete="username"
          required
        />

        <label className="block font-bold text-[#1E293B] text-sm sm:text-base mt-4 sm:mt-5 mb-2">Mật khẩu</label>
        <input
          name="password"
          type="password"
          className={input}
          placeholder="Nhập mật khẩu"
          autoComplete="current-password"
          required
        />

        <button
          type="submit"
          disabled={loading}
          className="w-full h-13 sm:h-15 py-3.5 sm:py-4 mt-6 sm:mt-7 rounded-full bg-[#0B5CEB] hover:bg-[#0A52D4] text-white text-lg sm:text-xl font-bold flex items-center justify-center gap-2.5 sm:gap-3 shadow-lg shadow-blue-600/30 disabled:opacity-70 transition"
        >
          {loading ? "Đang xử lý..." : "Đăng Nhập"}
          <ArrowRight className="w-5 h-5 sm:w-6 sm:h-6" />
        </button>
        {process.env.NODE_ENV === "development" && (
          <p className="text-center text-xs text-slate-400 mt-4">Tài khoản demo: 0900000000 / admin123</p>
        )}
      </form>
    </BlueBackdrop>
  );
}
