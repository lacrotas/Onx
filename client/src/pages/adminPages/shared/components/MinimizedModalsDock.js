import React from 'react';
import { FiAlertCircle, FiMaximize2, FiX } from 'react-icons/fi';
import { useAdminMinimizedModalsContext } from '../context/AdminMinimizedModalsContext';
import './MinimizedModalsDock.scss';

export function MinimizedModalsDock() {
    const context = useAdminMinimizedModalsContext();
    if (!context) return null;

    const { windows, highlightedId, warning, dismissWarning } = context;
    const minimizedWindows = Object.values(windows).filter((w) => w?.isOpen && w?.isMinimized);

    if (minimizedWindows.length === 0 && !warning) {
        return null;
    }

    return (
        <>
            {warning && (
                <div className="minimized-modals-warning" role="alert">
                    <FiAlertCircle className="warning-icon" />
                    <span className="warning-text">{warning.text}</span>
                    {warning.onRestore && (
                        <button
                            type="button"
                            className="warning-restore-btn"
                            onClick={warning.onRestore}
                        >
                            Развернуть
                        </button>
                    )}
                    <button
                        type="button"
                        className="warning-dismiss-btn"
                        onClick={dismissWarning}
                        title="Скрыть уведомление"
                        aria-label="Скрыть уведомление"
                    >
                        <FiX />
                    </button>
                </div>
            )}

            {minimizedWindows.length > 0 && (
                <aside className="minimized-modals-dock" aria-label="Свёрнутые окна">
                    {minimizedWindows.map((win) => {
                        const isHighlighted = highlightedId === win.id;
                        return (
                            <div
                                key={win.id}
                                className={`minimized-modal-chip ${isHighlighted ? 'is-highlighted' : ''}`}
                                onClick={() => win.onRestore?.()}
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        win.onRestore?.();
                                    }
                                }}
                                title={`Развернуть: ${win.title}`}
                            >
                                <span className="chip-status-dot" aria-hidden="true" />
                                <div className="chip-info">
                                    <span className="chip-section">{win.sectionLabel}</span>
                                    <span className="chip-title">{win.title}</span>
                                </div>
                                <div className="chip-actions">
                                    <button
                                        type="button"
                                        className="chip-btn chip-btn--restore"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            win.onRestore?.();
                                        }}
                                        title="Развернуть"
                                        aria-label={`Развернуть ${win.title}`}
                                    >
                                        <FiMaximize2 />
                                    </button>
                                    <button
                                        type="button"
                                        className="chip-btn chip-btn--close"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            win.onClose?.();
                                        }}
                                        title="Закрыть"
                                        aria-label={`Закрыть ${win.title}`}
                                    >
                                        <FiX />
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </aside>
            )}
        </>
    );
}

export default MinimizedModalsDock;
