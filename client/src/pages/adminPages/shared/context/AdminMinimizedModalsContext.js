import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

const AdminMinimizedModalsContext = createContext(null);

export function AdminMinimizedModalsProvider({ children }) {
    const [portalTarget, setPortalTarget] = useState(null);
    const [windows, setWindows] = useState({});
    const [highlightedId, setHighlightedId] = useState(null);
    const [warning, setWarning] = useState(null);

    const highlightTimerRef = useRef(null);
    const warningTimerRef = useRef(null);

    useEffect(() => {
        return () => {
            if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
            if (warningTimerRef.current) clearTimeout(warningTimerRef.current);
        };
    }, []);

    const registerOrUpdateWindow = useCallback((entry) => {
        if (!entry || !entry.id) return;
        setWindows((prev) => {
            const existing = prev[entry.id];
            if (
                existing &&
                existing.sectionId === entry.sectionId &&
                existing.sectionLabel === entry.sectionLabel &&
                existing.title === entry.title &&
                existing.isOpen === entry.isOpen &&
                existing.isMinimized === entry.isMinimized &&
                existing.onRestore === entry.onRestore &&
                existing.onClose === entry.onClose
            ) {
                return prev;
            }
            return {
                ...prev,
                [entry.id]: entry
            };
        });
    }, []);

    const unregisterWindow = useCallback((id) => {
        if (!id) return;
        setWindows((prev) => {
            if (!prev[id]) return prev;
            const next = { ...prev };
            delete next[id];
            return next;
        });
    }, []);

    const dismissWarning = useCallback(() => {
        if (warningTimerRef.current) {
            clearTimeout(warningTimerRef.current);
            warningTimerRef.current = null;
        }
        setWarning(null);
    }, []);

    const warnAlreadyMinimized = useCallback((id, customText) => {
        if (highlightTimerRef.current) {
            clearTimeout(highlightTimerRef.current);
        }
        if (warningTimerRef.current) {
            clearTimeout(warningTimerRef.current);
        }

        setHighlightedId(id);
        highlightTimerRef.current = setTimeout(() => {
            setHighlightedId(null);
            highlightTimerRef.current = null;
        }, 2500);

        setWindows((prev) => {
            const target = prev[id];
            const sectionLabel = target?.sectionLabel ? `«${target.sectionLabel}»` : 'этого раздела';
            const text = customText || `Окно раздела ${sectionLabel} уже свёрнуто. Сохраните или закройте его перед открытием нового.`;
            setWarning({
                id,
                text,
                onRestore: () => {
                    target?.onRestore?.();
                    setWarning(null);
                }
            });
            return prev;
        });

        warningTimerRef.current = setTimeout(() => {
            setWarning(null);
            warningTimerRef.current = null;
        }, 4500);
    }, []);

    const activeSectionsWithModals = useMemo(() => {
        const active = new Set();
        Object.values(windows).forEach((win) => {
            if (win?.isOpen && win?.sectionId) {
                active.add(win.sectionId);
            }
        });
        return active;
    }, [windows]);

    const value = useMemo(() => ({
        portalTarget,
        setPortalTarget,
        windows,
        activeSectionsWithModals,
        highlightedId,
        warning,
        registerOrUpdateWindow,
        unregisterWindow,
        warnAlreadyMinimized,
        dismissWarning
    }), [
        portalTarget,
        windows,
        activeSectionsWithModals,
        highlightedId,
        warning,
        registerOrUpdateWindow,
        unregisterWindow,
        warnAlreadyMinimized,
        dismissWarning
    ]);

    return (
        <AdminMinimizedModalsContext.Provider value={value}>
            {children}
        </AdminMinimizedModalsContext.Provider>
    );
}

export function useAdminMinimizedModalsContext() {
    return useContext(AdminMinimizedModalsContext);
}

/**
 * Хук управления сворачиванием отдельного модального окна.
 * Безопасно работает и вне провайдера (в изолированных тестах).
 */
export function useMinimizableModal({
    id,
    sectionId,
    sectionLabel,
    title,
    isOpen,
    onClose,
    onRestore
}) {
    const context = useAdminMinimizedModalsContext();
    const [isMinimized, setIsMinimized] = useState(false);

    const onCloseRef = useRef(onClose);
    const onRestoreRef = useRef(onRestore);
    onCloseRef.current = onClose;
    onRestoreRef.current = onRestore;

    useEffect(() => {
        if (!isOpen) {
            setIsMinimized(false);
        }
    }, [isOpen]);

    const minimize = useCallback(() => {
        if (isOpen) {
            setIsMinimized(true);
        }
    }, [isOpen]);

    const restore = useCallback(() => {
        setIsMinimized(false);
        onRestoreRef.current?.();
    }, []);

    const handleCloseFromDock = useCallback(() => {
        onCloseRef.current?.();
    }, []);

    const registerOrUpdateWindow = context?.registerOrUpdateWindow;
    const unregisterWindow = context?.unregisterWindow;
    const warnAlreadyMinimized = context?.warnAlreadyMinimized;

    useEffect(() => {
        if (!registerOrUpdateWindow || !id) return;
        registerOrUpdateWindow({
            id,
            sectionId,
            sectionLabel,
            title,
            isOpen: Boolean(isOpen),
            isMinimized: Boolean(isOpen && isMinimized),
            onRestore: restore,
            onClose: handleCloseFromDock
        });
    }, [registerOrUpdateWindow, id, sectionId, sectionLabel, title, isOpen, isMinimized, restore, handleCloseFromDock]);

    useEffect(() => {
        return () => {
            unregisterWindow?.(id);
        };
    }, [unregisterWindow, id]);

    const guardOpen = useCallback((customText) => {
        if (isOpen) {
            warnAlreadyMinimized?.(id, customText);
            return false;
        }
        return true;
    }, [isOpen, warnAlreadyMinimized, id]);

    return {
        isMinimized: Boolean(isOpen && isMinimized),
        minimize,
        restore,
        guardOpen,
        portalTarget: context?.portalTarget || null
    };
}
