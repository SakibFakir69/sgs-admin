"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";

type ToastTone = "success" | "error" | "info";

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  toast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  const toast = useCallback((message: string, tone: ToastTone = "success") => {
    counter.current += 1;
    const id = counter.current;
    setItems((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-6 right-6 z-[80] flex flex-col gap-sm pointer-events-none" aria-live="polite" role="status">
        {items.map((item) => (
          <div
            key={item.id}
            className={`pointer-events-auto animate-slide-in-right rounded-md shadow-xl border px-md py-sm flex items-center gap-sm max-w-[384px] text-body-sm font-body text-primary-text bg-elevated-surface ${
              item.tone === "error" ? "border-danger" : item.tone === "info" ? "border-info" : "border-acid-lime"
            }`}
          >
            <Icon
              name={item.tone === "error" ? "error" : item.tone === "info" ? "info" : "check_circle"}
              className={`text-title-lg shrink-0 ${
                item.tone === "error" ? "text-danger" : item.tone === "info" ? "text-info" : "text-acid-lime"
              }`}
            />
            <span className="leading-snug">{item.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return { toast: (message) => console.log("[toast]", message) };
  }
  return ctx;
}
