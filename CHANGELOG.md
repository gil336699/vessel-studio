# Vessel Studio Changelog

## 1.11.0 2027-01-02

An experiment, Lamplight, and fixes from a QA of the features not tested before: pictures, edge clearance, three systems, growing outside a shape, and roots by touch.

**Experiment: Lamplight** (Grow › Experiments)

- The sheet goes dark, and veins grow only toward your light. Move a real lamp or a phone's torch in front of the camera, or press and hold on the sheet. Put the light out and growth stops.
- The browser asks before the camera is used, its picture stays on your device, and **Use pointer** (**Use finger** on a touch screen) does the same without it. What grows is an ordinary design, one Undo brings back what was there, and nothing else changes if you never open it.

**Fixes**

- **A root added after every attractor is reached says what to do.** It said "it grows a vein of its own", and then nothing grew. Now it says to press Reset, then Grow, and Grow no longer offers to.
- **A finished design says only what works.** With every attractor reached, Grow's tip suggested changing a growth setting or adding a root, and neither did anything.
- **Warnings go when they no longer apply.** A warning about an import or a picture stayed after Undo or the next change, for as long as the page was open.
- **On an iPhone, tapping a number or a menu no longer zooms the page in.**
- **At window widths of 900 to 1,199 px, the counts in the status aren't cut off.**
- **Back always closes what's open.** When one thing opened just as a dialog closed, Back could leave the page instead.
- The File tab no longer promises a layer of joins for interwoven systems, which have none, and an experiment that loads on the second try no longer says it couldn't be loaded.

## 1.10.0 2026-12-30

An experiment, Bite it, and fixes from a QA of the whole app.

**Experiment: Bite it** (Grow › Experiment)

- Be the caterpillar: drag across grown veins to eat them. What's cut off from its root dries out, and what a loop still feeds stays alive. Let go, and the design grows back from what's left.
- Try the same bite on Leaf and on Leaf with loops to see what loops are for. Each bite is one Undo, and the result saves and exports like any design. Nothing else changes if you never open it.

**Fixes**

- **Leaf and Leaf with loops grow the same whatever preset came before.** After Two interwoven they grew in 100 steps instead of 260, which gave a different leaf (6,624 vein points instead of 6,286).
- **Undo of a change of looks keeps the veins grown since.** Showing the attractors while veins grew, then pressing Undo when they had finished, took the veins back to where they were too.
- **Total length, Forks, Vein ends and Widest vein count what's drawn and exported.** With Inlet to outlet on A4, Total length said 6.94 m when the exports hold 3.61 m, as it counted the trimmed dead ends.
- **The sheet always fits between the bars.** When a bar above or below it grew taller, the sheet kept its old size and lost its margin.
- **The browser's Back closes a dialog** instead of leaving the page.
- **On phones:** the quick start no longer covers the view buttons on a phone held sideways, the sheet is larger on small screens, long messages aren't cut short, and every button is at least 44 px tall.
- **Clearer words.** Grows over said slower growth makes smoother main veins; it makes them zigzag more. Tips for Pull down, Grid, Murray exponent, SVG in pixels, DXF line widths and the PNG size limit are corrected too.

## 1.9.0 2026-12-02

Two interwoven fans out from its roots instead of growing a star.

- **Leaf growth works with interwoven systems.** Attractors appear as a front spreading from each system's own roots, reaching the farthest over the steps set, so each tree fans out and branches on the way. Before, every root round the edge sent one straight trunk to the middle of the shape, and the twelve trunks met in a rigid star: from each root the main trunk ran straight for 75 mm on average, now 10 mm.
- **The Two interwoven preset** turns Leaf growth on, over 100 steps, with Keep heading 65 % so the winding veins stay smooth: its main veins turn 7° on average from one segment to the next, and every attractor is reached. It grows in 0.6 s on A4, from 0.4 s.
- **Edge and Row roots keep Leaf growth on** with interwoven systems, as the front grows from every root at once. With one system they still turn it off.
- Other designs grow exactly as in 1.8.0: of the sweep's 693 designs, only the 124 Two interwoven ones changed, none crosses, and every gap between systems holds. A saved Two interwoven project with Leaf growth off grows as before.
- The presets picture and the catalogue are redrawn.

