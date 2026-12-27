# An Pham's portfolio

## Put it online with GitHub Pages

1. On github.com, make a new public repository named `portfolio`.
2. Choose "uploading an existing file", drag in everything that is inside this folder, and press "Commit changes".
3. Open Settings, then Pages. Under Branch, choose `main` and `/ (root)`, and press Save.
4. After a minute or two the site is at `https://<your GitHub name>.github.io/portfolio/`.

Opening `index.html` by double-clicking it shows the page without its 3D views, because browsers block them for local files. To try it on your own computer, run `python3 -m http.server` in this folder and open `http://localhost:8000`.

## Change something

- All the text is in `index.html`.
- Colors and spacing are at the top of `style.css`.
- To replace the résumé, save the new one over `files/An-Pham-Resume.pdf`.
- `js/projects.js` holds the hands-on part of each project page, and `js/chip.js` draws the layouts.

## How the 3D layouts work

The files in `data/` are made from the finished GDS files. Every wire, via and transistor is a rectangle with a layer, and the height of each layer comes from the published SkyWater 130 nm and FreePDK45 stacks. The page draws those rectangles as boxes with WebGL. It uses no libraries.

## How the lights know which flip-flop is which

A layout file does not name the Game of Life cells, so they were worked out from the wiring:

1. Following the metal and vias in the GDS file shows which gates connect to which.
2. Two cells are neighbors when each one's flip-flop feeds the other one's logic. That gives 900 cells with eight neighbors, 120 with five and 4 with three, which is exactly a 32 by 32 board.
3. The four cells with three neighbors are the corners. Counting steps outward from them gives every cell a row and a column, but the board could still be turned or mirrored.
4. The board is loaded in packets of 64 bits, and the cells of one packet share a control signal. Only one of the eight ways to turn the board puts the right cells together, so that is the right way up.

The GCD registers were matched by their logic. Bit 5 of a subtraction depends on bits 0 to 5, bit 6 on bits 0 to 6, and so on, so counting the inputs behind each flip-flop gives its position.

## Fonts

Be Vietnam Pro and JetBrains Mono, both under the SIL Open Font License (the license files are in `fonts/`).
