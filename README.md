# Spielewelt mit PHP-Highscores

## Deployment durch Kopieren

Voraussetzung: PHP ab Version 8.1 (64 Bit) und ein Webserver mit PHP-Unterstützung.
Keine Datenbank, kein Composer, keine zusätzlichen Pakete und kein Build notwendig.

1. Den gesamten Projektordner einschließlich `data/.htaccess` auf den PHP-Webspace kopieren. Das Projekt funktioniert auch in einem Unterverzeichnis wie `/games/`.
2. Dem PHP-Prozess Schreibrechte für `data/` geben. Die Rechte müssen auch das Anlegen und Umbenennen von Dateien erlauben; keine pauschalen 777-Rechte nötig.
3. Die Projektadresse beziehungsweise `index.php` öffnen. Die vorhandene PHP-Seite erkennt Spielordner automatisch und enthält die Namenseingabe und den Link zu `highscores.html`.

Die API ist direkt über `highscore/api.php` erreichbar. URL-Rewriting und ein separater Anwendungsserver sind nicht erforderlich. JavaScript läuft nur im Browser für Spiele, Cookie-Verwaltung und API-Aufrufe; der Dienst läuft in PHP.

Falls eine frühere Version bereits auf dem Webspace liegt, deren `index.html`, `server.js`, `package.json` und `highscore/home.js` entfernen. Insbesondere darf eine alte `index.html` die PHP-Startseite nicht überdecken. Bei einem späteren Update vorhandene Highscore-Daten in `data/` erhalten.

## JSON-Datei und Zugriffsschutz

Beim ersten Ergebnis entsteht `data/highscores.json`; beim Zugriff wird zusätzlich `data/highscores.lock` angelegt. Alle PHP-Prozesse verwenden dieselbe Dateisperre. Geschrieben wird zuerst in eine temporäre Datei und dann durch Umbenennen, damit parallele Übertragungen keine Ergebnisse überschreiben. Das Datenverzeichnis muss auf einem Dateisystem liegen, das `flock` und atomare Umbenennungen unterstützt.

Unter Apache 2.4 verhindert die mitgelieferte `data/.htaccess` öffentliche Zugriffe auf das Datenverzeichnis, sofern der Hoster diese Regeln zulässt (`AllowOverride`). Für IIS liegt eine `data/web.config` bei, die die Dateiauslieferung sperrt. Bei nginx oder deaktivierten `.htaccess`-Regeln das Datenverzeichnis in der Webserver-Konfiguration sperren, z. B. bei Deployment unter `/games/`:

```nginx
location ^~ /games/data/ { deny all; }
```

Alternativ kann `HIGHSCORE_DATA_DIR` als Server-Umgebungsvariable auf ein beschreibbares Verzeichnis außerhalb des öffentlichen Webverzeichnisses zeigen. Der Pfad wird ausschließlich serverseitig konfiguriert. Die JSON-Datei regelmäßig sichern; sie ist von Git ausgeschlossen.

## Bedienung

Der Spielername (1–30 Zeichen) wird für ein Jahr als Cookie gespeichert und kann auf der Startseite, in den Spielen und in der Highscore-Ansicht geändert werden. Bereits gespeicherte Einträge behalten ihren bisherigen Namen.

Alle 23 Spiele übermitteln nach einem erfolgreichen Abschluss ihre Zeit in Millisekunden und, soweit vorhanden, Züge oder Punkte. Ohne Namen wartet das Ergebnis auf die Eingabe. Bei Verbindungsproblemen lässt es sich mit „Erneut senden“ erneut übertragen, ohne einen doppelten Eintrag anzulegen. Wartende Ergebnisse bleiben bis zum Verlassen der Seite im Arbeitsspeicher. Nach dem Speichern des Namens erscheint nur „Hallo <Spielername>“ mit einem Stift zum Ändern; der Highscore-Link steht separat daneben.

