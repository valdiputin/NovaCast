"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, BellRing, Clock3, X } from "lucide-react";
import { useShell, type ShellNotification } from "../shell/ShellContext";
import { markNotificationReadAction } from "@/app/actions/notifications";

const DISMISSED_KEY = "novacast_dismissed_popups";

function playMessengerDing() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  } catch {
    // Bỏ qua nếu trình duyệt chặn autoplay âm thanh trước khi người dùng tương tác
  }
}

/**
 * Popup thông báo nổi kiểu Facebook / Messenger ở góc trái dưới
 * tự động hiện khi có cảnh báo sắp hết hàng (LOW_STOCK) hoặc tồn kho lâu (OVERSTOCK) chưa đọc.
 */
export function MessengerAlertPopup() {
  const shell = useShell();
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [dismissed, setDismissed] = useState<string[]>([]);
  const playedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(DISMISSED_KEY);
      if (saved) setDismissed(JSON.parse(saved));
    } catch {
      // ignore
    }
  }, []);

  const alerts: ShellNotification[] = (shell?.notifications ?? [])
    .filter((n) => !n.isRead && (n.type === "LOW_STOCK" || n.type === "OVERSTOCK") && !dismissed.includes(n.id))
    .slice(0, 2);

  useEffect(() => {
    const fresh = alerts.filter((a) => !playedIdsRef.current.has(a.id));
    if (fresh.length === 0) return;

    fresh.forEach((a) => playedIdsRef.current.add(a.id));
    playMessengerDing();

    // Nếu người dùng đã cấp quyền thông báo trình duyệt, gửi luôn thông báo hệ điều hành kiểu Messenger
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
      const top = fresh[0];
      try {
        const nativeNotif = new Notification(top.title, {
          body: top.message,
          tag: top.id,
        });
        nativeNotif.onclick = () => {
          window.focus();
          if (top.linkUrl) router.push(top.linkUrl);
        };
      } catch {
        // ignore
      }
    }
  }, [alerts, router]);

  if (alerts.length === 0) return null;

  function dismissOne(id: string) {
    const next = [...new Set([...dismissed, id])];
    setDismissed(next);
    try {
      sessionStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  function openAlert(n: ShellNotification) {
    dismissOne(n.id);
    startTransition(async () => {
      await markNotificationReadAction(n.id);
      if (n.linkUrl) router.push(n.linkUrl);
      else router.refresh();
    });
  }

  return (
    <div className="fixed bottom-4 left-4 z-50 flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-[360px] pointer-events-none">
      {alerts.map((n) => {
        const isLow = n.type === "LOW_STOCK";
        return (
          <div
            key={n.id}
            className="pointer-events-auto bg-white rounded-2xl shadow-2xl border border-slate-200/80 p-3.5 flex items-start gap-3 animate-in fade-in slide-in-from-bottom-4 duration-300"
          >
            <div className="relative shrink-0 mt-0.5">
              <div
                className={`w-11 h-11 rounded-full flex items-center justify-center text-white shadow-sm ${
                  isLow ? "bg-gradient-to-br from-rose-500 to-red-600" : "bg-gradient-to-br from-amber-500 to-purple-600"
                }`}
              >
                {isLow ? <AlertTriangle className="w-5 h-5" /> : <Clock3 className="w-5 h-5" />}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#0084FF] border-2 border-white flex items-center justify-center">
                <BellRing className="w-2.5 h-2.5 text-white" />
              </span>
            </div>

            <button type="button" onClick={() => openAlert(n)} className="flex-1 min-w-0 text-left group">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wide text-[#0084FF]">
                  {isLow ? "Cảnh báo sắp hết" : "Cảnh báo tồn kho lâu"}
                </span>
                <span className="w-2 h-2 rounded-full bg-[#0084FF] animate-pulse" />
              </div>
              <div className="text-sm font-bold text-slate-900 leading-snug group-hover:text-blue-700 truncate mt-0.5">
                {n.title}
              </div>
              <div className="text-xs text-slate-600 line-clamp-2 mt-0.5">{n.message}</div>
              <div className="text-[11px] font-medium text-blue-600 mt-1">Vừa xong · Nhấn để xem ngay</div>
            </button>

            <button
              type="button"
              onClick={() => dismissOne(n.id)}
              className="p-1 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition shrink-0"
              aria-label="Đóng thông báo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