## 1.8.0 2026-12-02

Pull bends veins without zig-zagging them.

- **Pull never turns a vein back from its attractors.** It still bends veins toward its direction, but the part of it that points away from the attractors a vein grows to is left out. Before, a vein growing against the pull had almost nothing left driving it forward, so Wiggle and its other attractors swung it from side to side. Arterial with Pull up 75 % turned 29.7° on average from one segment to the next below its root; now 11.8° (1.8° with no pull), with 22 % fewer vein points. Two interwoven at 75 %: 25.8°, now 9.9°.
- **Full pull still fills the shape.** At Pull 100 %, Arterial grew no veins below its root and left 55 % of its attractors; now it fills the ellipse and leaves 0.1 %. Capillary at Pull 100 % grows in 2.4 s, from 20.8 s.
- Designs without Pull grow exactly as in 1.7.0: of the sweep's 693 designs, only the 81 with Pull on changed. The Tree preset, which pulls up at 35 %, now reaches its last few attractors (4,183 vein points, from 4,186).
- The presets picture and the catalogue are redrawn.

## 1.7.0 2026-12-02

Veins never cross. A sweep of 693 designs, every preset and setting, found crossings in 417 of them; now none, unless Keep veins apart is off.

- **No vein crosses another.** Each new step, each loop join and each join between Join's trees is checked against the veins around it. Before, a vein could grow across another of its own system or across a join: Two interwoven crossed itself in every one of 60 test designs, about 65 times each, loops crossed in 53 of 60 and Inlet to outlet in 58 of 60. Over the whole sweep, 993,169 crossings, now 407, all with Keep veins apart off.
- **Loops still close where veins stop just short,** now at the nearest point a join can reach without crossing a vein.
- **Two interwoven with Keep veins apart off** no longer piles up points. A vein turned away from the other system grew a new point in the same place every step: 128,173 points and 12 s on A4, with an 8 MB SVG. Now 13,414 points in 0.9 s.
- **Two interwoven grows 45 % faster** (413 ms on A4, from 753), as an attractor a vein hides from a step is used up, as one past an edge is. One system grows at the same speed, within 2–8 %.
- Designs that had no crossing grow exactly as in 1.6.0: all 251 one-tree designs of the sweep that had none.
- **A catalogue** of 32 designs from the sweep is in the README and as a PDF with the release.

## 1.6.0 2026-11-29

Cleaner loops, closer to a real leaf's net.

- **Loops close where veins stop just short of each other.** When growth stops, a vein end within the kill distance of another vein, far enough along the tree, joins it, so the loop closes. Before, a vein that set out toward an attractor another vein reached first stopped a hair short, leaving the loop open: 91 such ends in Leaf with loops on A4 and 212 in Capillary, now none.
- **Leave out stubs,** a new switch under Loops, on by default, leaves vein ends of one or two segments out of the view and every export. They were 82 % of Leaf with loops' dead ends and 88 % of Capillary's, the short ticks poking into the loops. Longer free ends stay, as real leaves have freely ending veinlets inside their loops. The view tidies once growth pauses.
- **Leaf with loops grows a thin midrib that keeps its heading,** with smooth main veins rather than thick ones that zig-zag: Keep heading 80 %, Murray exponent 3 and a narrower Max width. Its main veins turned 21.8° on average from one segment to the next; now under 10°.
  - The steadier veins leave a few more attractors where no vein can grow: 20–42 of 4,500 on Gil's test shapes (under 1 %), against 1–13 before. The status counts them, as before.
- Open veins grow exactly as in 1.5.0; only designs with Loops on grow differently.

## 1.5.0 2026-11-25

Two systems that grow together, as Vessel Studio 3D grows them. Before, Vessel Studio grew one system only.

