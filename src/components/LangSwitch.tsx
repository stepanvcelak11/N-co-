// CZ / EN toggle. Switching saves the choice and reloads the page, so every
// table built at start-up (catalog, map, events) comes back in the new language.
import { lang, setLang, type Lang } from '../i18n';
import { cx } from './ui';

const OPTIONS: { id: Lang; label: string; title: string }[] = [
  { id: 'cs', label: 'CZ', title: 'Čeština' },
  { id: 'en', label: 'EN', title: 'English' },
];

export function LangSwitch({ className }: { className?: string }) {
  return (
    <div className={cx('inline-flex overflow-hidden rounded-md border border-slate-edge bg-coal/80 text-[11px] font-semibold', className)} role="group" aria-label="Jazyk / Language">
      {OPTIONS.map((o) => (
        <button
          key={o.id}
          type="button"
          title={o.title}
          aria-pressed={lang === o.id}
          onClick={() => lang !== o.id && setLang(o.id)}
          className={cx('min-h-[32px] min-w-[40px] px-2', lang === o.id ? 'bg-brass text-coal' : 'text-ash hover:text-parchment')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
