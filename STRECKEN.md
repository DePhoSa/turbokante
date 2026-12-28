# Wie eine gute Strecke sein soll

Ziel: flüssig fahren. Gebremst wird selten und nur dort, wo es Spaß macht.

1. Höchstens 3 Bremspunkte je Runde, höchstens 8 % der Zeit auf der Bremse.
2. Jede Bremsung hat einen sichtbaren Grund (z. B. die eine Haarnadel).
3. Nach einer Landung mindestens 1 Sekunde Zeit, bevor gebremst werden muss.
4. Bewegliche Teile versperren nie die Fahrbahnmitte. Wer sauber fährt, wird nicht bestraft.
5. Jede Strecke hat eine eigene Idee (Sprung, Eis, Abkürzung, Hindernisse), damit sie sich nicht gleichen.

Prüfen: `node tools/pruefer.mjs [strecke]`, danach `node tools/testfahrer.mjs --save`.
Wird eine Strecke in ihrer Form geändert, bekommt ihre `id` eine neue Nummer (`-2`, `-3`),
damit alte Bestzeiten und Ghosts nicht mit neuen vermischt werden.

Kurzes Antippen mit weniger als 20 km/h Verlust zählt nicht als Bremspunkt.
Abkürzungen dürfen Bremsen und Können verlangen.

Wandberührungen des Testfahrers meldet der Prüfer nur als Hinweis: sie stammen auch aus
seiner Lenkung. Stand: alle 5 Strecken sind überarbeitet.