- **Inlet to outlet.** A new preset, and Systems: Two, Join on the Grow tab. An inlet tree grows from one end of the shape and an outlet tree from the other. They share the attractors, each tree's free vein ends pull the other tree, and the two join where they meet, so flow can pass from one to the other, as through a microfluidic chip (the mutual tree attraction of Kinstlinger et al. 2020). On A4, 2,000 attractors grow two trees that join in 52 places in half a second.
  - **Trim dead ends,** on by default, leaves out the vein ends that never met the other tree, so every vein shown and exported carries flow. The view trims once growth pauses.
  - Joins are spaced along the trees, as loops are, so two veins that run side by side don't join like the rungs of a ladder, and the two trees' veins never overlap except where they join.
- **Two interwoven.** A new preset, and Systems: Two or Three, Interweave. Each system has its own attractors and roots, and keeps the Gap (0.63 mm on A4) from the others' veins, edge to edge, along every segment, so systems never touch or cross. A vein that would come too close turns away and tries again, Repel steers veins apart as they grow, and a vein that thickens after passing another system is drawn narrower there. Roots round the edge, taking turns, weave the systems all through the shape.
- **Roots for each system.** The A, B and C buttons above the sheet, or the A, B and C keys, pick which system the next root starts. Default puts each system at its own end of the shape, or of every part of a drawing, so each earring of a pair gets its own inlet and outlet. A new Ends button puts a root at each end for one system too. Base and Centre put one for each system side by side, Row and Edge take turns, and roots placed by hand keep their systems. A system with no root says so.
- **Exports** put each system on its own layer in SVG and DXF (System A, System B and Joins), in its own colour from the Style tab, to cut, plot with a pen each, or hide. A design of one system exports as before.
- **Measurements** show each system's vein points, and the joins and dead ends, or the closest gap between systems.
- **Project files** of two or three systems are version 2; a design of one system is still version 1, so older versions open it. One system grows exactly as in 1.4.0: all 132 fingerprints of attractors and growth runs match, and it is as fast.
- **The presets picture** in the README shows all eight presets.

## 1.4.0 2026-11-19

QA round 3 of 3: the same four reviews (a user test, a developer test, a UI/UX test and real jobs for designers), on 1.3.0.

- **Leaf growth grows each part of a drawing about its own root.** A pair of earrings, the panels of a facade or the letters of a word each grow out from their own first root, as a leaf of its own, and a mirrored pair grows alike. Before, every part grew about the first root in the file, so the second earring's veins swept in from the first one's side in long lines.
- **Undo after dragging Count is one step.** After the slider was let go, the browser's own change event left a hidden choice that the next key applied again: the first Undo seemed to do nothing, and Redo was lost. Arrow keys on Count now apply once they rest, so five presses place the attractors once, as one step.
- **Bow ties and figures of eight import again.** An outline drawn as one path that crosses itself was dropped as having no area, which 1.3.0 broke.
- **Roots follow the shape.**
  - Roots placed with Default, Base, Centre, Row or Edge are placed again the same way when the sheet, margin or edge clearance changes. A margin taken up and back puts the root back at the leaf's base; it stayed where it had been pushed. Every letter of a word keeps a root at any clearance; roots jumped to other letters.
  - Roots placed by hand move in only as far as needed, each within its own part, and a preset keeps them.
  - Row and Edge root every part of a drawing; Row missed parts. Edge roots a drawing of very many parts as the others do, its 500 largest.
- **Touch works as documented.** Tapping a greyed-out control shows why beside it: the finger lifting hid it at once. Pressing and holding a root after growth opens the question and leaves it open: on a tablet, the lift closed it.
- **Importing is faster and says more.**
  - 5,000 small letters with holes import in 1.2 s (8.6 s in 1.3.0), and 10,000 in 1.9 s (32 s).
  - Only the two edges of one compound path are read as an outlined stroke: a panel drawn in a frame's opening with an even gap round it stays a panel. It vanished.
  - A frame with several openings gets the frame note, and a frame round other shapes, as a badge's ring round its letters, gets one of its own.
  - A drawing larger than the 3 m sheet says how much it was scaled and how much to enlarge the exports for full size, and a sheet size typed past a limit says so; both were silent.
  - A file whose art lies wholly off its page says so; it imported as nothing. Parts too thin for a root at the segment length are counted, with what to do.
  - preserveAspectRatio's alignments and slice, percentages, SVG 2 symbols, nested pages with no size and switches by language are read as Chrome draws them, in 14 test cases.
  - Read at 72 points per inch keeps the sheet limits, the import's notes and your units.
