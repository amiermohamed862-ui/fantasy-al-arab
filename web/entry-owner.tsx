// نسخة المالك (v1): وحدة التحكم، ومنها بيفتح التطبيق بنفس النسخة (بمفتاحه المحلي
// والفلتر المحلي). الباندل ده لوحده هو اللي فيه كود المفتاح — مش بيدخل باندل الفانز.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '../fz-g19/src/App';
import { ControlScreen } from '../fz-g19/src/control';
import { ErrorBoundary, healStorage, installGlobalSafety } from '../fz-g19/src/safety';
import { startClipSync } from '../fz-g19/src/clipedit';
import '../fz-g19/src/style.css';

const openApp = /[?&#]app=1\b/.test(window.location.search + window.location.hash);

installGlobalSafety();
healStorage();
// تعديلات «قص ولصق» المحفوظة على الجهاز بتتطبق من أول رسمة (نسخة المالك بس).
startClipSync();

createRoot(document.getElementById('root')!).render(
    <ErrorBoundary>{openApp ? <App /> : <ControlScreen />}</ErrorBoundary>,
);
