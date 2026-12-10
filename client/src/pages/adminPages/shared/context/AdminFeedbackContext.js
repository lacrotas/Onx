import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import { FiCheckCircle, FiAlertCircle, FiInfo, FiX, FiAlertTriangle } from 'react-icons/fi';
import '../components/AdminToastViewport.scss';
import '../components/AdminConfirmDialog.scss';

const AdminFeedbackContext = createContext(null);

let toastIdCounter = 0;

export function AdminFeedbackProvider({ children }) {
    const [toasts, setToasts] = useState([]);
    const [confirmState, setConfirmState] = useState(null);
    const timersRef = useRef(new Map());
    const confirmResolverRef = useRef(null);

    const dismissToast = useCallback((id) => {
        const timer = timersRef.current.get(id);
        if (timer) {
            clearTimeout(timer);
            timersRef.current.delete(id);
        }
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    const showToast = useCallback(({
        message,
        type = 'success',
        duration = 3200,
        actionLabel,
        onAction
    }) => {
        if (!message) return null;
        const id = ++toastIdCounter;
        setToasts((prev) => [...prev.slice(-2), { id, message, type, actionLabel, onAction }]);

        if (duration > 0) {
            const timer = setTimeout(() => {
                dismissToast(id);
            }, duration);
            timersRef.current.set(id, timer);
        }
        return id;
    }, [dismissToast]);

    const resolveConfirm = useCallback((result) => {
        if (confirmResolverRef.current) {
            confirmResolverRef.current(result);
            confirmResolverRef.current = null;
        }
        setConfirmState(null);
    }, []);

    const confirm = useCallback(({
        title = 'Подтвердите действие',
        message,
        confirmText = 'Подтвердить',
        cancelText = 'Отмена',
        variant = 'danger'
    }) => {
        if (confirmResolverRef.current) {
            confirmResolverRef.current(false);
            confirmResolverRef.current = null;
        }
        return new Promise((resolve) => {
            confirmResolverRef.current = resolve;
            setConfirmState({ title, message, confirmText, cancelText, variant });
        });
    }, []);

    useEffect(() => {
        const timers = timersRef.current;
        return () => {
            timers.forEach((timer) => clearTimeout(timer));
            timers.clear();
            if (confirmResolverRef.current) {
                confirmResolverRef.current(false);
                confirmResolverRef.current = null;
            }
        };
    }, []);

    useEffect(() => {
        if (!confirmState) return;
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                resolveConfirm(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [confirmState, resolveConfirm]);

    const value = useMemo(() => ({
        showToast,
        dismissToast,
        confirm
    }), [showToast, dismissToast, confirm]);

    return (
        <AdminFeedbackContext.Provider value={value}>
            {children}

            {toasts.length > 0 && ReactDOM.createPortal(
                <div className="admin-toast-viewport" role="status" aria-live="polite">
                    {toasts.map((toast) => {
                        const Icon = toast.type === 'error'
                            ? FiAlertCircle
                            : (toast.type === 'info' ? FiInfo : FiCheckCircle);
                        return (
                            <div key={toast.id} className={`admin-toast toast-${toast.type}`}>
                                <Icon className="toast-icon" aria-hidden="true" />
                                <span className="toast-message">{toast.message}</span>
                                {toast.actionLabel && toast.onAction && (
                                    <button
                                        type="button"
                                        className="toast-action-btn"
                                        onClick={() => {
                                            toast.onAction();
                                            dismissToast(toast.id);
                                        }}
                                    >
                                        {toast.actionLabel}
                                    </button>
                                )}
                                <button
                                    type="button"
                                    className="toast-close-btn"
                                    onClick={() => dismissToast(toast.id)}
                                    aria-label="Скрыть уведомление"
                                >
                                    <FiX />
                                </button>
                            </div>
                        );
                    })}
                </div>,
                document.body
            )}

            {confirmState && ReactDOM.createPortal(
                <div
                    className="admin-confirm-overlay"
                    onClick={() => resolveConfirm(false)}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="admin-confirm-title"
                >
                    <div className="admin-confirm-dialog" onClick={(e) => e.stopPropagation()}>
                        <div className="confirm-header">
                            {confirmState.variant === 'danger' && (
                                <span className="confirm-icon-wrap is-danger" aria-hidden="true">
                                    <FiAlertTriangle />
                                </span>
                            )}
                            <div className="confirm-text">
                                <h3 id="admin-confirm-title" className="confirm-title">
                                    {confirmState.title}
                                </h3>
                                {confirmState.message && (
                                    <p className="confirm-message">{confirmState.message}</p>
                                )}
                            </div>
                        </div>
                        <div className="confirm-actions">
                            <button
                                type="button"
                                className="confirm-btn-cancel"
                                onClick={() => resolveConfirm(false)}
                                autoFocus
                            >
                                {confirmState.cancelText}
                            </button>
                            <button
                                type="button"
                                className={`confirm-btn-ok is-${confirmState.variant}`}
                                onClick={() => resolveConfirm(true)}
                            >
                                {confirmState.confirmText}
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </AdminFeedbackContext.Provider>
    );
}

export function useAdminFeedback() {
    const context = useContext(AdminFeedbackContext);
    if (context) return context;
    return {
        showToast: () => null,
        dismissToast: () => {},
        confirm: async ({ message, title }) => window.confirm(message || title || 'Подтвердить действие?')
    };
}
