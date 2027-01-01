// اسم النادي تحت اللاعب في الملاعب: سطر واحد كامل من غير «…» ومن غير ما يركب على الاسم.
// لو النص أطول من الخانة، بنصغّر الخط لحد ما يدخل (بحد أدنى مقروء)، وبعدها بنقص بدل «…».
const MIN_CLUB = 5.8;
const MIN_NAME = 7;
const STEP = 0.3;

function fit(el: HTMLElement, min: number) {
    el.style.fontSize = '';
    el.style.textOverflow = 'clip';
    el.style.whiteSpace = 'nowrap';
    let size = parseFloat(getComputedStyle(el).fontSize) || 9.5;
    let guard = 0;
    while (el.scrollWidth > el.clientWidth + 1 && size > min && guard < 24) {
        size -= STEP;
        el.style.fontSize = `${Math.round(size * 10) / 10}px`;
        guard += 1;
    }
}

export function fitSlotLabels(root: ParentNode = document) {
    try {
        root.querySelectorAll<HTMLElement>('.fz-slot .fz-club, .fz-bench-slot .fz-club').forEach((el) => fit(el, MIN_CLUB));
        root.querySelectorAll<HTMLElement>('.fz-slot .fz-name, .fz-bench-slot .fz-name').forEach((el) => fit(el, MIN_NAME));
        root.querySelectorAll<HTMLElement>('.fz-bench-club').forEach((el) => fit(el, MIN_CLUB));
    } catch (e) { /* مفيش حاجة نقيسها */ }
}

// مراقب خفيف: أي رسم جديد (شاشة، شيت، تبديل تاب) بيتقاس بعد ما يستقر، بحد أقصى كل ١٥٠ مللي.
export function startLabelFitter(): () => void {
    if (typeof window === 'undefined') return () => undefined;
    let timer = 0;
    const run = () => { timer = 0; fitSlotLabels(); };
    const schedule = () => { if (!timer) timer = window.setTimeout(run, 150); };
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('orientationchange', schedule);
    schedule();
    return () => {
        mo.disconnect();
        window.removeEventListener('resize', schedule);
        window.removeEventListener('orientationchange', schedule);
        if (timer) window.clearTimeout(timer);
    };
}
