# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Dodatek do Firefoksa (WebExtension, Manifest V3) sterujący odtwarzaniem na `https://playnow.pl/*`. Czysty JavaScript bez zależności npm i bez bundlera. Maven służy tylko do uruchamiania testów i pakowania ZIP-a.

## Polecenia

```sh
mvn clean verify                     # testy + target/extension + ZIP w target/
mvn package -DskipTests              # samo pakowanie
npm test                             # same testy (node --test, Node 18+), bez Mavena
node --test src/test/js/core.test.cjs                                # jeden plik
node --test --test-name-pattern="pauz" src/test/js/core.test.cjs     # jeden test po nazwie
```

Gdy Mavena uruchamia środowisko bez Node w PATH: `-Dnode.executable=/pełna/ścieżka/do/node`. Lintera nie ma.

Test ręczny: `about:debugging#/runtime/this-firefox` → „Wczytaj tymczasowy dodatek…” → `target/extension/manifest.json` (po `mvn package`), potem odświeżyć kartę PLAY NOW.

## Architektura

- `core.js`: logika bez DOM strony i bez API `browser` (`pickVideo`, `seek`, prędkości). W przeglądarce wystawia `globalThis.PlayNowControls`, w Node `module.exports`; tylko dzięki temu jest testowalny. Manifest musi ładować go przed `content.js`.
- `content.js`: trzy wejścia (wiadomości z popupu, skróty Alt+Shift, pasek nad wideo) schodzą się w `perform({ action: 'seek' | 'toggle' | 'speed' | 'status', … })`. Nowe polecenie dodaje się tam, a nie w poszczególnych wejściach.
- `popup.js`: nie dotyka wideo; wysyła `{ type: 'PLAYNOW_CONTROL', action, … }` do ramki 0 aktywnej karty i pokazuje zwrócone `{ ok, text }`.

`content.js` i `popup.js` nie mają testów automatycznych, więc ich zmiany wymagają sprawdzenia w Firefoksie, także na pełnym ekranie.

Nieoczywiste zachowania, które trzeba zachować:

- Firefox traktuje `host_permissions` w MV3 jako opcjonalne. Bez zgody `content.js` startuje dopiero po kliknięciu ikony, dlatego panel sprawdza `permissions.contains` i proponuje `permissions.request`.
- PLAY NOW zgłasza `duration` jako `Infinity` lub `Number.MAX_VALUE`, dlatego skoki są względne i ograniczane przez `video.seekable` (z przeskakiwaniem przerw między zakresami), a interfejs nie ma suwaka z procentami.
- Elementy wstawiane w stronę są w zamkniętym shadow DOM, a `mount()` przenosi je do `document.fullscreenElement`; inaczej nie byłyby widoczne na pełnym ekranie.
- Zdarzenia wskaźnika na pasku mają `stopPropagation`, żeby nie docierały do odtwarzacza pod spodem.

Założenia prywatności opisane w README: jedyny host to `playnow.pl`, brak skryptu w tle, zapisu danych i połączeń sieciowych (CSP popupu ma `connect-src 'none'`). Dodanie uprawnienia lub hosta łamie te deklaracje.

## Wersje i wydania

Wersja występuje w `pom.xml`, `package.json`, `src/main/extension/manifest.json` oraz w `README.md`. `version.test.cjs` pilnuje zgodności trzech pierwszych; README trzeba zmienić ręcznie (numer na początku i nazwa ZIP-a).

- `develop`: `X.Y.Z-SNAPSHOT` w `pom.xml` i `package.json`, samo `X.Y.Z` w manifeście (Firefox przyjmuje tylko liczby).
- Wydanie: gałąź `release/X.Y.Z` usuwa `-SNAPSHOT`, PR do `main`. Potem gałąź `chore/<następna>-snapshot` podnosi wersję na `develop`.
- Każdy push do `main` uruchamia `.github/workflows/release.yml`: testy → `scripts/prepare-release.cjs` (sprawdza w API AMO, czy wersja istnieje; odrzuca `-SNAPSHOT`) → podpis w AMO (kanał `unlisted`) → GitHub Release z ZIP-em, XPI i `updates.json`.
- Numeru wysłanego do AMO nie da się użyć ponownie. Po nieudanym podpisie nie ponawiać zadania, tylko dokończyć wydanie ręcznie według README.
- Zainstalowane kopie aktualizują się przez `gecko.update_url` → `updates.json` z najnowszego wydania. Zmiana nazwy repozytorium, ID dodatku lub nazw plików wydania psuje aktualizacje. Nazwy plików są powtórzone w workflow i w `scripts/release-info.cjs`.
- Workflow pakuje ZIP poleceniem `zip` wprost z `src/main/extension`, a nie Mavenem, więc przetwarzanie dodane tylko w `pom.xml` nie trafi do wydania.

## Konwencje

Teksty interfejsu, komunikaty błędów, README i commity są po polsku; komentarze w kodzie po angielsku. Gałęzie funkcji: `feature/ISSUE-<nr>-<opis>`, commity z prefiksem `ISSUE-<nr>:`.
