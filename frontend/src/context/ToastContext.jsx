import React, { createContext, useContext, useState, useCallback, useMemo, useRef, useEffect } from 'react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toastMessage, setToastMessage] = useState(null);
  const timerRef = useRef(null);

  const showToast = useCallback((message, type = 'info') => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setToastMessage({ message, type });
    timerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  }, []);

  const toast = useMemo(() => {
    const notify = (message) => showToast(message);
    notify.success = (message) => showToast(message, 'success');
    notify.error = (message) => showToast(message, 'error');
    return notify;
  }, [showToast]);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      {toastMessage && (
        <div id="toast-root" aria-live="polite">
          <div className={`toast toast-${toastMessage.type}`} role={toastMessage.type === 'error' ? 'alert' : 'status'}>
            {toastMessage.message}
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}
