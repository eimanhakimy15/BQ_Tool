# BQ_Tool

Buat Bill of Quantities: taip kerja secara ringkas, pilih cadangan description, isi harga, export Excel.
Description dan Excel boleh dalam Bahasa Melayu atau English.
HTML/JavaScript sahaja. Tiada server, tiada AI. Data kekal dalam browser pengguna.

## Terbitkan di GitHub Pages
1. Buat repo dan push isi folder ini.
2. Repo > Settings > Pages > Source: "Deploy from a branch", pilih `main` dan `/ (root)`.
3. Tunggu seminit dua, buka `https://eimanhakimy15.github.io/BQ_Tool/`

Buka `index.html` terus dengan dwiklik tidak berfungsi (browser sekat modul JavaScript). Untuk cuba di PC:
dwiklik `start.bat` (perlu Node.js).

## Data
Projek, senarai item dan kamus disimpan dalam browser. Guna **Buka > Muat turun backup** selalu.

## Ubah
- Import fail Excel sedia ada: `importer.js`
- Susunan page dan To collection: `layout` dalam `calc.js`
- Teks standard korekan: `EXCAVATION` dalam `app.js`
- Ayat description: `describe.js`
- Ayat dan kamus English: `english.js`
- Kiraan: `calc.js`
- Susun atur Excel: `excel.js`
- Semak selepas ubah: `npm install` sekali, lepas tu `npm test`

## Pihak ketiga
ExcelJS (MIT) dalam `vendor/`; fon Public Sans dan Barlow Semi Condensed (OFL) dalam `fonts/`.