`highscores.html` zeigt alle installierten Spiele mit Vorschaubild, Spielername, Wertung, Level und Zeitpunkt des letzten gespeicherten Ergebnisses. Die neuesten Einträge stehen oben. Bei gleichem Zeitstempel entscheidet die Reihenfolge in der Datei. Spiele ohne Eintrag folgen alphabetisch. „Aktualisieren“ lädt die aktuellen Daten.

Ein Klick auf die Kachel öffnet die besten zehn Runden für das angezeigte Spiel und Level, beispielsweise `highscores.html?game=schlangenpfade&level=75`. Der letzte Eintrag des Spiels steht über der Tabelle, auch wenn er die Top 10 verfehlt hat. Links mit ausschließlich `?game=…` öffnen die zuletzt gespielte Kategorie. „Alle Highscores“ führt zur Übersicht zurück.

Für das Update auf dem PHP-Webspace `highscores.html`, `highscore/api.php`, `highscore/leaderboard.js` und `highscore/page.css` zusammen aktualisieren. Die bisherigen Ergebnisdateien bleiben unverändert. GitHub Pages unterstützt die PHP-Ranglisten weiterhin nicht.

Die Rangliste zeigt die besten zehn Runden je Spiel und Level bzw. Schwierigkeitsgrad. Jede Runde zählt; ein Name kann mehrfach vorkommen. Bei gleicher Hauptwertung entscheidet die Zeit, danach der frühere Eintrag. Zufallsrunden sind eine eigene Kategorie und wegen unterschiedlicher Rätsel nur eingeschränkt vergleichbar.

## Weitere Spiele ergänzen

1. Spielordner mit `index.html` anlegen.
2. Das Spiel in `highscore/games.json` registrieren, beispielsweise:

```json
"mein-spiel": { "name": "Mein Spiel", "metric": "points", "order": "desc" }
```

Mögliche Hauptwertungen sind `time`, `moves`, `points`; `asc` bedeutet weniger ist besser, `desc` mehr ist besser. Die Konfiguration wird bei jedem API-Aufruf geladen. Ein Serverneustart ist nicht erforderlich.

3. Nach dem öffnenden Body und vor dem Spielskript den Client laden:

```html
<script src="../highscore/client.js"></script>
```

4. Einmal beim erfolgreichen Abschluss aufrufen:

```js
window.Highscore?.submit({
  game: 'mein-spiel', level: 1,
  time: 12345, // Millisekunden, immer erforderlich
  points: 900, moves: 20 // weitere Werte nach Bedarf
});
```

Level sind positive Zahlen bis 9999 oder `easy`, `medium`, `hard`, `expert`, `random`. Alle Messwerte sind nichtnegative ganze Zahlen; die konfigurierte Hauptwertung muss enthalten sein.

## PHP-API

- `GET highscore/api.php?action=games` liefert die registrierten Spiele mit Wertung.
- `GET highscore/api.php?action=overview` liefert die sortierte Galerie mit Bildpfad `cover` und jüngster Runde `latest` je Spiel. Ohne Eintrag ist `latest` gleich `null`.
- `GET highscore/api.php?action=scores&game=zip&level=easy`: Top 10 und vorhandene Level.
- `POST highscore/api.php?action=scores`: JSON mit `game`, `level` (String), `time`, Hauptwertung, `name` und eindeutiger `submissionId`. Der Browser-Client erzeugt diese ID automatisch und verwendet sie bei einer Wiederholung erneut. Neue Einträge liefern HTTP 201, Wiederholungen HTTP 200.

Namen sind keine authentifizierten Identitäten. Der Dienst prüft die Datenformate, aber nicht die vom Browser gemeldete Spielleistung.


## Netwalk, Skyscrapers und Sokoban

Drei weitere Spiele sind über die automatisch aktualisierte Startseite erreichbar:

- `netwalk/index.html`: 24 feste Leitungsrätsel in 4×4, 5×5 und 6×6. Drehen per Klick, Fixieren per Rechtsklick oder Umschalt + Klick. Wertung nach Zügen.
- `skyscrapers/index.html`: 24 eindeutig lösbare Skyline-Rätsel in 4×4, 5×5 und 6×6. Zahlen per Bildschirmtasten oder Tastatur, Regelprüfung ohne Lösungsverrat. Wertung nach Zeit.
- `sokoban/index.html`: 24 feste, lösbare Lagerhallen mit zwei bis vier Kisten. Steuerung per Pfeiltasten, WASD, Bildschirmtasten oder benachbartem Feld. Wertung nach Schritten; Rückgängig zählt zusätzlich als Zug.

Die gemeinsamen Dateien in `puzzle/` müssen mitkopiert werden. Keine zusätzlichen Laufzeitpakete und kein Build erforderlich. Die Uhr startet bei der ersten Änderung bzw. Bewegung; Rückgängig lässt sie weiterlaufen. Neustart setzt die Runde zurück. Gewonnene Level werden je Spiel lokal im Browser gespeichert. Ein Ergebnis wird pro gewonnener Runde genau einmal an den vorhandenen Highscore-Client übergeben.

Die Netwalk-Level entstehen aus zusammenhängenden Bäumen; es gibt keinen Randüberlauf. Skyscrapers prüft bei der Erzeugung die Eindeutigkeit mit einem Lösungszähler. Sokoban-Level werden durch umgekehrte gültige Schubfolgen erzeugt; eine vollständige Lösungsfolge wird für die automatischen Tests mitgeführt.

### Entwicklung und Prüfungen

Lokal mit PHP ab 8.1 starten: `php -S 127.0.0.1:8000 -t .`. Für lokale Tests der Highscores kann `HIGHSCORE_DATA_DIR` auf ein beschreibbares Verzeichnis außerhalb des Projektordners gesetzt werden. Der PHP-Entwicklungsserver ist nur für lokale Entwicklung gedacht.

Die Regeltests laufen ohne Zusatzpakete mit Node.js ab Version 18:

```sh
node --test tests/engines.test.cjs
```

Optionale Browserprüfungen benötigen Playwright und dessen Chromium-Browser. Eine laufende Vorschau über `GAMES_URL` angeben:

```sh
GAMES_URL=http://127.0.0.1:8000 node --test tests/browser.test.cjs
```

## Tetris Puzzle

`tetris-puzzle/index.html` ist ein Blockpuzzle auf einem 10×10-Feld. Die sieben klassischen Tetrominos werden einzeln angeboten, lassen sich kostenlos drehen und werden per Drag-and-drop mit Maus, Touch oder Stift platziert. Alternativ wird per Klick oder Tippen ihre linke obere Ecke am gewählten Feld platziert. Beim Ziehen folgt eine Vorschau in Spielfeldgröße; auf Touchgeräten erscheint sie über dem Finger. Ungültige Ablagen, Abbruch der Touchgeste, Fokusverlust und Escape behalten den Stein bei. Nur die Steinablage sperrt während einer Touchgeste das Scrollen; die übrige Seite bleibt scrollbar. Es gibt keine Schwerkraft und kein Zeitlimit. Tastatur: mit Tab ins Feld, Pfeiltasten zur Auswahl, Enter oder Leertaste zum Platzieren, R zum Drehen.

Vollständige Zeilen und Spalten werden gleichzeitig entfernt, ohne dass andere Steine nachrücken. Jedes tatsächlich entfernte Feld zählt genau einmal: eine Linie = 10 Punkte, eine sich kreuzende Zeile und Spalte = 19 Punkte. Platzierte Steine allein bringen keine Punkte. Die Runde endet, sobald der nächste Stein in keiner seiner Drehungen mehr platziert werden kann. Es gibt keine Möglichkeit, Steine zu überspringen.

