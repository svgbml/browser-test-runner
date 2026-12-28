# Browsertest

Laat zien welke van je tools nooit in Firefox, Safari of op telefoonformaat zijn geprobeerd, en test ze daar vanzelf. De test draait elke nacht op GitHub.

*English: finds which of your tools were never tried in Firefox, Safari's engine or at phone size, and tests them there every night on GitHub. The page has an English button; `node check.js --help` lists the options.*

![Het overzicht met een verzonnen voorbeeld: per tool vijf browsers met een vinkje, waarschuwing of kruis](docs/overview.png)

<!-- screenshots:start -->
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/overview-dark.png"><img src="docs/screenshots/overview.png" alt="Het overzicht met een verzonnen voorbeeld: per tool vijf browsers met een vinkje, waarschuwing of kruis" width="1200"></picture>
<!-- screenshots:end -->

## Gebruiken

1. Download `Browser-Test-Runner.html` bij [Releases](../../releases/latest).
2. Dubbelklik op het bestand. Het opent in je browser en haalt de laatste resultaten op.
3. Klik op een tool om te zien wat er misging, op welk scherm, en hoe het eruitzag.

Direct opnieuw testen kan bij *Actions → Test tools → Run workflow*.

## Wat er wordt getest

Elke tool uit de [portal](https://svgbml.github.io/) die in een browser werkt, in vijf combinaties:

| Kolom | Wat het is |
| --- | --- |
| Chromium | de basis van Chrome en Edge |
| Firefox | Firefox |
| Safari-engine | WebKit, de engine van Safari, op Linux |
| Android-formaat | Chromium met het scherm en het tikken van een Pixel 7 |
| iPhone-formaat | WebKit met het scherm en het tikken van een iPhone 15 |

Per combinatie:

- Opent de tool, zonder fouten in het programma?
- Werken de knoppen naar de schermen uit `screenshots.json`, met een echte klik of tik?
- Staan dezelfde knoppen en koppen er als in Chromium?
- Worden de tekeningen getekend, en lijken ze op die in Chromium?
- Past de pagina op het scherm?
- Onthoudt de browser de taalkeuze?

Een gat is een combinatie waarin deze versie nog niet is getest. Alleen die gaten worden getest, dus een tool die niet verandert, komt niet elke nacht terug. Ernaast staat wat de README van de tool er zelf over zegt.

## Waar je op moet letten

- WebKit op Linux is niet hetzelfde als Safari. [Playwright](https://playwright.dev/docs/browsers#webkit) raadt voor de kleinste verschillen een Mac aan.
- De telefoons zijn nagebootst. Een echte telefoon is trager en heeft een eigen toetsenbord.
- Eigen bestanden openen, opslaan, printen en bijwerken worden niet getest.
- Een vinkje betekent dat deze tests niets vonden, niet dat alles werkt.
- Tools zonder `screenshots.json` worden alleen op het beginscherm getest.

## Op je eigen computer

Met [Node.js](https://nodejs.org/) 22 of nieuwer test je ook een project dat nog niet op GitHub staat:

```
npm ci
npx playwright install chromium firefox webkit
node check.js ../mijn-project
node check.js ../mijn-project --out resultaat.json          # open dit bestand op de pagina
node check.js --portal https://svgbml.github.io/tools.json --gaps   # alleen de gaten, zonder te testen
```

Een bestand van je eigen computer krijgt tijdens de test geen internet.

## Internet en updates

De pagina haalt resultaten en schermafbeeldingen op bij raw.githubusercontent.com en kijkt daar hoogstens één keer per dag of er een nieuwe versie is; dat laatste kan uit bij *Uitleg*. Met *Bijwerken* vervangt het programma zichzelf in Chrome en Edge. In andere browsers download je zo het nieuwe bestand.

## Voor ontwikkelaars

JavaScript, omdat [Playwright](https://playwright.dev/) daarmee alle drie de browserengines bestuurt en de pagina dezelfde taal gebruikt. `check.js` test, `page-tests.js` draait in de pagina die getest wordt, `readme.js` leest de README's en `app.js` is de resultatenpagina. Tools zonder eigen schermen staan in `views.json`. De bestanden die met `kit` beginnen komen uit [tool-starter](https://github.com/svgbml/tool-starter).

```
node --test       # tests, ook met een pagina die elke fout één keer bevat
node build.js     # maakt dist/Browser-Test-Runner.html
node look.js      # maakt schermafbeeldingen van de resultatenpagina
```

Verander je een test, verhoog dan `TESTS` in `check.js`: daarna wordt alles opnieuw getest. Nieuwe versie uitbrengen: verhoog `version` in `tool.js`, schrijf in `notes.md` wat er nieuw is en start bij *Actions* de workflow *Release*.
