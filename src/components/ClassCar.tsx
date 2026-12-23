import { vehicleClassLabel } from './format';

/**
 * Ангиллын машины зураг — апп-уудтай ижил PNG (`assets/vehicles/<код жижгээр>.png`, 480×266).
 * Хавтсыг бүхэлд нь уншдаг тул шинэ ангиллын файл нэмэгдэхэд код засахгүй; файлгүй ангилал
 * (загвар нь ирээгүй) ерөнхий машины дүрсээр орлогдоно.
 */
const art = import.meta.glob<string>('../assets/vehicles/*.png', { eager: true, query: '?url', import: 'default' });

export const classCarUrl = (code: string): string | undefined => art[`../assets/vehicles/${code.toLowerCase()}.png`];

/** Зургийн хүрээний харьцаа — `docs/tools/prepare-class-icons.py`-ийн гаралт */
const RATIO = 266 / 480;

/** Машины зураг. Нэр нь хажууд нь бичигддэг тул чимэглэл гэж үзнэ (alt хоосон). */
export function ClassCar({ code, width = 56, className = '' }: { code: string; width?: number; className?: string }) {
  const height = Math.round(width * RATIO);
  const src = classCarUrl(code);
  if (!src) {
    return (
      <span className={`class-car none ${className}`} style={{ width, height }} aria-hidden="true">
        <svg viewBox="0 0 48 26" width={Math.round(width * 0.62)} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 18v-3.5c0-1 .6-1.9 1.6-2.2L12 10l4.2-5c.6-.7 1.4-1 2.3-1h9.8c1 0 2 .5 2.5 1.3L34 10l8 1.8c1.2.3 2 1.3 2 2.5V18h-3.5M14.5 18h19M4 18h3.5" />
          <circle cx="11" cy="18.5" r="3.5" /><circle cx="37" cy="18.5" r="3.5" />
          <path d="M14 10h19" />
        </svg>
      </span>
    );
  }
  return <img className={`class-car ${className}`} src={src} width={width} height={height} alt="" loading="lazy" decoding="async" />;
}

/** Жижиг зураг + ангиллын нэр — хүснэгт, жагсаалтын мөрөнд */
export function ClassName({ code, strong = false }: { code: string; strong?: boolean }) {
  const label = vehicleClassLabel[code] ?? code;
  return (
    <span className="class-name">
      <ClassCar code={code} width={38} />
      {strong ? <strong>{label}</strong> : <span>{label}</span>}
    </span>
  );
}
