// بعض الاستضافات (زي معاينة الملف داخل sandbox) بتمنع localStorage خالص،
// وuseLocalState كان بيقع ساكت: الدوس على اللاعب مابيضيفش حاجة.
// هنا بنتأكد إن localStorage متاح، ولو مش متاح بنحط ذاكرة للجلسة بنفس الواجهة.
(function installSafeStorage() {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem('__faa_probe', '1');
        window.localStorage.removeItem('__faa_probe');
        return; // متاح: مفيش حاجة نعملها
    } catch (e) { /* ممنوع — بنكمل */ }
    const mem: Record<string, string> = Object.create(null);
    const api = {
        getItem: (k: string) => (Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null),
        setItem: (k: string, v: string) => { mem[k] = String(v); },
        removeItem: (k: string) => { delete mem[k]; },
        clear: () => { Object.keys(mem).forEach((k) => { delete mem[k]; }); },
        key: (i: number) => Object.keys(mem)[i] || null,
        get length() { return Object.keys(mem).length; },
    };
    try {
        Object.defineProperty(window, 'localStorage', { configurable: true, get: () => api });
    } catch (e) { /* لو حتى ده ممنوع، التطبيق بيكمل بستيت في الذاكرة */ }
})();
