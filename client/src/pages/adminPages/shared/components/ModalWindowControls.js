import React from 'react';
import { FiMinus, FiX } from 'react-icons/fi';
import './ModalWindowControls.scss';

/**
 * Единая группа кнопок управления окном в шапке модалки: «Свернуть» и «Закрыть».
 */
export function ModalWindowControls({
    onMinimize,
    onClose,
    minimizeTitle = 'Свернуть окно',
    closeTitle = 'Закрыть',
    disabled = false
}) {
    if (!onMinimize && !onClose) return null;

    return (
        <div className="modal-window-controls">
            {onMinimize && (
                <button
                    type="button"
                    className="modal-window-btn modal-window-btn--minimize"
                    onClick={onMinimize}
                    disabled={disabled}
                    title={minimizeTitle}
                    aria-label={minimizeTitle}
                >
                    <FiMinus />
                </button>
            )}
            {onClose && (
                <button
                    type="button"
                    className="modal-window-btn modal-window-btn--close"
                    onClick={onClose}
                    disabled={disabled}
                    title={closeTitle}
                    aria-label={closeTitle}
                >
                    <FiX />
                </button>
            )}
        </div>
    );
}

export default ModalWindowControls;
