"use client";

import { createContext, useContext, useState } from "react";

export interface ShellNotification {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  linkUrl?: string | null;
  at: string;
}

export interface ShellData {
  module: "food" | "retail" | "warehouse";
  storeName: string;
  userName: string;
  roleLabel: string;
  unread: number;
  notifications: ShellNotification[];
}

export interface ShellContextValue extends ShellData {
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
}

const Ctx = createContext<ShellContextValue | null>(null);

export function ShellProvider({ value, children }: { value: ShellData; children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  return <Ctx.Provider value={{ ...value, sidebarOpen, setSidebarOpen }}>{children}</Ctx.Provider>;
}

export function useShell() {
  return useContext(Ctx);
}
