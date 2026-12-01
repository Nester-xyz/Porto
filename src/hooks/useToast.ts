import { createContext, useContext } from "react";

export type ToastTone = "error" | "success" | "info";

export type ToastOptions = {
  tone?: ToastTone;
  title: string;
  description?: string;
  /** Technical text offered behind a "Copy details" button. */
  detail?: string;
  /** Milliseconds before it hides itself; Infinity keeps it until dismissed. */
  duration?: number;
};

export type ToastContextValue = {
  toast: (options: ToastOptions) => string;
  dismiss: (id: string) => void;
};

export const ToastContext = createContext<ToastContextValue | null>(null);

export const useToast = (): ToastContextValue => {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used within a ToasterProvider");
  return context;
};
