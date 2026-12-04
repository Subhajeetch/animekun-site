import { useEffect, useState } from "react";
import { AlertCircle, X } from "lucide-react";

export interface ToastItem {
  id: string;
  message: string;
  variant: "error" | "info";
}

type ToastListener = (toasts: ToastItem[]) => void;

const TOAST_DURATION_MS = 5000;
const DEDUPE_WINDOW_MS = 3000;
const MAX_TOASTS = 3;

let currentToasts: ToastItem[] = [];
const listeners = new Set<ToastListener>();
const recentMessages = new Map<string, number>();
const dismissTimers = new Map<string, ReturnType<typeof setTimeout>>();

function emitChange(): void {
  const snapshot = [...currentToasts];
  for (const listener of listeners) {
    listener(snapshot);
  }
}

export function dismissToast(id: string): void {
  const timer = dismissTimers.get(id);
  if (timer) {
    clearTimeout(timer);
    dismissTimers.delete(id);
  }
  const next = currentToasts.filter((item) => item.id !== id);
  if (next.length !== currentToasts.length) {
    currentToasts = next;
    emitChange();
  }
}

export function clearToasts(): void {
  for (const timer of dismissTimers.values()) {
    clearTimeout(timer);
  }
  dismissTimers.clear();
  recentMessages.clear();
  currentToasts = [];
  emitChange();
}

function pushToast(message: string, variant: ToastItem["variant"]): void {
  const normalized = message.trim();
  if (!normalized) return;

  const now = Date.now();
  const dedupeKey = `${variant}:${normalized}`;
  const lastShown = recentMessages.get(dedupeKey);
  if (lastShown && now - lastShown < DEDUPE_WINDOW_MS) {
    return;
  }
  recentMessages.set(dedupeKey, now);

  const id = `${now}-${Math.random().toString(36).slice(2, 8)}`;
  const nextItem: ToastItem = { id, message: normalized, variant };

  const overflow = currentToasts.length + 1 - MAX_TOASTS;
  if (overflow > 0) {
    const removed = currentToasts.slice(0, overflow);
    for (const old of removed) {
      const timer = dismissTimers.get(old.id);
      if (timer) {
        clearTimeout(timer);
        dismissTimers.delete(old.id);
      }
    }
    currentToasts = [...currentToasts.slice(overflow), nextItem];
  } else {
    currentToasts = [...currentToasts, nextItem];
  }

  emitChange();

  const timer = setTimeout(() => {
    dismissToast(id);
  }, TOAST_DURATION_MS);
  dismissTimers.set(id, timer);
}

export const toast = {
  error(message: string): void {
    pushToast(message, "error");
  },
  info(message: string): void {
    pushToast(message, "info");
  },
};

export function Toaster() {
  const [toasts, setToasts] = useState<ToastItem[]>(currentToasts);

  useEffect(() => {
    listeners.add(setToasts);
    return () => {
      listeners.delete(setToasts);
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed bottom-4 right-4 z-[100] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2 pointer-events-none"
    >
      {toasts.map((item) => (
        <div
          key={item.id}
          role="alert"
          className={`pointer-events-auto flex items-start gap-3 border bg-background/95 px-4 py-3 text-sm text-foreground shadow-2xl backdrop-blur ${
            item.variant === "error"
              ? "border-destructive/60"
              : "border-primary/50"
          }`}
        >
          <AlertCircle
            className={`mt-0.5 h-4 w-4 shrink-0 ${
              item.variant === "error" ? "text-destructive" : "text-primary"
            }`}
            aria-hidden="true"
          />
          <p className="flex-1 text-xs leading-relaxed text-foreground/90">
            {item.message}
          </p>
          <button
            type="button"
            onClick={() => dismissToast(item.id)}
            aria-label="Dismiss notification"
            className="shrink-0 text-foreground/50 transition-colors hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
