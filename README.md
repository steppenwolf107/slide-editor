# slide-editor

A presentation editor in one HTML file. Pick a theme and a layout, click on the slide and type. Nothing is sent to a server.

## Start

Open `index.html` from a web address, for example GitHub Pages. On an iPad use Share > Add to Home Screen. After the first visit it works offline. A double-click on the file also works on a computer.

## What it does

- **Tabs**: Start, Insert, Slide, Design and View, each with its own tools below. Selecting something on the slide opens Start, letting go returns to the tab from before. A second click on the open tab hides the tools.
- **Slides**: 17 layouts, such as title, text, columns, comparison, picture left or right, whole-slide picture, picture wall, quote and big number. Changing the layout keeps the content.
- **Themes**: 10 themes. Accent colour and fonts can be changed for the whole presentation, the background for each slide.
- **On the slide**: text, pictures, shapes, lines and tables. Click to write, drag to move, pull the handles to resize. Things snap to the edges and centres of others. Pictures can be cropped with a double-click.
- **Presenting**: speaker view with notes and time (S), overview (O), full screen (F), black screen (B), transitions, and content that appears on click.
- **Files**: PowerPoint, PDF, a web page that works offline, and a project file (`.zip`) that opens here again. PowerPoint files use standard fonts, since the fonts of the themes are not on every computer. PowerPoint files cannot be opened here.

Everything is stored in this browser only. Save important presentations as a project. Photos are scaled to 2560 px and lose their GPS position.

## Development

`index.html` is built from `src/`: `npm install && npm run build`. `src/model.js` holds the themes and layouts. Tests: `python3 tests/test.py` (Playwright and Chrome).

Includes PptxGenJS (MIT) and the fonts Hanken Grotesk, Source Serif 4, Outfit, Nunito and Barlow Condensed (SIL Open Font License). All licence texts and the privacy note are in `licences.txt`.
