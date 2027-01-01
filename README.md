# Miniregen

Eine Regenvorhersage mit nur einem Bildschirm: Ort und Wetter, die Ansage „Regen ab …“, darunter das Radar.
Ableger der Regenzeit-App, gestaltet im Neumorphismus mit eigener, „gravierter“ Karte.

- **Ort ändern:** auf den Ortsnamen tippen (Suche, eigener Standort, zuletzt gewählte Orte).
- **Karte:** ziehen, zoomen, Doppeltipp; der Knopf unten links schaltet den Umkreis weiter (Start, 100, 200, 5 km) und hält den eigenen Ort in der Mitte; der Regler zeigt eine Stunde zurück bis etwa zwei Stunden voraus. Blau in der Schiene heißt: Regen am eigenen Ort. Abspielknopf: erster Druck startet, zweiter hält an, dritter springt auf „Jetzt“.
- **Unwetterwarnung:** Knopf oben rechts, nur solange eine amtliche Warnung gilt (ab Stufe 2 von 4, Glätte ab Stufe 1); Antippen zeigt die Einzelheiten. Nur für Orte in Deutschland.
- **Regen-Alarm:** Schalter in der Ortswahl, ab Werk aus. Mitteilung 15 Minuten vor Regen ab 0,1 mm/h, auch bei geschlossener App, für den letzten GPS-Standort (ohne GPS: den gewählten Ort). Auf dem iPhone nur vom Home-Bildschirm. Läuft über den Push-Server der Regenzeit-App (`wschmitza/regen-app`, `push-worker/`); er lässt nur `wschmitza.github.io` zu.
- **Hell/Dunkel:** Schalter unter „Darstellung“ in der Ortswahl; bis zur ersten Wahl gilt die Einstellung des Systems.

## Starten

Statische Seite ohne Build-Schritt: `python3 -m http.server`, dann `http://localhost:8000`.
Bei Änderungen an der App `CACHE` in `sw.js` hochzählen.

## Dateien

| Datei | Zweck |
|---|---|
| `app.js` | Laden, Ansage, Zeitregler, Ortswahl |
| `radar.js` | Radarraster lesen, Regenbeginn/-ende bestimmen, Radarbild (aus Regenzeit, angepasst) |
| `karte.js`, `karte.json` | Karte auf Canvas und ihre Daten |
| `wetter-symbol.js` | Wettersymbole (aus Regenzeit) |
| `tools/karte/` | Skripte, mit denen `karte.json` entstanden ist (Rohdaten nicht enthalten) |
| `mockup/` | erster Entwurf |

## Datenschutz

Die Position wird auf 0,01° (etwa 1 km) gerundet, bevor sie an Bright Sky und BigDataCloud geht. Suchbegriffe gehen an Open-Meteo. Orte werden nur im Browser gespeichert. Ausnahme: Bei eingeschaltetem Regen-Alarm speichert der Push-Server (Cloudflare Worker) den gerundeten Ort mit Namen und die Push-Adresse, bis der Alarm ausgeschaltet wird.

## Quellen

- Radar, Wetter und Warnungen: [Deutscher Wetterdienst](https://www.dwd.de/) über [Bright Sky](https://brightsky.dev/), Daten bearbeitet
- Ortssuche: [Open-Meteo](https://open-meteo.com/), Ortsname zum Standort: [BigDataCloud](https://www.bigdatacloud.com/)
- `karte.json`: Flüsse teils abgeleitet aus [OpenStreetMap](https://www.openstreetmap.org/copyright) (© OpenStreetMap-Mitwirkende, ODbL 1.0, über `@geo-maps/earth-waterbodies-100m`); diese Flussdaten stehen ebenfalls unter der ODbL. Orte: [GeoNames](https://www.geonames.org/) (CC BY 4.0, über `all-the-cities`). Küsten, Grenzen, Seen und übrige Flüsse: Natural Earth (gemeinfrei)
