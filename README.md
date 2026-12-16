# Home Trainer Games — Arcade 3D pour Home Trainer

Jeux d'arcade 3D WebGL (Three.js) contrôlés en temps réel par votre home trainer connecté en **Web Bluetooth FTMS** (calibré pour **Elite Direto XR-T**, compatible Wahoo, Tacx, Saris, etc.) — avec **mode démo tactile & clavier** intégré pour tester sur téléphone ou ordinateur sans vélo.

## Jeux inclus (Vague 1)

- **AeroGlide 3D** (*Flappy Bird / Pilotwings*) : canyon doré low-poly, anneaux lumineux, contrôle d'altitude par % de FTP et vent contraire via résistance FTMS.
- **WattBreaker 3D** (*Arkanoid / Shatter*) : casse-briques 3D cristallin spatial, raquette calibrée en watts, SMASH haute cadence et éclats physiques.
- **HyperTube 3D** (*Wipeout / F-Zero*) : course anti-gravité à 800 km/h dans un tube transparent au-dessus d'une métropole futuriste, boost chevrons à ≥ 90 RPM et force G via résistance FTMS.

## Lancer en local

```bash
npm install
npm run dev
```

## Connexion Bluetooth (Elite Direto XR-T)

- Ouvrir l'application sur **Google Chrome** ou **Microsoft Edge** (HTTPS sur GitHub Pages ou `localhost`).
- Déconnecter Zwift / MyWhoosh si le home trainer n'apparaît pas.
- Cliquer sur **Connecter Direto XR-T**, ajuster sa **FTP** et le lissage puissance (`0.8–1.0 s` recommandé).
