# An Pham, digital VLSI portfolio

**Live site: https://anxpham.github.io/portfolio/**

![An Pham, Digital VLSI](img/an-pham-card.jpg)

I’m an Electrical and Computer Engineering senior at the University of Washington, Seattle, specializing in digital VLSI and computer architecture. My interests span RTL design, verification, and physical implementation, from SystemVerilog to GDSII.

This repository is my website. You can turn the real layouts around in 3D, look at them straight from the top like in a layout tool or under a lamp like a finished chip, zoom from a whole chip down to one transistor, try each design in the browser, and play a game that runs on an FPGA.

## Projects

| Project | Built | What it is | Results |
|---|---|---|---|
| [Game of Life accelerator](https://anxpham.github.io/portfolio/game-of-life.html) | November to December 2026 | 1,024 cells that update on every clock tick, RTL to GDSII in SkyWater 130 nm | 100 MHz, +0.074 ns setup slack, DRC and LVS clean, 336 of 336 tests passed |
| [45 nm register file](https://anxpham.github.io/portfolio/register-file.html) | November to December 2026 | 13 words of 16 bits, two read ports and one write port, full-custom layout in FreePDK45 with Cadence Virtuoso | 1 GHz in post-layout simulation, 11,368 transistors, DRC and LVS clean |
| [GCD accelerator](https://anxpham.github.io/portfolio/gcd-accelerator.html) | October to November 2026 | 32-bit greatest common divisor unit behind an on-chip router and an 8-bit link, RTL to GDSII in SkyWater 130 nm | about 23 times the estimated throughput of a RISC-V core in 1.6% of its area, +0.066 ns setup slack, LEC, DRC and LVS clean |
| [Pipelined processor](https://anxpham.github.io/portfolio/pipelined-cpu.html) | March to June 2026 | Five-stage 64-bit ARM-style processor in SystemVerilog, with forwarding and branch flush | 9 of 9 test programs correct, 1.19 cycles per instruction when sorting |
| [Clock generator](https://anxpham.github.io/portfolio/clock-generator.html) | October to November 2026 | Tunable ring oscillator, gates to GDSII in SkyWater 130 nm | 256 settings, 4.479 ns to 294.4 ns |
| [FPGA rhythm game](https://anxpham.github.io/portfolio/rhythm-game.html) | March 2026 | A four-lane rhythm game built as a circuit in SystemVerilog, with no processor, on a DE1-SoC board | 306 flip-flops, under 1% of a Cyclone V, 112.8 MHz for a 50 MHz goal |
| [Plant monitor](https://anxpham.github.io/portfolio/plant-monitor.html) | November to December 2026 | ESP32-S3 with FreeRTOS that watches a fern’s water, temperature and humidity. I built the circuit and fixed the sensors, my partner designed the tasks and the phone app | Water read 50 times a second, measured on an oscilloscope |
| [Five-transistor amplifier](https://anxpham.github.io/portfolio/amplifier.html) | May to June 2026 | Analog amplifier in 45 nm | 20.2 dB of gain, 612 MHz gain-bandwidth product |

## How the site works

- Plain HTML, CSS and JavaScript. No framework, no libraries and no build step.
- Every project is a page of its own, so a browser gives its memory back when you leave it. `js/app.js` starts what each page needs. Older links such as `#game-of-life` lead to the new pages.
- The layouts are the finished GDS files, packed into small compressed files in `data/`. `js/chip.js` unpacks them and draws every wire and transistor with WebGL 2.
- “Realistic look” works out how the wires would reflect a lamp. Lines this fine and this evenly spaced split light into its colors, like the back of a CD, so the rainbow follows the spacing and direction of the wires in the layout. It is a drawing, not a photo: the chips were not manufactured.
- `js/home.js` is the opening zoom. Each metal layer is cut open around the next stop, a little less than the one above it, so the cut edges stand like steps. `js/spark.js` draws the wire beside the text, with a stop for each step. `js/edges.js` darkens everything around the circuits in question and lets light rise from their edges. `js/rays.js` makes that light out of fine rays that slowly change, in a small shader of its own.
- `js/point.js` is the pointer of the tours: it dims everything but one part, draws a line around it on the layout and names it.
- `js/rtl.js` draws the processor's datapath and lights it with signal values recorded from a simulation of the design.
- `js/live.js` runs the Game of Life, the GCD steps, the register file and the ring oscillator in the browser.
- `js/rhythm-core.js` is the rhythm game, clock cycle for clock cycle. Six scripted games gave the same result in the Verilog and in the browser, over 4 billion cycles. `js/rhythm.js` draws it.
- `js/fpga.js` shows that game inside the FPGA. Every cell is at the place Quartus gave it, taken from the netlist of the finished build, and each light follows its own flip-flop. One color stands for one part of the game. The cables show which parts really feed each other, and their routes are drawn by hand.
- `js/plant-core.js` follows the plant monitor's firmware: its periods, filter, scale and alarm. `js/plant.js` draws it.
- If a browser has no WebGL 2, still pictures take the place of the 3D views.

### How the lights find their flip-flops

A layout file does not name the Game of Life cells, so they were worked out from the wiring.

1. Following the metal and vias in the GDS file shows which gates connect to which.
2. Two cells are neighbors when each one's flip-flop feeds the other one's logic. That gives 900 cells with eight neighbors, 120 with five and 4 with three, which is exactly a 32 by 32 board.
3. The four cells with three neighbors are the corners. Counting steps outward from them gives every cell a row and a column, but the board could still be turned or mirrored.
4. The board is loaded in packets of 64 bits, and the cells of one packet share a control signal. Only one of the eight ways to turn the board puts the right cells together, so that is the right way up.

## Run it on your computer

```
git clone https://github.com/anxpham/portfolio.git
cd portfolio
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Files

| Path | Contents |
|---|---|
| `index.html` | The front page |
| `about.html` | The About page. Its Skills and Education are also in `index.html`, so change both |
| `game-of-life.html` and seven more | One page for each project |
| `style.css` | How all pages look |
| `js/` | 3D view, live demos and charts |
| `data/` | Packed layouts, simulation values and measured periods |
| `img/`, `fonts/` | Pictures and fonts |
| `files/` | My resume |

## Credits

The Game of Life chip, the register file, the amplifier and the plant monitor are team projects. The diagrams on the project pages show which blocks are mine. The link, the router and the clock divider come from the open-source [BaseJump STL](https://github.com/bespoke-silicon-group/basejump_stl). The fonts are Be Vietnam Pro, JetBrains Mono and Tinos, all under the SIL Open Font License (see `fonts/`).

## Contact

apham153@uw.edu, [LinkedIn](https://www.linkedin.com/in/apham153/), [resume](https://anxpham.github.io/portfolio/files/An-Pham-Resume.pdf)
