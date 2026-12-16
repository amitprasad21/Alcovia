'use client';

import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import { createContext, ReactNode, useCallback, useContext, useState } from 'react';

interface Toast {
  id: number;
  message: string;
  variant: 'success' | 'error';
}

interface ToastContextValue {
  showToast: (message: string, variant?: 'success' | 'error') => void;
}

const ToastContext = createContext<ToastContextValue>({ showToast: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = useCallback((message: string, variant: 'success' | 'error' = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`t-toast pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-lg border shadow-md text-xs font-medium ${
              t.variant === 'error'
                ? 'bg-red-50 border-red-200 text-[#dc2626]'
                : 'bg-white border-[#1b4332]/25 text-[#1a1f1c]'
            }`}
          >
            <div className="flex items-center gap-2">
              {t.variant === 'error' ? (
                <AlertCircle className="w-4 h-4 text-[#dc2626] shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#1b4332] shrink-0" />
              )}
              <span>{t.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              className="text-[#5c6660] hover:text-[#1a1f1c] p-0.5 rounded"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
