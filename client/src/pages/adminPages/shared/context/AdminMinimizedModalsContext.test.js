import React, { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import {
    AdminMinimizedModalsProvider,
    useAdminMinimizedModalsContext,
    useMinimizableModal
} from './AdminMinimizedModalsContext';
import { MinimizedModalsDock } from '../components/MinimizedModalsDock';

function TestModalSection({
    id,
    sectionId,
    sectionLabel,
    title,
    onRestoreSpy
}) {
    const [isOpen, setIsOpen] = useState(false);

    const modalControl = useMinimizableModal({
        id,
        sectionId,
        sectionLabel,
        title,
        isOpen,
        onClose: () => setIsOpen(false),
        onRestore: onRestoreSpy
    });

    const handleOpen = () => {
        if (!modalControl.guardOpen()) return;
        setIsOpen(true);
    };

    return (
        <div>
            <button type="button" onClick={handleOpen}>
                Открыть {id}
            </button>
            {isOpen && !modalControl.isMinimized && (
                <div data-testid={`modal-${id}`}>
                    <span>{title}</span>
                    <button type="button" onClick={modalControl.minimize}>
                        Свернуть {id}
                    </button>
                    <button type="button" onClick={() => setIsOpen(false)}>
                        Закрыть {id}
                    </button>
                </div>
            )}
        </div>
    );
}

function ActiveSectionsObserver() {
    const ctx = useAdminMinimizedModalsContext();
    return (
        <div data-testid="active-sections">
            {Array.from(ctx.activeSectionsWithModals).sort().join(',')}
        </div>
    );
}

describe('AdminMinimizedModalsContext & MinimizedModalsDock', () => {
    test('minimizes and restores a modal, keeps activeSectionsWithModals updated, and invokes onRestore', () => {
        const onRestoreSpy = jest.fn();

        render(
            <AdminMinimizedModalsProvider>
                <TestModalSection
                    id="products-item"
                    sectionId="products"
                    sectionLabel="Товары"
                    title="Новый товар"
                    onRestoreSpy={onRestoreSpy}
                />
                <ActiveSectionsObserver />
                <MinimizedModalsDock />
            </AdminMinimizedModalsProvider>
        );

        expect(screen.getByTestId('active-sections').textContent).toBe('');

        fireEvent.click(screen.getByText('Открыть products-item'));
        expect(screen.getByTestId('modal-products-item')).toBeInTheDocument();
        expect(screen.getByTestId('active-sections').textContent).toBe('products');

        fireEvent.click(screen.getByText('Свернуть products-item'));
        expect(screen.queryByTestId('modal-products-item')).not.toBeInTheDocument();
        expect(screen.getByTestId('active-sections').textContent).toBe('products');
        expect(screen.getByText('Товары')).toBeInTheDocument();
        expect(screen.getByText('Новый товар')).toBeInTheDocument();

        fireEvent.click(screen.getByLabelText('Развернуть Новый товар'));
        expect(onRestoreSpy).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId('modal-products-item')).toBeInTheDocument();
        expect(screen.queryByLabelText('Свёрнутые окна')).not.toBeInTheDocument();
    });

    test('supports multiple minimized sections simultaneously and guards against opening duplicate in same slot', () => {
        render(
            <AdminMinimizedModalsProvider>
                <TestModalSection
                    id="products-item"
                    sectionId="products"
                    sectionLabel="Товары"
                    title="Гантель"
                />
                <TestModalSection
                    id="categories"
                    sectionId="categories"
                    sectionLabel="Категории"
                    title="Силовые"
                />
                <ActiveSectionsObserver />
                <MinimizedModalsDock />
            </AdminMinimizedModalsProvider>
        );

        fireEvent.click(screen.getByText('Открыть products-item'));
        fireEvent.click(screen.getByText('Свернуть products-item'));

        fireEvent.click(screen.getByText('Открыть categories'));
        fireEvent.click(screen.getByText('Свернуть categories'));

        expect(screen.getByTestId('active-sections').textContent).toBe('categories,products');
        expect(screen.getByText('Гантель')).toBeInTheDocument();
        expect(screen.getByText('Силовые')).toBeInTheDocument();

        // Trying to open products-item again while minimized should trigger warning and NOT open modal
        fireEvent.click(screen.getByText('Открыть products-item'));
        expect(screen.queryByTestId('modal-products-item')).not.toBeInTheDocument();
        expect(screen.getByRole('alert')).toHaveTextContent('Окно раздела «Товары» уже свёрнуто');

        // Clicking close on the minimized chip closes it and updates activeSectionsWithModals
        fireEvent.click(screen.getByLabelText('Закрыть Гантель'));
        expect(screen.queryByText('Гантель')).not.toBeInTheDocument();
        expect(screen.getByTestId('active-sections').textContent).toBe('categories');
    });
});