- **Older projects** whose art ran past the page have their attractors placed again on the sheet or, once grown, those off it set aside, and the status says so.
- **Fixes**
  - Moving or removing a root, and Reset, ask first after growth even when the design is saved.
  - Space grows on a slider nudged with the arrow keys.
  - Widest vein reads the widest vein drawn; with a root that forks at once it gave the root's own width, 17–25 % too wide.
  - The count of attractors waiting for the growing leaf shows after opening, reloading and Undo.
  - A growth worker that can't load leaves the app usable, saying why; it could hang at "Stopping…".
  - Row or Edge with Leaf growth on is one Undo step.
  - On a phone the quick start sits below the sheet, and it closes on the first Grow.
  - The Placement label is no longer grey, the finished Grow looks unavailable in forced colours, slider rails and off switches are darker, the attractors waiting can wrap, compact buttons are 40 px on touch, and every tooltip is one sentence.
  - A sheet change that leaves a preset's lengths far off the new size says so; README's workflow now picks the sheet before the preset.
  - Art trimmed along the right or bottom of the sheet is a hole when growing outside the shape.
- **A correction to 1.3.0:** its commit said growth was identical to 1.2.0's. For imported drawings of several parts with Leaf, Leaf with loops and Tree, the default roots had moved, so those grew differently.

## 1.3.0 2026-11-19

QA round 2 of 3: the same four reviews, on 1.2.0, checking round 1's fixes and looking for what it missed.

- **Every part grows with every preset.** Arterial, Neural and Capillary start veins at the centre of each part of a word or logo; they gave the whole drawing one root, so most letters didn't grow. Base and Centre do the same, a drawing of up to 500 parts gets a root in each (it was 48), and a stalled design in parts says how to root the rest.
- **Sheet presets keep roots in place.** A new sheet size moved an imported drawing's roots differently from its outline, leaving letters without one.
- **Art past the page is trimmed to the sheet,** as for a bleed; veins grew off the sheet.
- **Files with no size** can be read again at Illustrator's 72 points per inch with one click on the Shape tab.
- **Grown veins are safe from a stray touch or drag.** Moving or removing a root after growth asks first, like Reset.
- **A preset keeps Picture placement,** and choosing a row or ring of roots turns Leaf growth off, saying why, so every root grows.
- **Measurements show the widest vein,** as Max width only caps it.
- **Fixes**
  - A root clicked near a corner stays by the corner; it could jump to the middle of an edge.
  - A restarted growth worker carries on from the veins shown; it could freeze.
  - Space after closing a dialog, or after clicking a switch's label, grows instead of pressing the control again.
  - On a touch screen, tapping a greyed-out control shows why beside it, as the status line can be off a phone's screen.
  - Long warnings keep their advice, the status isn't read out many times a second while growing, and several labels, contrasts and touch targets are better.
  - SVG symbols, nested pages and switches draw as in a browser, and a file of copies of copies is refused before it fills memory.
  - Dragging the Count slider places attractors once, when let go, and the shape is rebuilt only when it changes.

## 1.2.0 2026-11-19

The first of three QA rounds: a user test, a developer test, a UI/UX test and real jobs for designers, with every problem they found fixed.

