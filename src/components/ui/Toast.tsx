import * as React from "react";

function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}

type ToastType = "success" | "error" | "info" | "warning";

interface ToastProps {
  type: ToastType;
  title: string;
  description?: string;
  onClose: () => void;
  duration?: number;
}

const TYPE_CONFIG: Record<ToastType, { bg: string; border: string; icon: React.ReactNode }> = {
  success: {
    bg: "bg-green-50",
    border: "border-green-200",
    icon: (
      <svg className="w-5 h-5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
      </svg>
    ),
  },
  error: {
    bg: "bg-red-50",
    border: "border-red-200",
    icon: (
      <svg className="w-5 h-5 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
      </svg>
    ),
  },
  info: {
    bg: "bg-indigo-50",
    border: "border-indigo-200",
    icon: (
      <svg className="w-5 h-5 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  warning: {
    bg: "bg-amber-50",
    border: "border-amber-200",
    icon: (
      <svg className="w-5 h-5 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.213 0 4.137 1.011 5.163 2.497a10.2 10.2 0 013.432 4.339c.446 1.418.48 2.946.102 4.376a41.3 41.3 0 01-2.53 5.546c-.735 1.472-1.733 2.78-2.99 3.868a10.2 10.2 0 01-3.432 4.339c-.446 1.418-.48 2.946-.102 4.376a41.3 41.3 0 01-2.53 5.546c-.735 1.472-1.733 2.78-2.99 3.868a10.2 10.2 0 01-3.432 4.339c-.446 1.418-.48 2.946-.102 4.376a41.3 41.3 0 01-2.53 5.546c-.735 1.472-1.733 2.78-2.99 3.868" />
      </svg>
    ),
  },
};

export function Toast({ type, title, description, onClose, duration = 5000 }: ToastProps) {
  const config = TYPE_CONFIG[type];

  // Keep the latest onClose without restarting the timer on every render.
  const onCloseRef = React.useRef(onClose);
  React.useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      onCloseRef.current();
    }, duration);
    return () => clearTimeout(timer);
  }, [duration]);

  return (
    <div
      className={cn(
        "pointer-events-auto w-full max-w-md animate-in slide-in-from-right-4 duration-300",
        config.bg,
        config.border,
        "rounded-xl border p-4 shadow-lg flex items-start gap-3"
      )}
      role="alert"
      aria-live="polite"
    >
      <div className="flex-shrink-0 mt-0.5">{config.icon}</div>
      <div className="flex-1">
        <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
        {description && (
          <p className="mt-0.5 text-sm text-gray-600">{description}</p>
        )}
      </div>
      <button
        onClick={onClose}
        className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors"
        aria-label="Dismiss toast"
      >
        <span className="sr-only">Dismiss</span>
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}

export type { ToastType, ToastProps };