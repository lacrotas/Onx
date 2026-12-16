import React from 'react';
import { hexToBadgeRgba } from '../../utils/badges';
import './ProductBadges.scss';

const ProductBadges = React.memo(({ badges = [], variant = 'card', className = '' }) => {
    if (!Array.isArray(badges) || badges.length === 0) {
        return null;
    }

    const rootClass = [
        'product-badges',
        variant === 'detail' ? 'is-detail' : 'is-card',
        className
    ].filter(Boolean).join(' ');

    return (
        <div className={rootClass}>
            {badges.map((badge) => (
                <span
                    key={badge.id}
                    className="product-badge-pill"
                    style={{ backgroundColor: hexToBadgeRgba(badge.color) }}
                    title={badge.name}
                >
                    {badge.name}
                </span>
            ))}
        </div>
    );
});

export default ProductBadges;