- **Text, logos and maps grow everywhere.** Each separate part of an imported shape gets a root at its base, and so does each piece of space left round a shape grown outside it. Before, only one letter of a word grew, and some words and logos got no root at all.
- **More Illustrator files open at real size.**
  - Files from Export As are read at 72 pt per inch. They were read at 96, so they came in at 75 % of their size.
  - Files saved with Preserve Illustrator Editing Capabilities open. They were refused.
  - Copies made with `<use>` and symbols, shape sizes with units, and drawings with no size that reach above or left of the origin are read.
  - Live type and clipping masks are mentioned, with what to do.
- **Imported outlines keep their proportions** when you type a sheet size. They were stretched.
- **Faster.**
  - Edge placement and the Tree preset place attractors 4–8 times faster.
  - Settings that place attractors again do it once, not twice.
  - A Loops step with a long kill distance and short segments takes about a tenth of a second. It used to take minutes.
- **Exports keep their promises at sharp turns.** Where a smoothed curve would swing out of the shape or inside the edge clearance, as at a loop join, that piece is drawn straight.
- **Easier to use.**
  - A long status message wraps instead of pushing the dock off the window.
  - Warning text is easier to read, and dark-mode panels stay readable over the sheet.
  - Space grows even after you click a control.
  - Reset asks first.
  - On a touch screen, press and hold a root to remove it, and tap a greyed-out control to see why.
  - Count has a number box, the Feel section folds away, and tooltips are shorter.
- **Smaller fixes.**
  - An outline that crosses itself, like a bow tie, gets its attractors.
  - The stop message no longer blames an attraction limit that's off.
  - A pixel sheet keeps its pixels when its pixels per inch change.
  - The status says when a smaller sheet caps the margin or the edge clearance.
  - A stopped growth worker starts again by itself.

## 1.1.0 2026-11-18

- **Edge clearance.** A new setting on the Shape tab keeps veins a set distance inside the shape's edges and holes, in mm, in or pt. Every vein, loop join, attractor and root keeps it, so vein centre lines stay that far from a drawn outline or a cut line; for a clear gap, use more than half the widest vein near the edge. Before, veins grew right up to the outline, as close as 0.002 mm. It's measured along each whole segment, so a vein can't cut close past a corner.
- It's 0 by default, so new designs and saved projects grow exactly as in 1.0.0.
- The note for an outline drawn as outlined strokes points to it.

## 1.0.0 2026-11-18

The first version. It rebuilds Gil's four older space colonization pages as one app.

- **Grow veins inside any shape.**
  - Attractors fill a leaf, an ellipse, a rectangle, a ring, a tree, or an outline imported from Illustrator, and veins grow toward them from the roots.
  - Holes are obstacles the veins go round.
  - Six presets: Leaf, Leaf with loops, Tree, Arterial, Neural and Capillary. The last three are BioVessel Pro's. A preset keeps an imported shape: it sets how veins grow and look.
- **Outlined strokes read as lines.** In an outline saved with Outline Stroke, each line is drawn twice, a stroke's width apart. Read as filled shapes, that left veins only a 1 mm band. Each band is now read as the line it was, so veins fill the shape up to the drawn lines, and the status says so.
- **Imported outlines scale with the sheet** and keep their holes. A changed file imported under the same name is a new shape.
- **Open or closed veins.** With Loops on, veins from several sides meet at an attractor and really join there, so loops are closed paths in the SVG and DXF, not near misses.
- **Leaf growth.** The outline grows from the first root and attractors join in as it reaches them, so main veins form first.
- **Murray widths at real size.** Veins thicken toward the roots by Murray's law, from a tip width in mm, in or pt, with the exponent from 1.5 to 4. Even width suits pen plotters.
- **Real-size exports that hold what's shown.** SVG with a layer per part and one path per vein, DXF R12 for Fusion and CAM, and PNG that places at real size.
- **Repeatable and resumable.** A pattern number gives the same attractors and wiggle every time. A saved project carries on growing exactly where it stopped. Undo covers every change and every growth run.
- **What the old pages got wrong, fixed:**
  - Vessel Lab stopped after one step, deleting 1,486 of 1,500 attractors.
  - Its SVG had no veins in it.
  - Basic's SVG was white on nothing.
  - No page had units, a seed, saving or undo.
