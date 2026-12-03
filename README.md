# 📳 ShakeTone

Mobilná webová aplikácia (PWA) pripravená pre **GitHub Pages** — klikni na vybraný ringtone, **zatras mobilom** a aplikácia ho hneď prehrá!

## Funkcie

- **10 zabudovaných ringtonov** syntetizovaných priamo v prehliadači cez Web Audio API (fungujú okamžite a aj offline):
  - Klasický telefón, Marimba Vibe, Retro 8-bit, DJ Airhorn, Radar Alarm, Siréna, Ranná harfa, Arcade Level Up, Vesmírny laser, Zvonček Ding-Dong.
- **Celý klavír — všetkých 88 tónov (A0 až C8)** s realistickým zvukom klavíra, posuvnou klaviatúrou a rýchlym skokom na ľubovoľnú oktávu (0–8). Ťukni na ľubovoľný kláves a zatrasením mobilu zahrá presne ten tón!
- **Vlastný zvuk (`+ Vlastný zvuk`)** — môžeš nahrať ľubovoľný `.mp3` alebo `.wav` z mobilu a spúšťať ho zatrasením.
- **Detekcia trasenia mobilu** (`DeviceMotionEvent`) pre **iPhone (iOS Safari)** aj **Android (Chrome)**.
- **Indikátor sily trasenia v reálnom čase**, nastaviteľná **citlivosť trasenia** a **hlasitosť**.
- **Test trasenia** — tlačidlo (alebo kláves `S` na počítači) na odskúšanie aj bez senzora.
- **PWA podpora** — na mobile si ju môžeš pridať priamo na plochu (*Pridať na plochu*).

## Ako nahrať na GitHub a spustiť na mobile (GitHub Pages)

1. Na [GitHub.com](https://github.com/new) vytvor nový **Public** repozitár (napr. `shaketone`).
2. V termináli v tomto priečinku spusti:
   ```bash
   git remote add origin https://github.com/<TVOJE_MENO>/shaketone.git
   git push -u origin main
   ```
3. Na GitHube otvor svoj repozitár → **Settings** → **Pages**.
4. V sekcii **Build and deployment** nastav:
   - **Source:** `Deploy from a branch`
   - **Branch:** `main` a priečinok `/ (root)` → klikni **Save**.
5. O ~1 minútu bude appka dostupná na HTTPS adrese:
   `https://<TVOJE_MENO>.github.io/shaketone/`
6. Otvor link v mobile (Safari na iPhone / Chrome na Androide), klikni na ringtone, povoľ prístup k senzoru pohybu a **zatras mobilom**!

> **Poznámka pre iPhone:** Safari vyžaduje HTTPS (GitHub Pages ho má automaticky) a jedno ťuknutie na povolenie senzora pohybu. Uisti sa, že nemáš na boku iPhonu zapnutý tichý režim.
