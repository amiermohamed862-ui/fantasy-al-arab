import React from 'react';
import { createRoot } from 'react-dom/client';
import { FileRouter } from '@instinct/files';
import { App } from './App';
import { ErrorBoundary, healStorage, installGlobalSafety } from './safety';
import { PointsPreview } from './pointspreview';
import './style.css';

// ?points=1|2|3 بيفتح معاينة أشكال شاشة «نقاطي» (للاختيار بس، مش الافتراضي).
const pv = /[?&#]points=(1[0-3]|[1-9])\b/.exec(window.location.search + window.location.hash);
const variant = pv ? Number(pv[1]) : 0;

// قبل أي رندر: شبكة الأمان بتمسك أي خطأ، وبتصلّح أي بيانات محفوظة بايظة (بنعملها .bak الأول).
installGlobalSafety();
healStorage();

createRoot(document.getElementById('root')!).render(
    <ErrorBoundary>
        <FileRouter>{variant ? <PointsPreview variant={variant} /> : <App />}</FileRouter>
    </ErrorBoundary>,
);
