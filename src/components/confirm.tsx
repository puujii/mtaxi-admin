import { useEffect, useRef, useState } from 'react';

/**
 * Баталгаажуулах цонх (modal) — `window.confirm`-ийн оронд.
 *
 * `await confirmDialog({...})` → `true` (үндсэн товч) | `false` (Болих, Esc, гадна талд дарах).
 * Цонхыг `ConfirmHost` зурна — `App`-д НЭГ удаа тавигдсан; хуудас, хажуугийн цонхны аль алинаас дуудаж болно.
 * Батлах, татгалзах, устгах зэрэг буцаахад төвөгтэй үйлдэл бүрийн өмнө асуу (2026-12-22, захиалагч: «шууд батлаад байна»).
 */
export interface ConfirmOptions {
  title: string;
  /** Тайлбар — мөр шилжүүлэлт (`\n`) хэвээр харагдана */
  body?: string;
  /** Юуг баталж буйг тодоор (жолоочийн нэр, баримтын төрөл …) */
  subject?: string;
  confirmLabel?: string;
  /** `null` бол ганц товчтой мэдэгдэл */
  cancelLabel?: string | null;
  /** `danger` — улаан товч (татгалзах, устгах, түдгэлзүүлэх) */
  tone?: 'primary' | 'danger';
}

type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };

let present: ((p: Pending) => void) | null = null;

export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    // Host тавигдаагүй (нэвтрээгүй дэлгэц г.м.) бол хөтчийн цонхоор — асуулгагүй хэзээ ч үргэлжлүүлэхгүй
    if (!present) { resolve(window.confirm([options.title, options.subject, options.body].filter(Boolean).join('\n\n'))); return; }
    present({ ...options, resolve });
  });
}

/** Ганц товчтой мэдэгдэл (`alert`-ийн оронд) */
export const noticeDialog = (title: string, body?: string): Promise<boolean> =>
  confirmDialog({ title, body, confirmLabel: 'Ойлголоо', cancelLabel: null });

export function ConfirmHost() {
  const [queue, setQueue] = useState<Pending[]>([]);
  const current = queue[0];
  const confirmRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    present = (p) => setQueue((q) => [...q, p]);
    return () => { present = null; };
  }, []);

  const close = (ok: boolean) => {
    if (!current) return;
    current.resolve(ok);
    setQueue((q) => q.slice(1));
  };

  useEffect(() => {
    if (!current) return;
    const before = document.activeElement as HTMLElement | null;
    // Аюултай үйлдэлд фокус «Болих» дээр — Enter санамсаргүй дарахад устгаж/татгалзахгүй
    (current.tone === 'danger' && current.cancelLabel !== null ? cancelRef : confirmRef).current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Доорх хажуугийн цонх (drawer) Esc-ээр хаагдахгүй — зөвхөн энэ цонх
        e.stopPropagation();
        e.preventDefault();
        close(false);
      } else if (e.key === 'Tab') {
        // Фокус цонхон дотроо эргэлдэнэ
        const items = [cancelRef.current, confirmRef.current].filter((x): x is HTMLButtonElement => !!x);
        if (items.length === 0) return;
        e.preventDefault();
        const i = items.indexOf(document.activeElement as HTMLButtonElement);
        items[(i + (e.shiftKey ? items.length - 1 : 1)) % items.length].focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      before?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  if (!current) return null;
  const danger = current.tone === 'danger';
  return (
    <div className="confirm-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) close(false); }}>
      <div className="confirm" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
        <div className={`confirm-icon ${danger ? 'danger' : ''}`} aria-hidden="true">
          {danger ? (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 8v5" /><path d="M12 16.5v.5" /><path d="M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" /></svg>
          ) : (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
          )}
        </div>
        <div className="confirm-title" id="confirm-title">{current.title}</div>
        {current.subject && <div className="confirm-subject">{current.subject}</div>}
        {current.body && <div className="confirm-body">{current.body}</div>}
        <div className="confirm-actions">
          {current.cancelLabel !== null && (
            <button ref={cancelRef} type="button" onClick={() => close(false)}>{current.cancelLabel ?? 'Болих'}</button>
          )}
          <button ref={confirmRef} type="button" className={danger ? 'danger-solid' : 'primary'} onClick={() => close(true)}>
            {current.confirmLabel ?? 'Тийм'}
          </button>
        </div>
      </div>
    </div>
  );
}
