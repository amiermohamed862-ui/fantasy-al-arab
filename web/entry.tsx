// Web entry point: same app, without the hosting-only router.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '../fz-g19/src/App';
import { PointsPreview } from '../fz-g19/src/pointspreview';
import '../fz-g19/src/style.css';

// ?points=1..13 opens the "نقاطي" screen variants (design preview only).
const pv = /[?&#]points=(1[0-3]|[1-9])\b/.exec(window.location.search + window.location.hash);
const variant = pv ? Number(pv[1]) : 0;

createRoot(document.getElementById('root')!).render(variant ? <PointsPreview variant={variant} /> : <App />);