Der persönliche Rekord wird lokal gespeichert; bei gesperrtem Browserspeicher bleibt das Spiel spielbar. Nach Rundenende übergibt das Spiel genau einmal Punkte, Anzahl platzierter Steine und Zeit an den bestehenden Highscore-Client (`game: tetris-puzzle`, `level: random`). Die Highscores zeigen ausschließlich den Endlosmodus; mehr Punkte sind besser. Die sieben Steinformen werden in gemischten Siebenergruppen gezogen.

Das Spiel verwendet `puzzle/style.css` sowie die Dateien im Verzeichnis `tetris-puzzle/`. Die Startseite erkennt den Spielordner und sein SVG-Titelbild automatisch. Kein Build und keine zusätzlichen Laufzeitpakete nötig.

Zusätzliche Regel- und Oberflächentests ohne Zusatzpakete:

```sh
node --test tests/block-puzzle.test.cjs tests/block-puzzle-ui.test.cjs
```


## Tetris Multiplayer

`tetris-multiplayer/index.html` ist klassisches Tetris auf einem 10×20-Spielfeld mit fallenden Steinen, Siebenerbeutel, Vorschau, Landeschatten, Drehung mit Randkorrektur, 500 ms Ablageverzögerung und steigendem Tempo. Touch-Tasten lassen sich für Bewegung und schnelles Fallen gedrückt halten. Tastatur: Pfeile, X / Z zum Drehen, Leertaste zum sofortigen Ablegen und P / Escape zum Pausieren.

Alle aktiven Spieler spielen in einem gemeinsamen Raum; Raumcodes und ein gemeinsamer Rundenstart sind nicht nötig. Nach dem Start zeigt jeder Browser die Namen aller aktiven Spieler, einschließlich des eigenen Namens. Die Liste wird etwa jede Sekunde aktualisiert. Verlassene Sitzungen werden nach spätestens 12 Sekunden ohne Lebenszeichen entfernt. Bei Pause, verborgenem Tab und Game-over wird die Sitzung ausdrücklich beendet. Beim Fortsetzen oder Neustart tritt der Spieler mit einer neuen Sitzung bei und bekommt keine vergangenen Angriffe.

Bei jeder Linienlöschung sendet der Browser die Anzahl entfernter Reihen und seine Sitzung an `tetris-multiplayer/api.php`; der Server ergänzt den beim Beitritt hinterlegten Namen. Alle anderen zu diesem Zeitpunkt aktiven Spieler erhalten `floor(Reihen / 2)` zusätzliche Reihen: bei einer entfernten Reihe keine, bei zwei oder drei eine, bei vier zwei. Jede Zusatzreihe hat eine zufällige Lücke. Eingehende Reihen werden nach dem Ablegen des aktuellen Steins unten eingefügt; die vorhandenen Blöcke rücken nach oben. Der Empfänger sieht eine Nachricht mit dem Namen des Absenders. Überläuft das Spielfeld, endet seine Runde.

### PHP-Webspace

Die PHP-Komponente ist eine einzelne Datei und nutzt kurze Polling-Anfragen statt WebSockets. Sie benötigt PHP ab 8.1, keine Datenbank, kein Composer, keinen dauerhaften Prozess und keine Zusatzpakete. `api.php` erzeugt einen mit `flock` geschützten Raumzustand. Schreiben erfolgt über temporäre Dateien und atomare Umbenennung.

Den kompletten Spielordner sowie die aktualisierten Dateien in `highscore/` auf den bestehenden PHP-Webspace kopieren. Der PHP-Prozess muss das Datenverzeichnis beschreiben dürfen. Standardmäßig liegt der Raumzustand unter `data/tetris-multiplayer/`; die bereits vorhandenen Zugriffssperren in `data/.htaccess` bzw. `data/web.config` müssen aktiv sein. Auf nginx den gesamten `data/`-Pfad sperren. Alternativ `TETRIS_DATA_DIR` serverseitig auf ein beschreibbares Verzeichnis außerhalb des öffentlichen Webverzeichnisses setzen. Raumdateien und Sitzungsschlüssel sind flüchtige Laufzeitdaten und dürfen nicht veröffentlicht werden.

