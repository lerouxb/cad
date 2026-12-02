# cad

A browser-based parametric modeller. Sketch a part, turn it into a solid, and use the drawings in its timeline to change how it was made.

**[Open cad in your browser](https://lerouxb.co/cad/)**

I wanted a CAD app I could forget about for a few weeks. When I came back to Autodesk Fusion to make a part, I’d often spend the first stretch of the evening waiting for it to start or update. Sometimes a tool I wanted was disabled until I did. Having to think about the internet connection felt particularly odd when the thing I was designing was sitting on my desk.

![Cathedral radio in the model workspace. Eight drawings across the timeline show the arched cabinet, stepped plinth, five grille openings and twin tuning knobs.](docs/images/cathedral-radio.png)

*Cathedral radio.* Follow the drawings along the bottom from the first arch to the two tuning knobs. You can open it yourself from **Example → Cathedral radio**.

The bit of Fusion I missed whenever I tried something else was the timeline. I could open an old part, walk back through the decisions I’d made and find the one I wanted to change. I use a fairly small slice of CAD. What would it be like to build a modeller around that one good idea?

## Walk back two steps

Open **Example → Mitre bishop** and click **Turn the bishop** in the timeline. The notch disappears. The two steps that make it are still there, dimmed. Click the empty timeline background to return to the finished part.

| Turn the bishop | Slit the mitre |
| --- | --- |
| ![The second step is selected. Revolving one profile has formed the foot, collar and whole crown.](docs/images/mitre-bishop-turned.png) | ![The same chess piece at the same camera angle after the diagonal cut through its crown.](docs/images/mitre-bishop.png) |

## Draw one wing

I kept giving FreeCAD another go and never quite settled into it. SolveSpace came much closer to how I wanted CAD to *look*. I love how little there is on screen. I still found it harder to learn than Fusion, and I kept running into things I wanted to make that were a stretch for it.

![A pierced winding key in the night-mode sketch editor. The original wing and its reflected partner meet at a marked vertical axis.](docs/images/butterfly-winding-key.png)

In **Butterfly winding key**, open **Mirrored key wings** and drag a point on the source wing. Its partner follows. The little mark on the centreline is where you edit the mirror.

Finding SolveSpace’s constraint solver and the Open CASCADE solid kernel made building my own CAD app seem plausible. LLMs helped me get far enough to try it. Since then, the bit I’ve enjoyed most has been playing designer. Even the pencil arrow between two steps has a job. Hover over it and the place to insert the thing you forgot is right there.

## Fit a case around a real board

For the Wristle enclosure I brought the populated board in from KiCad as a STEP file. I want the lid to clear the electronics and the board to sit on its four standoffs. That’s the kind of question I open CAD to answer.

![The populated Wristle PCB seated in its case. The fit check reports 152 solids, 151 clear, zero overlapping and one touching.](docs/images/wristle-enclosure-fit.png)

Open **Example → Geometry studies → Wristle enclosure fit**, then **View options → Inspect → Fit check**. Check **Case** first. The one touching solid is the board itself, resting on the posts. Switch the target to **Lid** and all 152 solids clear.

## Run it locally

From the checkout, use the Node version in `.nvmrc` and start the app.

```sh
nvm use
npm install
npm run dev
```

Open the local address printed in the terminal. Your work saves in this browser. Use the document menu to download an editable `.cad` copy, or export the solid as STEP or STL.

[How it works](docs/ARCHITECTURE.md) · [Project plan](docs/PLAN.md) · [Design studies](docs/mockups/README.md) · [Development guide](AGENTS.md) · [Testing](docs/TESTING.md) · [GPLv3 license](LICENSE)
