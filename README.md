# slide-editor

Presentations with LaTeX formulas, cited sources and pictures, in one HTML file. Nothing is sent to a server. Only the search for sources asks Crossref and DataCite.

## Start

Open `index.html` from a web address, for example GitHub Pages. On an iPad use Share > Add to Home Screen. After the first visit it works offline. A double-click on the file also works on a computer.

## What it does

- **Text**: Markdown in the slide syntax of Quarto. `##` starts a slide, `#` a section. The slide appears next to the text at once. Simple Beamer files (`.tex`) open too.
- **Formulas**: LaTeX between `$` or `$$`, own commands with `\newcommand`, suggestions after a backslash, and a formula window with templates. TikZ and LaTeX packages do not work.
- **Sources**: one library for all presentations. Add by DOI, title search, BibTeX, RIS or CSL JSON (Zotero). Cite with `[@key]` or `\cite{key}`. APA or IEEE, short source at the foot of the slide, list of references at the end.
- **Pictures**: drop, paste or choose. Tap a picture on the slide to drag, resize or crop it, or to show it on the whole slide or one half. Each picture keeps its credit. A slide with all credits can be added. Photos are scaled to 2560 px and lose their GPS position.
- **Presenting**: arrow keys or swipe, O overview, S speaker view, F full screen, B black. A tap on a picture enlarges it.
- **Files**: project (`.zip` with `slides.qmd`, `refs.bib` and the pictures, which Quarto can render), web page (one offline HTML file), PDF.

Everything is stored in this browser only. Save important presentations as a project.

## Development

`index.html` is built from `src/`: `npm install && npm run build`. Tests: `python3 tests/test.py` (Playwright and Chrome). `src/engine.js` is also in the R IDE, between "Slide engine start" and "Slide engine end".

Includes KaTeX, marked and CodeMirror (MIT), Hanken Grotesk, Source Serif 4 and the KaTeX fonts (SIL Open Font License).