Lokal z. B. starten mit:

```sh
TETRIS_DATA_DIR=/tmp/spielewelt-tetris php -S 127.0.0.1:8000 -t .
```

Das Polling läuft etwa einmal pro Sekunde pro aktivem Spieler. Nachrichten haben eindeutige IDs und einen fortlaufenden Empfangsstand; erneute Zustellungen lösen keine doppelten Angriffe aus. Maximal 100 Spieler können gleichzeitig im Raum sein. Der Server begrenzt Angriffe auf einen pro Sekunde und Spieler; legitime weitere Nachrichten werden mit derselben ID erneut versucht. Wie die bestehenden Highscores prüft der Server die Formate, aber nicht die tatsächliche Spielleistung. Namen sind keine authentifizierten Identitäten.

### Singleplayer und Ausfälle

Fehlt PHP, etwa bei GitHub Pages, oder liefert der Dienst keine gültige JSON-Antwort, bleibt Tetris als Singleplayer spielbar. Bei vorübergehenden Verbindungsproblemen läuft das Spiel ohne Mitspieler weiter und versucht nach fünf Sekunden, mit einer neuen Sitzung beizutreten. Alte ausgehende Angriffe werden beim Verbindungswechsel verworfen. Der persönliche Rekord wird lokal gespeichert; nach Game-over übergibt das Spiel die Punkte einmalig an den vorhandenen Highscore-Client, Kategorie `random` / Endlosmodus.

### Tests

Regel- und Verbindungstests benötigen nur Node.js ab Version 18:

```sh
node --test tests/tetris-multiplayer.test.cjs tests/tetris-ui.test.cjs
php tests/tetris-room.php
```

Optional lassen sich der echte PHP-Endpunkt und zwei JavaScript-Spielclients auch ohne lokalen Server mit PHP 8.3 WebAssembly testen. Die optionale WebAssembly-Prüfung benötigt Node.js ab 24.18. Diese Pakete sind ausschließlich Testwerkzeuge und werden für den Webspace nicht benötigt:

```sh
npm install --no-save @php-wasm/universal @php-wasm/node-8-3
node tests/tetris-integration.mjs
```

`PHP_WASM_MODULES` kann auf ein separates `node_modules`-Verzeichnis zeigen. Die Integration prüft HTTP-Methode, JSON, Herkunftsschutz, persistente Raumdateien, Namensanzeige, Linienangriffe, erneute Zustellungen, späten Beitritt und das Verlassen des Raums.



Mit denselben PHP-Testpaketen prüft `node tests/highscore-integration.mjs` die Highscore-API mit isolierten Beispieldaten. Ist Playwright installiert und `CHROMIUM` auf den Pfad zur Chromium-Anwendung gesetzt, prüft der Test zusätzlich die Galerie, die Bilder, die Navigation sowie die Darstellung auf kleinen und großen Bildschirmen.

## Als App installieren (PWA)

Die gesamte Spielewelt kann auf einem Smartphone oder Laptop installiert werden. Auf `index.php` und `start.html` gibt es eine Installationsschaltfläche. Wenn Chrome oder Edge eine direkte Installation anbietet, öffnet sie den Browserdialog. Sonst zeigt die Schaltfläche die passenden Schritte für das Browsermenü an. Auf iPhone und iPad: in Safari öffnen → Teilen → Zum Home-Bildschirm → Hinzufügen. In installierten Fenstern wird der Installationsbereich ausgeblendet.

