# Ангиллын машины зураг (админ вэб)

`economy.png`, `ev.png`, `comfort.png`, `suv.png`, `van.png`, `luxury.png` — зорчигчийн аппын
`apps/passenger/assets/vehicles/`-тай ИЖИЛ файлууд (зургаан ангилал бүгд, 2026-12-03-аас).
`components/ClassCar.tsx` энэ хавтсыг бүхэлд нь уншдаг: `<ангиллын код жижгээр>.png` файл нэмэгдмэгц
код засахгүйгээр зураг гарна; файлгүй ангилал ерөнхий машины дүрсээр орлогдоно.

Гараар бүү засаарай — `python3 docs/tools/prepare-class-icons.py …` гурван газарт (зорчигч, жолооч, админ) зэрэг бичнэ.
Эх сурвалж, лиценз: `apps/passenger/assets/vehicles/README.md`.
