import type { Language, ModuleRoute, NumeralSystem } from '../types/domain';

const EASTERN_ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toNumeralString(value: string | number, system: NumeralSystem): string {
  const str = String(value);
  if (system === 'western') return str;
  return str.replace(/\d/g, (d) => EASTERN_ARABIC_DIGITS[Number(d)] ?? d);
}

export function formatNumber(
  value: number,
  decimals = 2,
  system: NumeralSystem = 'western'
): string {
  if (!Number.isFinite(value)) return '—';
  const formatted = value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return toNumeralString(formatted, system);
}

export function formatInt(value: number, system: NumeralSystem = 'western'): string {
  if (!Number.isFinite(value)) return '—';
  const formatted = Math.round(value).toLocaleString('en-US');
  return toNumeralString(formatted, system);
}

export const MODULE_LABELS: Record<ModuleRoute, { en: string; ar: string }> = {
  dashboard: { en: 'Operations Overview', ar: 'نظرة عامة على العمليات' },
  'timber-db': { en: 'Timber Species', ar: 'قاعدة الأخشاب' },
  'timber-calc': { en: 'Timber & Log Calculator', ar: 'حاسبة الأخشاب والجذوع' },
  'plywood-db': { en: 'Plywood Standards', ar: 'معايير البلايوود' },
  'panels-db': { en: 'Industrial Panels', ar: 'الألواح الصناعية' },
  'layered-materials': { en: 'Layered Composites', ar: 'المواد متعددة الطبقات' },
  'sheet-stock': { en: 'Sheet Inventory', ar: 'مخزون الألواح' },
  projects: { en: 'Projects & Versions', ar: 'المشاريع والإصدارات' },
  'cut-list': { en: 'Cut List Manager', ar: 'قوائم التقطيع' },
  optimization: { en: '2D Cutting Optimizer', ar: 'محسّن القص ثنائي الأبعاد' },
  identification: { en: 'Part ID & QR / Barcode', ar: 'ترميز القطع وQR' },
  'edge-banding': { en: 'Edge-Banding Engine', ar: 'حاسبة شريط الحافة' },
  offcuts: { en: 'Offcuts & Remnants', ar: 'إدارة الفضلات والبواقي' },
  costing: { en: 'Material Costing', ar: 'حساب التكاليف' },
  reports: { en: 'Engineering Reports', ar: 'التقارير والتصدير' },
  clients: { en: 'Clients & Integrated APIs', ar: 'العملاء والواجهات البرمجية' },
  deployment: { en: 'Action Deployment & Node.js', ar: 'النشر الآلي وخادم Node.js' },
  settings: { en: 'Settings & GitHub Sync', ar: 'الإعدادات والمزامنة' },
};

export const UI_TEXT = {
  en: {
    appName: 'TIMIS Industrial',
    appSubtitle: 'Timber & Material Intelligence',
    activeProject: 'Active Project',
    searchPlaceholder: 'Search materials, codes, parts...',
    offlineBanner: 'Offline Mode — Running on local IndexedDB storage',
    installApp: 'Install App',
    save: 'Save',
    cancel: 'Cancel',
    add: 'Add',
    edit: 'Edit',
    delete: 'Delete',
    exportJson: 'Export JSON',
    exportCsv: 'Export CSV',
    exportXlsx: 'Export Excel',
    exportPdf: 'Export PDF',
    importData: 'Import',
    reset: 'Reset',
    warningMissingPrice: 'Missing Material Price Warning',
    referenceBadge: 'Reference Data',
    certifiedBadge: 'Certified Spec',
    noData: 'No records match your current filters.',
    loading: 'Loading workspace data...',
    language: 'Language',
    numerals: 'Numerals',
    theme: 'Appearance',
    light: 'Light',
    dark: 'Dark',
    western: 'Western (0–9)',
    arabicNumerals: 'Arabic (٠–٩)',
  },
  ar: {
    appName: 'تيميس الصناعي',
    appSubtitle: 'ذكاء الأخشاب والمواد الصناعية',
    activeProject: 'المشروع النشط',
    searchPlaceholder: 'ابحث في المواد والأكواد والقطع...',
    offlineBanner: 'وضع عدم الاتصال — يعمل على قاعدة البيانات المحلية IndexedDB',
    installApp: 'تثبيت التطبيق',
    save: 'حفظ',
    cancel: 'إلغاء',
    add: 'إضافة',
    edit: 'تعديل',
    delete: 'حذف',
    exportJson: 'تصدير JSON',
    exportCsv: 'تصدير CSV',
    exportXlsx: 'تصدير Excel',
    exportPdf: 'تصدير PDF',
    importData: 'استيراد',
    reset: 'إعادة ضبط',
    warningMissingPrice: 'تنبيه نقص تسعير المواد',
    referenceBadge: 'بيانات مرجعية',
    certifiedBadge: 'مواصفة معتمدة',
    noData: 'لا توجد سجلات مطابقة لمعايير البحث الحالية.',
    loading: 'جاري تحميل بيانات مساحة العمل...',
    language: 'اللغة',
    numerals: 'الأرقام',
    theme: 'المظهر',
    light: 'فاتح',
    dark: 'داكن',
    western: 'أرقام غربية (0–9)',
    arabicNumerals: 'أرقام عربية (٠–٩)',
  },
} as const;

export function t(lang: Language, key: keyof typeof UI_TEXT.en): string {
  return UI_TEXT[lang][key];
}
