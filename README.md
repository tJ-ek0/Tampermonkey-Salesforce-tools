# Salesforce Tools – Tampermonkey Userscript

> Entwickelt von Tobias Jurgan · Version 5.0.0

Erweitert Salesforce Lightning um **farbige Zeilen** in Case-Listen, **Textbausteine** mit Platzhaltern, **Auto-Refresh mit Alarm**, eine **Case-Karte** mit Links zum Gerät und **Google-Maps-Knöpfe** für markierte Adressen.

---

## Inhalt

- [Installation](#installation)
- [Funktionen im Überblick](#funktionen-im-überblick)
- [Markierung (Regeln)](#markierung-regeln)
- [Snippets / Textbausteine](#snippets--textbausteine)
- [Auto-Refresh und Alarm](#auto-refresh-und-alarm)
- [Case-Karte](#case-karte)
- [Doku und Adressen](#doku-und-adressen)
- [Einstellungen](#einstellungen)
- [Export / Import](#export--import)
- [Tastenkürzel](#tastenkürzel)
- [Datenschutz](#datenschutz)
- [Troubleshooting](#troubleshooting)
- [Entwicklung](#entwicklung)
- [Lizenz](#lizenz)

---

## Installation

Die Installation dauert ca. 3 Minuten und besteht aus vier Schritten. Es werden keine Admin-Rechte benötigt.

### Schritt 1: Tampermonkey installieren

Tampermonkey ist eine Browser-Erweiterung, die Userscripts wie dieses ausführt.

- **Edge:** [Tampermonkey im Edge Add-ons Store](https://microsoftedge.microsoft.com/addons/detail/tampermonkey/iikmkjmpaadaobahmlepeloendndfphd) öffnen → **„Abrufen"** klicken → **„Erweiterung hinzufügen"** bestätigen
- **Chrome:** [Tampermonkey im Chrome Web Store](https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo?hl=de) öffnen → **„Hinzufügen"** klicken → **„Erweiterung hinzufügen"** bestätigen

### Schritt 2: Userscripts erlauben (einmalig, wichtig!)

Ohne diesen Schritt installiert Tampermonkey das Skript zwar, führt es aber **nicht aus**.

- **Edge:** In die Adressleiste `edge://extensions/` eingeben → links unten den Schalter **„Entwicklermodus"** einschalten
- **Chrome:** In die Adressleiste `chrome://extensions/` eingeben → bei Tampermonkey auf **„Details"** klicken → den Schalter **„Nutzerskripts zulassen"** einschalten
  *(Bei älteren Chrome-Versionen gibt es diesen Schalter nicht — dann stattdessen oben rechts den „Entwicklermodus" einschalten.)*

Danach den Browser einmal komplett schließen und neu öffnen.

### Schritt 3: Skript installieren

1. Diesen Link öffnen: **[sfautorefreshhighlights.user.js](https://raw.githubusercontent.com/tJ-ek0/Tampermonkey-Salesforce-tools/main/sfautorefreshhighlights.user.js)**
2. Tampermonkey öffnet automatisch eine Installationsseite mit dem Skript-Namen „Salesforce List Markierung + Snippets"
3. Auf **„Installieren"** klicken

> Öffnet sich nur eine Textseite statt der Installationsseite? Dann war Schritt 2 noch nicht abgeschlossen — Schalter prüfen, Browser neu starten und den Link erneut öffnen.

### Schritt 4: Prüfen, ob es läuft

1. Salesforce öffnen (bzw. die Seite mit **F5** neu laden)
2. Oben in der Salesforce-Kopfleiste erscheint ein **Stift-Symbol**. Ein Klick darauf (oder `Alt+R`) öffnet das Panel. Beim ersten Mal fragt es kurz Name und Sprache ab.

Fertig! 🎉

**Automatische Updates:** Neue Versionen installiert Tampermonkey ab jetzt selbstständig — es ist keine erneute Installation nötig.

---

## Funktionen im Überblick

| Funktion | Beschreibung |
|---|---|
| **Markierung** | Färbt Zeilen der Case-Liste nach eigenen Regeln, auch nach Alter oder Frist |
| **Alarm** | Meldet neue Treffer einzelner Regeln per Tab-Titel, Ton oder Desktop-Hinweis |
| **Snippets** | Textbausteine per Kürzel einfügen, Platzhalter werden aus dem Case gefüllt |
| **Case-Karte** | Doku-Links zum Gerät, Kopfdaten kopieren, fehlende Angaben erfragen, Wiedervorlage |
| **Doku und Adressen** | Knöpfe neben markierten Gerätecodes und Adressen |
| **Sichern und teilen** | Backup, automatische Sicherungen, Team-Datei mit Stand |

Der Punkt am Stift-Symbol zeigt die Überwachung: grün läuft, gelb ruht oder braucht Hilfe, grau ist aus.

---

## Markierung (Regeln)

Regeln werden in der angezeigten Reihenfolge geprüft. **Die erste passende Regel gewinnt.**

### Stichwort-Syntax

| Operator | Bedeutung | Beispiel |
|---|---|---|
| `Begriff` | Einfache Textsuche (Groß-/Kleinschreibung egal) | `dringend` |
| `A + B` | UND: beide müssen vorkommen | `SLA + dringend` |
| `A \| B` | ODER: mindestens einer | `urgent \| eilig` |
| `!Begriff` | NICHT: darf nicht vorkommen | `SLA + !closed` |
| `/regex/i` | Regulärer Ausdruck | `/Fehler\s*\d+/i` |
| `Spalte=Wert` | Nur in dieser Spalte suchen | `Status=Neu` |
| `Alter > 4h` | Zeile ist älter als 4 Stunden (`min`, `h`, `d`) | `Alter > 2d` |
| `Frist < 1h` | Frist läuft in weniger als 1 Stunde ab oder ist abgelaufen | `Frist < 30min + Status=Neu` |

Kombinationen sind möglich: `SLA + dringend | urgent | eilig`

**Spaltengenau:** `Spalte=Wert` prüft nur die Zelle, deren Spaltenüberschrift den angegebenen Namen enthält (z.B. trifft `Status=geschlossen` nicht, wenn „geschlossen" nur im Betreff steht). Kombinierbar mit allen Operatoren: `Status=Neu + dringend`, `!Status=geschlossen`.

### Ordner

Regeln lassen sich in Ordnern gruppieren. Klick auf den „Ordner"-Button im Panel erstellt einen neuen Ordner. Regeln per Drag & Drop in Ordner ziehen oder über „⋯“ zuordnen. Dort lässt sich eine Regel auch auf die aktuelle Listenansicht beschränken. „Ansicht: Priorität“ zeigt alle Regeln in der Reihenfolge, in der sie geprüft werden.

In den Einstellungen zuschaltbar, ab Werk aus: Regelname in der Zeile, Kennzeichen für mehrere Cases derselben Firma, Farb-Legende.

---

## Snippets / Textbausteine

Tippt man den konfigurierten Prefix (Standard: `;;`) in ein beliebiges Textfeld, öffnet sich ein Dropdown mit passenden Snippets.

### Einfügen

```
;;anrede      → öffnet Dropdown, filtert nach "anrede"
;;            → zeigt alle Snippets
;;en gruss    → zeigt nur EN-Variante
Tab / Enter   → ausgewähltes Snippet einfügen
↑ ↓           → im Dropdown navigieren
Alt+1 … Alt+9 → Treffer direkt einfügen
Umschalt+Enter → ohne Anrede und Signatur einfügen
Esc           → Dropdown schließen
```

### Platzhalter

Platzhalter werden beim Einfügen automatisch aus der aktuellen SF-Seite befüllt:

| Platzhalter | Wert |
|---|---|
| `{name}` | Dein Name (aus Einstellungen) |
| `{datum}` | Heutiges Datum (TT.MM.JJJJ) |
| `{uhrzeit}` | Aktuelle Uhrzeit |
| `{case}` | Vorgangsnummer |
| `{betreff}` | Betreff des Vorgangs |
| `{anrede}` | Anrede des Kontakts |
| `{nachname}` | Nachname des Kontakts |
| `{kontakt}` | Voller Name des Kontakts |
| `{telefon}` | Telefonnummer |
| `{firma}` | Firmenname (Account) |
| `{seriennummer}` | Seriennummer aus dem Case |
| `{|}` | Cursor-Position nach dem Einfügen |
| `{eingabe:Beschriftung}` | Fragt beim Einfügen nach dem Wert, alle Fragen in einem Formular |
| `{auswahl:Weg:Telefon\|Teams}` | Auswahl beim Einfügen |
| `{!Case.CaseNumber}` | SF-Merge-Feld: Vorgangsnummer |
| `{!Contact.Salutation}` | SF-Merge-Feld: Anrede des Kontakts |
| `{!Contact.LastName}` | SF-Merge-Feld: Nachname des Kontakts |
| `{!Account.FTXTAccountName__c}` | SF-Merge-Feld: Account-Name |

Ohne Kontakt entsteht eine neutrale Anrede („Guten Tag,“) und ein Hinweis. Andere leere Felder erscheinen als `[Ort]` usw. Findet das Skript ein Feld nicht, lässt sich seine Bezeichnung unter Einstellungen → Feldzuordnung eintragen.

### Sprache

„Automatisch“ richtet sich nach dem Feld „Kommunikationssprache“ im Case. Fehlt die englische Fassung eines Snippets, wird der deutsche Text eingefügt und das gemeldet.

### Anrede und Signatur automatisch

Legt Anrede und Signatur um den Text, ab Werk nur im E-Mail-Editor. Enthält das Snippet schon eine Anrede oder Grußformel, kommt keine zweite dazu.

### Ordner

Snippets lassen sich in Ordner gruppieren (Feld „Ordner" im Editor oder „Ordner"-Button in der Leiste). Ordner sind auf-/zuklappbar, per ▲▼ sortierbar und per Doppelklick auf den Namen umbenennbar. Leere Ordner zeigen ein ✕ zum Löschen.

---

## Auto-Refresh und Alarm

- Läuft nur in **Case-Listen** und klickt dort den Aktualisieren-Knopf von Salesforce
- Wartet, solange du tippst
- Intervall in den Einstellungen, mindestens 5 Sekunden
- **Alarm:** Glocke an einer Regel einschalten. Gemeldet wird, was nach dem Öffnen neu dazukommt

**Grenzen:** Der Alarm läuft nur, solange die Case-Liste offen ist, am besten in einem eigenen Browser-Tab. Browser bremsen Tabs im Hintergrund auf etwa einen Takt pro Minute. Für verbindliche SLA-Fristen braucht es eine Eskalation in Salesforce selbst.

---

## Case-Karte

Ist ein Case offen, steht oben im Panel:

- **Dieses Gerät:** passende Links aus dem Doku-Tab
- **Kopfdaten kopieren:** Nummer, Betreff, Firma, Gerät, Seriennummer und Link als Text
- **Angaben erfragen:** erstellt eine Rückfrage mit den ausgewählten Punkten
- **Wiedervorlage:** Erinnerung in diesem Browser. Gespeichert werden nur Case-ID und Uhrzeit

---

## Doku und Adressen

Text in Salesforce markieren, dann erscheinen daneben passende Knöpfe:

- **Doku-Links** bei Gerätecodes und Seriennummern (Links im Doku-Tab anlegen, `%s` steht für den Code)
- **Google Maps** und **Route** bei Adressen. Die Startadresse steht in den Einstellungen
- **Regel anlegen** in der Case-Liste

Es öffnet sich nichts von allein, nur per Klick.

---

## Einstellungen

Zahnrad oben im Panel. Dort stehen Name, Kürzel-Anfang, Sprache, Auto-Refresh, Alarm, Anzeige, Anrede und Signatur, Startadresse, Feldzuordnung, Sicherungen und die **Diagnose**. Sie zeigt, was das Skript auf der Seite findet, und enthält keine Kundendaten.

---

## Export / Import

- **Mein Backup:** alles, mit Name und Startadresse. Nur für dich
- **Für Kollegen:** Team-Datei ohne Name und Adresse, mit Namen und Stand. Ein neuer Stand ändert nur Einträge, die du nicht selbst angepasst hast
- **Datei importieren:** zeigt vorab den Inhalt, einzelne Bereiche sind abwählbar. **Ersetzen** überschreibt diese Bereiche, **Hinzufügen** ergänzt nur Neues
- Vor jedem Import und Zurücksetzen entsteht eine Sicherung (die letzten drei). Zusätzlich gibt es „Rückgängig“

Backups älterer Versionen lassen sich weiter importieren. Name und Adresse aus fremden Dateien werden nur auf Wunsch übernommen.

---

## Tastenkürzel

| Kürzel | Aktion |
|---|---|
| `Alt+R` | Panel öffnen/schließen |
| `Esc` | Panel oder Snippet-Dropdown schließen |
| `;;` | Snippet-Dropdown öffnen (in Textfeldern) |
| `↑ ↓` | Im Snippet-Dropdown navigieren |
| `Enter` / `Tab` | Snippet einfügen |
| `Umschalt+Enter` | Snippet ohne Anrede und Signatur einfügen |
| `Alt+1` … `Alt+9` | Treffer direkt einfügen |

---

## Datenschutz

Das Skript verarbeitet Daten ausschließlich lokal im Browser des angemeldeten Benutzers.

**Was das Skript tut:**
- Liest Feldwerte aus dem Salesforce-DOM, die dem Benutzer bereits angezeigt werden (Vorgangsnummer, Kontaktname, Anrede, Telefon u. a.)
- Ruft für die Platzhalter-Auflösung den Kontakt des offenen Cases und dessen Felder (Name, Anrede, Telefon) über die Salesforce-eigene UI API ab — ausschließlich same-origin innerhalb der bestehenden Benutzersitzung und nur für Datensätze, die der Benutzer ohnehin geöffnet hat und sehen darf. Diese Daten werden nur flüchtig im Arbeitsspeicher gehalten und nicht gespeichert.
- Speichert Regeln, Snippets, Einstellungen und Wiedervorlagen (nur Case-ID und Uhrzeit) im lokalen Browserspeicher (`localStorage`) des jeweiligen Geräts
- Stellt Textbausteine mit aufgelösten Platzhaltern zur Verfügung
- Öffnet Doku-Links **auf Klick**. Der Gerätecode oder die Seriennummer ist dann Teil der aufgerufenen Adresse
- Öffnet bei „Google Maps“ und „Route“ **auf Klick** einen Google-Maps-Link in einem neuen Browser-Tab — die markierte Adresse (und beim Routen die eigene Startadresse) ist dabei Teil der aufgerufenen URL. Das geschieht nie automatisch, sondern nur durch bewussten Klick des Benutzers

**Was das Skript nicht tut:**
- Überträgt keine Daten automatisch an externe Server oder Dritte (Daten verlassen Salesforce nur, wenn du einen Doku- oder Google-Maps-Link anklickst, s. o.)
- Speichert keine Kunden- oder Kontaktdaten dauerhaft. Ausnahme: die Case-ID einer Wiedervorlage, bis sie erledigt ist
- Schreibt oder verändert keine Daten in Salesforce (rein lesender Zugriff)
- Zeichnet keine Nutzerinteraktionen auf

**Hinweis:** Die Nutzung des Skripts erfolgt im Rahmen der betrieblichen Regelungen der jeweiligen Organisation sowie der geltenden Datenschutzgesetze (DSGVO).

---

## Troubleshooting

| Problem | Lösung |
|---|---|
| Skript lädt nicht | Browser neu laden (F5). Tampermonkey-Icon prüfen ob Skript aktiv |
| Button nicht sichtbar | Skript läuft auf allen Lightning-Seiten (`/lightning/*`); Zeilen-Markierung und Auto-Refresh sind nur auf Case-Listen aktiv |
| Snippet-Dropdown erscheint nicht | Prefix korrekt? Standard ist `;;`. In Einstellungen prüfen |
| Anrede/Name leer | Hat der Case einen Kontakt? Sonst Einstellungen → Diagnose öffnen und bei Bedarf die Feldzuordnung ergänzen |
| Regeln verschwunden | Einstellungen → Sicherungen wiederherstellen oder Backup importieren |
| Auto-Refresh funktioniert nicht | Einstellungen → Diagnose öffnen. Dort steht, ob der Aktualisieren-Knopf gefunden wird |
| Alarm bleibt stumm | Punkt am Stift-Symbol gelb? Dann ist keine Case-Liste offen. Ton spielt der Browser erst nach einem Klick auf der Seite |

**Für Fehlermeldungen:** Einstellungen → Diagnose → kopieren. Der Text enthält keine Kundendaten.

---

## Entwicklung

Bearbeitet wird in `src/`. Daraus entsteht die eine Datei, die Tampermonkey lädt. `sfautorefreshhighlights.user.js` nicht von Hand ändern.

```
npm install                       einmalig
npx playwright install chromium   einmalig, Browser für die Tests
npm run build                     src/ zusammensetzen
npm run check                     Datei aktuell? Code sauber?
npm test                          Tests im Browser mit nachgebauten Salesforce-Seiten
```

Für eine neue Version `@version` und `VERSION` in `src/00-kopf-speicher-daten.js` erhöhen.

**Achtung:** `main` geht über das Auto-Update an alle Nutzer. Deshalb erst auf einem Zweig arbeiten, dort in echtem Salesforce testen und dann übernehmen. Empfehlung: `main` in GitHub schützen und die Prüfung „Prüfung / pruefung“ verlangen.

**Aktive URLs (`@match`):**
- `https://*.lightning.force.com/lightning/*` — Funktioniert auf jeder Salesforce-Org. Snippets laufen auch auf direkt geöffneten Case-/WorkOrder-Detailseiten (Deep-Link, F5). Zeilen-Markierung und Auto-Refresh aktivieren sich nur auf Case-Listenansichten.

**localStorage-Keys:**

| Key | Inhalt |
|---|---|
| `sfhl_config_v4` | Regeln (Array, Reihenfolge = Priorität) |
| `sfhl_snippets_v1` | Snippets (Array) |
| `sfhl_rule_folders_v1` | Ordner (Array) |
| `sfhl_refresh_secs_v1` | Refresh-Intervall in Sekunden |
| `sfhl_refresh_enabled` | Refresh ein/aus |
| `sfhl_panel_width` | Panel-Breite in Pixeln |
| `sfhl_snip_prefix` | Snippet-Trigger-Prefix |
| `sfhl_snip_username` | Benutzername für `{name}` |
| `sfhl_default_language` | Standard-Snippetsprache (`auto`/`de`/`en`) |
| `sfhl_wrap_enabled` | Auto-Wrap ein/aus |
| `sfhl_cat_order_v1` | Reihenfolge der Snippet-Ordner |
| `sfhl_doku_links` | Doku-Link-Vorlagen (Array) |
| `sfhl_doku_cat_order_v1` | Reihenfolge der Doku-Ordner |
| `sfhl_doku_enabled` | Doku-Lookup ein/aus |
| `sfhl_home_address` | Eigene Adresse für den „Route"-Shortcut |
| `sfhl_field_map_v1` | Eigene Feldbezeichnungen |
| `sfhl_missing_items` | Punkte für „Angaben erfragen“ |
| `sfhl_reminders_v1` | Wiedervorlagen (Case-ID, Uhrzeit) |
| `sfhl_backups_v1` | Automatische Sicherungen |
| `sfhl_team` | Name und Stand der Team-Datei |
| `sfhl_wrap_scope` | Anrede/Signatur nur in E-Mails oder überall |
| `sfhl_rules_enabled` | Zeilen-Markierung ein/aus |
| `sfhl_snip_enabled` | Snippets ein/aus |

**Auto-Update (Tampermonkey):**
```
@downloadURL  https://raw.githubusercontent.com/tJ-ek0/Tampermonkey-Salesforce-tools/main/sfautorefreshhighlights.user.js
@updateURL    https://raw.githubusercontent.com/tJ-ek0/Tampermonkey-Salesforce-tools/main/sfautorefreshhighlights.user.js
```

---

## Lizenz

MIT License — Copyright (c) 2025–2026 Tobias Jurgan

Vollständiger Lizenztext inkl. Datenschutz- und Markenrechtshinweisen: [LICENSE.txt](LICENSE.txt)

> **Hinweis:** „Salesforce" und „Salesforce Lightning" sind eingetragene Marken der Salesforce, Inc.
> Dieses Projekt steht in keiner Verbindung zu Salesforce, Inc.
