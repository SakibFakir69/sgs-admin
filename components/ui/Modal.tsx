"use client";

import { useEffect, type ReactNode } from "react";
import { Icon } from "./Icon";

const sizeClasses: Record<string, string> = {
  sm: "max-w-[448px]",
  md: "max-w-[512px]",
  lg: "max-w-[672px]",
  xl: "max-w-4xl",
  "2xl": "max-w-6xl",
};

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: keyof typeof sizeClasses;
}

export function Modal({ open, onClose, title, description, children, footer, size = "md" }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start sm:items-center justify-center bg-midnight-ink/80 backdrop-blur-[2px] p-md overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${sizeClasses[size]} bg-elevated-surface border border-border rounded-md shadow-2xl flex flex-col my-6 sm:my-0 animate-slide-up max-h-[calc(100vh-48px)]`}
      >
        <header className="flex items-start justify-between gap-md p-lg pb-md shrink-0">
          <div>
            <h2 id="modal-title" className="font-headline text-headline-sm text-primary-text">
              {title}
            </h2>
            {description ? <p className="font-body text-body-sm text-secondary-text mt-xs">{description}</p> : null}
          </div>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            className="p-xs rounded text-secondary-text hover:text-primary-text hover:bg-surface transition-colors shrink-0 cursor-pointer"
          >
            <Icon name="close" className="text-title-lg" />
          </button>
        </header>
        <div className="px-lg pb-lg overflow-y-auto flex-1">{children}</div>
        {footer ? <footer className="px-lg py-md border-t border-border flex flex-wrap items-center justify-end gap-sm shrink-0">{footer}</footer> : null}
      </div>
    </div>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "primary";
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "danger",
  loading = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={loading ? () => undefined : onClose}
      title={title}
      size="sm"
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={tone === "danger" ? "btn-danger-solid" : "btn-primary"}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? "Working…" : confirmLabel}
          </button>
        </>
      }
    >
      <p className="font-body text-body-sm text-secondary-text leading-relaxed">{message}</p>
    </Modal>
  );
}
