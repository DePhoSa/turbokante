# Turbokante

## Spielen
Link öffnen, Fahrername wählen, Strecke wählen, Start. Am besten in Chrome oder Edge mit Tastatur.

| Taste | Wirkung |
|---|---|
| ↑ / W | Gas |
| ↓ / S / Leertaste | Bremse, rückwärts |
| ← → / A D | Lenken |
| Enter / R | Sofort neu starten |
| Rücktaste / Q | Zum letzten Checkpoint |
| C | Kamera |
| Esc | Pause |
| M | Ton aus/an |

## Grafik
Unter „Einstellungen“ steht die Grafik auf „auto“: Das Spiel erkennt die Grafikkarte, misst beim Fahren die Bildrate und regelt Auflösung und Stufe selbst (niedrig, mittel, hoch, ultra). Man kann eine Stufe auch fest wählen.

## Wo liegen die Zeiten?
- Auf der Claude-Seite: in der Datenbank der Seite. Jeder, der die Seite mit Schreibrecht öffnen darf, teilt Bestenliste, Ghosts und sieht Mitfahrer live.
- Auf einem eigenen Webserver: mit einer kostenlosen Firebase-Datenbank (Adresse in `js/net/config.js`).
- Sonst nur im Browser des jeweiligen Rechners.

## Firebase einrichten (nur für den eigenen Webserver)
1. console.firebase.google.com öffnen, mit Google-Konto anmelden, "Projekt erstellen" (Analytics aus).
2. Links "Realtime Database" → "Datenbank erstellen" → Standort Europa → "gesperrter Modus".
3. Reiter "Regeln", einfügen und veröffentlichen:
   { "rules": { "turbokante": { ".read": true, ".write": true } } }
4. Die Adresse oben (https://....firebasedatabase.app) in `js/net/config.js` eintragen.

Achtung: Mit diesen Regeln kann jeder, der die Adresse kennt, Zeiten eintragen oder löschen. Für eine Kollegenrunde in Ordnung, für die Öffentlichkeit nicht.

## Weiterentwickeln
- Neue Strecke: Datei in `js/tracks/` anlegen, in `js/tracks/index.js` eintragen, `node tools/testfahrer.mjs --save`.
- Fahrgefühl: alle Werte in `js/physics/tuning.js`.
- `npm test` lässt den Testfahrer jede Strecke und Abkürzung abfahren.
- `tools/fahrgefuehl.mjs` misst Beschleunigung, Drift und Eis; `tools/zweifahrer.mjs` prüft zwei Fahrer gleichzeitig (vorher `npm start`).
