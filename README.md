# Stimmungsbarometer - Windows 95 Edition

Eine Web-App im nostalgischen Windows 95 Design, die als Stimmungsbarometer fungiert und auf Umgebungslautstärke reagiert.

## Features

- **Windows 95 Design**: Authentisches Retro-Design mit klassischen Fenstern, Taskbar und Buttons
- **Lautstärkemessung**: Echtzeitmessung der Umgebungslautstärke über das Mikrofon
- **Stimmungsanzeige**: Visuelle Darstellung der "Stimmung" basierend auf der Lautstärke
- **Kalibrierung**: Möglichkeit zur Kalibrierung der Grundgeräuschkulisse
- **Einstellungen**: Anpassbare Empfindlichkeit und Schwellenwerte
- **Responsive Design**: Funktioniert auch auf mobilen Geräten

## Stimmungsstufen

Die App zeigt verschiedene Stimmungen basierend auf der Lautstärke:

- **Ruhig** (grau): < 30% Lautstärke
- **Normal** (gelb): 30-60% Lautstärke  
- **Fröhlich** (grün): 60-80% Lautstärke
- **Aufgeregt** (rot, pulsierend): 80-90% Lautstärke
- **Laut!** (rot, wütend): > 90% Lautstärke

## Installation

1. Lade alle Dateien herunter (`index.html`, `style.css`, `script.js`)
2. Öffne `index.html` in einem modernen Webbrowser
3. Erlaube den Mikrofonzugriff wenn prompted

## Verwendung

1. **Start Messung**: Klicke auf "Start Messung" um die Lautstärkemessung zu beginnen
2. **Mikrofonzugriff**: Erlaube den Zugriff auf dein Mikrofon im Browser
3. **Beobachten**: Die App zeigt nun die aktuelle Lautstärke und die entsprechende Stimmung
4. **Kalibrieren**: Klicke auf "Kalibrieren" um die Grundgeräuschkulisse auszugleichen
5. **Einstellungen**: Über den Start-Button kannst du Empfindlichkeit und Schwellenwerte anpassen

## Technische Details

### Browser-Kompatibilität
- Chrome/Chromium (empfohlen)
- Firefox
- Edge
- Safari (mit Einschränkungen)

### Benötigte APIs
- Web Audio API (für Lautstärkemessung)
- MediaDevices API (für Mikrofonzugriff)
- Canvas/CSS3 (für Animationen)

### Dateistruktur
```
stimmungsbarometer/
├── index.html          # Haupt-HTML-Datei
├── style.css          # Windows 95 Styling
├── script.js          # Hauptlogik und Audio-Verarbeitung
└── README.md          # Diese Datei
```

## Einstellungen

Über den "Start" Button in der Taskbar öffnet sich das Einstellungsfenster:

- **Empfindlichkeit**: Skalierung der Lautstärkemessung (1-10)
- **Update-Intervall**: Wie oft die Messung aktualisiert wird (50-1000ms)
- **Stimmungs-Schwellenwerte**: Anpassbare Grenzwerte für die Stimmungsstufen

## Troubleshooting

**Mikrofon wird nicht erkannt:**
- Überprüfe ob dein Mikrofon funktioniert
- Erlaube den Mikrofonzugriff im Browser
- Verwende einen HTTPS-Server für lokale Tests

**Keine Audio-Ausgabe:**
- Stelle sicher dass dein Browser die Web Audio API unterstützt
- Probiere einen anderen Browser

**Fenster lassen sich nicht verschieben:**
- Klicke und halte die Titelleiste eines Fensters
- Ziehe das Fenster an die gewünschte Position

## Lizenz

Dieses Projekt ist Open Source und darf frei verwendet und modifiziert werden.

## Spaßfaktor

Genieße die nostalgische Windows 95 Ästhetik während du die "Stimmung" deines Raumes überwachst! Perfekt für Meetings, Parties oder einfach nur um zu sehen wie laut es wirklich ist.
