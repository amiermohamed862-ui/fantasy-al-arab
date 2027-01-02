// Web entry point: same app, without the hosting-only router.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '../fz-g19/src/App';
import { PointsPreview } from '../fz-g19/src/pointspreview';
import { AuthPreview } from '../fz-g19/src/authpreview';
import { ErrorBoundary, healStorage, installGlobalSafety } from '../fz-g19/src/safety';
import '../fz-g19/src/style.css';

// ?points=1..13 opens the "نقاطي" screen variants (design preview only).
const pv = /[?&#]points=(1[0-3]|[1-9])\b/.exec(window.location.search + window.location.hash);
const variant = pv ? Number(pv[1]) : 0;

// ?preview=auth|setpass|gate|gate2 opens the sign-in preview screens (design preview only).
const ap = /[?&#]preview=([a-z0-9]+)/.exec(window.location.search + window.location.hash);

// قبل أي رندر: شبكة الأمان بتمسك أي خطأ (بشريط عربي بدل شاشة بيضا)، وبتصلّح أي
// بيانات محفوظة بايظة بعد ما تعملها نسخة .bak — من غير ما تلمس تشكيلته ولا ترشيحاته.
installGlobalSafety();
healStorage();

createRoot(document.getElementById('root')!).render(
    <ErrorBoundary>
        {variant ? <PointsPreview variant={variant} />
            : ap ? <AuthPreview step={ap[1]} />
                : <App />}
    </ErrorBoundary>,
);