Die installierte App heißt **Unsere Spielewelt**, hat ein eigenes Icon und öffnet `start.html` ohne normale Browserleiste. Die Startseite enthält alle 23 vorhandenen Spiele. `start_url`, `scope` und Icon-Pfade im Manifest sind relativ; die Installation funktioniert damit sowohl im Web-Root als auch unter `/games/` oder einem GitHub-Pages-Projektpfad. Die PHP-Startseite erkennt weiterhin neue Spielordner automatisch; die statische Startseite muss bei neuen Spielen ergänzt werden.

Für die Installation ist HTTPS erforderlich (für lokale Entwicklung geht auch localhost). Ob und wie ein Installationsdialog erscheint, entscheidet der Browser. Ein abgelehnter Dialog oder eine gesperrte Installation verhindert das Spielen im Browser nicht.

Folgende Dateien mit auf den Webspace kopieren:

- `manifest.webmanifest`, `sw.js` und `offline.html` im Projektstamm.
- Die Verzeichnisse `icons/` und `pwa/`.
- Die aktualisierten Start-, Highscore- und Spielseiten mit ihren Manifest- und Icon-Verweisen.

PNG-Icons liegen in 192×192 und 512×512 Pixeln vor, zusätzlich ein maskierbares Android-Icon in 512×512, ein Apple-Touch-Icon in 180×180 und ein SVG-Favicon. Das maskierbare Icon hat einen vollständig deckenden Hintergrund; das Motiv bleibt im zentralen sicheren Bereich.

Der Service Worker speichert ausschließlich die Offline-Hinweisseite. Spiele, PHP-Seiten, Highscores, Spielerlisten und Multiplayer-Nachrichten werden nicht zwischengespeichert. Dies ist eine Installationsfunktion, kein vollständiger Offline-Modus; zum Öffnen der Spiele ist weiterhin eine Verbindung nötig. Vorhandener lokaler Spielfortschritt bleibt erhalten. Updates des Workers warten, bis alte App-Fenster und Tabs geschlossen sind, statt laufende Spiele neu zu laden.

Prüfungen ohne Zusatzpakete: `node --test tests/pwa.test.cjs`.



## Wordle – zufällige deutsche Wörter

`wordle/index.html` ergänzt die Sammlung um ein eigenständiges Wortspiel: fünf Buchstaben, sechs Versuche und bei jedem Öffnen oder Start einer neuen Runde ein zufälliges Lösungswort. Es gibt kein Tagesrätsel. Das unmittelbar vorherige Lösungswort wird bei der nächsten Auswahl ausgeschlossen; beim Neuladen funktioniert dies auch über den lokalen Speicher, sofern er verfügbar ist. Aktuelle Versuche werden ausdrücklich nicht wiederhergestellt.

Die deutsche Wortliste umfasst 8.068 erlaubte Eingaben und 1.031 separat ausgewählte Lösungswörter. Nur exakt fünf Buchstaben von A–Z sind zulässig; Umlaute und ß werden ausgeschlossen, nicht umgeschrieben. Eingaben dürfen auch gebeugte Formen sein. Ungültige oder unbekannte Wörter verbrauchen keinen Versuch. Bei mehrfach vorkommenden Buchstaben werden zunächst richtige Positionen vergeben und anschließend nur die tatsächlich verbleibenden Buchstaben gelb markiert.

Das Spiel läuft ohne PHP oder Build auch auf GitHub Pages. Bildschirmtastatur und normale Tastatur werden unterstützt; Farben werden zusätzlich über Beschriftungen erklärt. Abgeschlossene Runden, Gewinnquote, Siegesserie und Versuchsverteilung werden lokal gespeichert. Gesperrter oder beschädigter Speicher verhindert das Spielen nicht. Gewonnene Runden werden auf PHP-Webspace mit der Versuchsanzahl und Zeit unter `wordle` / `random` an die bestehende Highscore-Funktion übergeben. Unterschiedliche Zufallswörter sind nur eingeschränkt miteinander vergleichbar.

