import { createContext, type ReactNode } from "react";
import type { ToastOptions, ToastUpdateOptions } from "./Toast";

export interface ToastContextValue {
  showToast: (title: ReactNode, options?: ToastOptions) => number;
  showUndoToast: (message: string, options: { subject?: string; onUndo: () => void | Promise<void> }) => number;
  updateToast: (id: number, title: ReactNode, options?: ToastUpdateOptions) => void;
  dismissToast: (id: number) => void;
  clearToasts: () => void;
}

// Keep the provider and mounted consumers on the same context when toast UI hot-reloads.
export const ToastContext = createContext<ToastContextValue | null>(null);
export const StackPausedContext = createContext(false);
