# Balance of Iron

Strategická PWA simulace zbrojní manufaktury v neutrálním městě Železný Brod mezi dvěma válčícími mocnostmi.
Landscape-first pro mobil, tablet i PC, plně offline. Česky i anglicky (přepínač CZ / EN).

- Specifikace: [`SPEC.md`](SPEC.md)
- Vlastní mechaniky a balanc: [`DESIGN_NOTES.md`](DESIGN_NOTES.md)

```bash
npm install
npm run dev       # vývojový server
npm test          # Vitest: simulační jádro (102 testů)
npm run build     # typecheck + produkční build s PWA service workerem
npm run balance   # 150 simulovaných kampaní se skriptovanými boty (report do konzole)
npm run icons     # znovu vygeneruje PNG ikony PWA
```

Struktura: `src/engine/` (čisté TS, bez Reactu/DOM), `src/audio/` (procedurální Web Audio), `src/store/` (Zustand + persist),
`src/views/` (4 pracoviště), `src/components/` (shell, modály, UI prvky).

## GitHub Pages

Workflow `.github/workflows/pages.yml` při každém pushi spustí testy, sestaví hru a nasadí ji na GitHub Pages.
Jednorázově je potřeba v repozitáři zvolit **Settings → Pages → Source: GitHub Actions**.
Hra pak běží na `https://stepanvcelak11.github.io/N-co-/` včetně offline režimu a instalace na plochu.