Wortquellen, CC0-Lizenz, Datenumfang und Erzeugung sind unter `wordle/words/README.md` dokumentiert. Die Eingabeliste basiert auf dem offen lizenzierten Projekt `enz/german-wordlist`; sie ist umfangreich, jedoch nicht garantiert vollständig oder fehlerfrei. `scripts/build-wordle-words.py` erzeugt die Browserdaten reproduzierbar aus den Textlisten. Die Spielanwendung benötigt weder Python noch einen externen Wörterbuchdienst.

Zum Deployment den kompletten Ordner `wordle/` und die aktualisierten Dateien `start.html`, `highscore/games.json` und `highscore/leaderboard.js` kopieren. Die PHP-Startseite erkennt den neuen Spielordner automatisch. Manifest, App-Icons und Installationsfunktion sind in der neuen Spielseite bereits eingebunden.

Prüfungen: `node --test tests/wordle.test.cjs tests/wordle-ui.test.cjs`.

## Schlangenpfade

In `schlangenpfade/index.html` gibt es 75 Labyrinthe. Die Auswahl ist in „Start“ (1–25), „Schwer“ (26–50) und „Sehr schwer“ (51–75) unterteilt. Ab Level 26 musst du mit fünf Schlangen rangieren und mindestens eine davon rückwärts ziehen.

In den Leveln 51–75 musst du mindestens siebenmal eine Schlange vor ihrem Ziel stehen lassen und mit einer anderen weiterspielen. In Level 74 und 75 sind es mindestens zehn solcher Wechsel. Du kannst dieselbe Schlange am Kopf und am Schwanz bewegen, ohne dass das als Wechsel zählt. Für die Rangliste zählt weiterhin jedes einzelne Feld.

Ziehe mit Maus, Stift oder Finger am Kopf vorwärts oder am Schwanz mit dem weißen Ring rückwärts. Alternativ wählst du ein Ende aus und tippst ein freies Nachbarfeld an. Die Leertaste wechselt die Schlange, S wechselt zwischen Kopf und Schwanz. Bewege das gewählte Ende mit den Pfeiltasten. Jeder Schritt und jedes Zurückgehen mit „Zurück“ oder Z zählt als Zug. Ein Neustart setzt die Wertung zurück.

Der Körper folgt dem gezogenen Ende. Mauern und besetzte Felder sind gesperrt. Nur der Kopf darf in das Loch der eigenen Farbe. Sobald eine Schlange ihr Ziel erreicht, werden ihr Körper und das Loch aus dem Weg geräumt. Die Tippfunktion folgt einem geprüften Lösungsweg. Bei einer Abweichung gibt sie an, wie viele Schritte zum letzten passenden Stand zurückführen. Andere Lösungen sind möglich.

Gelöste Level und die jeweils niedrigste Zugzahl bleiben lokal gespeichert. Beim Öffnen startet das erste ungelöste Level. Auf PHP-Webspace wertet die gemeinsame Rangliste die Züge je Level und bei Gleichstand die Zeit ab dem ersten Zug. Die statische Version läuft auch ohne PHP. Zur Installation den Ordner `schlangenpfade/`, `start.html`, `highscore/games.json` und `highscore/leaderboard.js` aktualisieren.

`node --test tests/schlangenpfade.test.cjs` spielt sämtliche Tipps bis zum Ziel durch. Die Tests prüfen auch, dass ab Level 26 reine Kopfzüge nicht ausreichen und ab Level 51 die Mindestzahl der Wechsel nötig ist. Für den zusätzlichen Browsertest mit Playwright und Chromium dient `node tests/schlangenpfade-browser.cjs`. Bei Bedarf den Browserpfad über `CHROMIUM` setzen.

## Schiffe versenken

