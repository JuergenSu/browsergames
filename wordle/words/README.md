# Deutsche Wortliste für Wordle

## Umfang und Spielregeln

- **8.068 erlaubte Eingaben**: gefilterte deutsche Spielwörter mit genau fünf ASCII-Buchstaben.
- **1.031 Lösungswörter**: eine separat zusammengestellte Auswahl aus diesem Bestand für abwechslungsreiche Zufallsrunden.
- Nur `A` bis `Z`, ohne Umlaute, `ß`, Akzente, Ziffern, Bindestriche oder Leerzeichen.
- Keine Umschreibung von Umlauten oder `ß`: Es werden weder `Ä` zu `AE` noch `ß` zu `SS` umgewandelt.
- Groß- und Kleinschreibung werden erst **nach** dem ASCII-Filter vereinheitlicht. Doppelte Wörter werden entfernt, das Ergebnis sortiert.
- Die Eingabeliste enthält auch gebeugte Formen, Fachwörter und seltene Wörter. Das gesuchte Wort stammt immer aus der kleineren Lösungsauswahl.

Die Liste ist bewusst umfangreich, aber kein vollständiges oder fehlerfreies Wörterbuch der deutschen Sprache. Auch die Quelle weist auf mögliche Fehler und Lücken hin. Deutsche Zusammensetzungen, regionale Formen und unterschiedliche Wörterbuchregeln machen eine absolut vollständige Liste nicht sinnvoll zusicherbar. Die Lösungsauswahl kann weiter redaktionell verbessert werden.

## Herkunft und Lizenz

Die Eingabeliste stammt aus dem frei nutzbaren Projekt [enz/german-wordlist](https://github.com/enz/german-wordlist), das deutsche Wörter für Wortspiele sammelt. Es wurden alle **685.829 Quellzeilen** untersucht und die obigen Regeln angewendet. Es wurden keine zusätzlichen Wortformen erfunden oder automatisch gebeugt.

Fixierter Quellenstand:

- Repository-Commit: `1071d87d9535b57b80ec076c699f2578a28ee9dc`
- Datei: [words](https://github.com/enz/german-wordlist/blob/1071d87d9535b57b80ec076c699f2578a28ee9dc/words)
- Git-Blob der Quelldatei: `2fa4bb93901a3a980b8f32617c2375231672fd41`
- Lizenz der Quelle: **CC0 1.0 Universal**, vollständig in [COPYING](COPYING) enthalten.

`allowed.txt` ist der daraus abgeleitete, gefilterte Bestand. `answers.txt` ist die eigenständig zusammengestellte Lösungsauswahl. Diese beiden Wortdateien können unter CC0 1.0 Universal weiterverwendet werden. Es wurden keine Wortlisten, Texte, Bilder oder Programmteile der Süddeutschen Zeitung übernommen.

## Pflege und reproduzierbare Erzeugung

Beide Textdateien enthalten ein Wort pro Zeile, alphabetisch sortiert und ohne Duplikate. Jedes Lösungswort muss auch in der Eingabeliste enthalten sein. Zum Aktualisieren des im Browser geladenen `words.js` im Projektstamm ausführen:

```sh
python3 scripts/build-wordle-words.py
```

Zum erneuten Filtern einer lokal vorliegenden Kopie der vollständigen Quelldatei:

```sh
python3 scripts/build-wordle-words.py --source /pfad/zur/words
```

Das Skript lädt nichts aus dem Netz. Es prüft Länge, Zeichensatz, Sortierung, Duplikate und die Zugehörigkeit sämtlicher Lösungswörter zur Eingabeliste. Die ausgelieferte Anwendung lädt nur das erzeugte `words.js`; die Textdateien und das Python-Skript sind keine Laufzeitabhängigkeiten.