In `schiffe-versenken/index.html` spielst du gegen den Computer. Die zehn Schiffe (5, 4, 4, 3, 3, 3, 2, 2, 2, 2 Felder) dürfen sich auf dem 10×10-Feld auch diagonal nicht berühren. Du kannst die Flotte zufällig aufstellen, Schiffe ziehen oder sie durch Antippen und Drehen platzieren. Jeder Treffer gibt einen weiteren Schuss, auch beim Versenken.

Die KI kennt nur ihre bisherigen Schüsse und die verbleibenden Schiffslängen. Auf „Leicht“ schießt sie zufällig, auf „Mittel“ untersucht sie Nachbarfelder von Treffern. Auf „Schwer“ berücksichtigt sie zusätzlich alle noch möglichen Schiffslagen. Sicheres Wasser wird für beide Seiten automatisch markiert.

Das Spiel läuft statisch. Auf PHP-Webspace zählt für jeden Schwierigkeitsgrad die niedrigste Schusszahl bei einem Sieg, bei Gleichstand die kürzere Zeit. Zur Installation den Spielordner, `start.html`, `highscores.html`, `highscore/games.json` und `highscore/leaderboard.js` aktualisieren.

`node --test tests/schiffe-versenken.test.cjs` prüft die Spielregeln und die KI. Für den Browsertest mit Playwright und Chromium dient `node tests/schiffe-versenken-browser.cjs`. Bei Bedarf den Browserpfad über `CHROMIUM` setzen.

### Multiplayer mit Lobby

Auf dem PHP-Webspace öffnet „Multiplayer“ die Lobby von Schiffe versenken. Jede Person gibt einen eigenen Namen ein. Der gespeicherte Spielername wird vorgeschlagen. Namen sind keine Benutzerkonten. Wähle einen freien Spieler und drücke „Einladen“. Der andere Spieler hat 45 Sekunden zum Annehmen oder Ablehnen. Bis dahin sind beide reserviert. Mehrere Paare können unabhängig voneinander spielen.

Nach der Zusage stellen beide ihre Flotte auf. Mit „Bereit“ wird die Aufstellung festgelegt. Der Server lost den ersten Zug aus und prüft Aufstellung, Zugfolge und Schüsse. Die Gegenseite erhält während der Partie nur bereits versenkte Schiffe und die bekannten Schussergebnisse. Ein Sieg im Duell zählt nicht für die KI-Ranglisten.

Der Browser fragt etwa alle 1,5 Sekunden den aktuellen Stand ab. Ein Neuladen im selben Tab nimmt die Sitzung wieder auf, sofern der Browser Sitzungsspeicher erlaubt. Nach 30 Sekunden ohne Kontakt verschwindet ein freier Spieler aus der Lobby. Bei laufenden Duellen bleiben bis zu 90 Sekunden für eine Wiederverbindung. Beim nächsten Zugriff räumt der Server abgelaufene Sitzungen auf. Noch nicht bestätigte Aufstellungen werden nur lokal bearbeitet und gehen beim Neuladen verloren.

Für das Update den kompletten Ordner `schiffe-versenken/` in die vorhandene Spielewelt kopieren. Der PHP-Prozess benötigt Schreibrechte für `data/`. Auf dem Server entstehen die Raumdateien unter `data/schiffe-versenken/`. Den Zugriff auf `data/` wie oben beschrieben sperren oder mit `SCHIFFE_DATA_DIR` einen beschreibbaren Ordner außerhalb des Webverzeichnisses festlegen. PHP ab 8.1 mit Dateisperren und HTTPS verwenden. Eine Datenbank oder ein dauerhaft laufender Prozess ist nicht erforderlich. GitHub Pages bietet weiterhin nur den KI-Modus an.

`node tests/schiffe-online.mjs` testet die PHP-API mit den oben beschriebenen PHP-WebAssembly-Paketen. Mit Playwright und gesetztem `CHROMIUM` prüft der Test zusätzlich zwei unabhängige Browser-Sitzungen vom Beitritt bis zum Spielende.
