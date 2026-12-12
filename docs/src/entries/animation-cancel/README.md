<div align="center">

# Frame Data & Animation Cancel

**Compare the recovery phase.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/animation-cancel/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/animation-cancel/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/animation-cancel/">
  <img src="../../../thumbs/animation-cancel.jpg" alt="Frame Data &amp; Animation Cancel" width="760">
</a>

*Lesson #21 · A cancel window lets another action begin during recovery.*

</div>

## How it works

Press Space (or Click) to swing a Heavy Katana Slash against the Counter Automaton and watch the live 60 FPS Frame Strip (Amber Startup → Red Active → Blue Recovery). With Dodge-Cancel ON [T], hit Shift right on impact to slice off the vulnerable Blue Recovery and dodge the counter-club — turn it OFF [T] to get locked and punished!

## Algorithm

A state machine gates the transition from recovery to a new action after a successful contact.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Space / Click` | Heavy Slash |
| `Shift` | Dodge-Cancel |
| `V` | Slow-Mo 0.32× |
| `T` | Cancel ON/OFF |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

A single sequence uses an authored recovery window.

## Tuned for the demo

Use the same sequence in slow motion and compare the allowed transition times.

## Production considerations

Represent allowed transitions in animation data and test buffered input.

## What you learned

A cancel window lets another action begin during recovery.

## Sources

- Steve Swink, *Game Feel. A Game Designer’s Guide to Virtual Sensation*, Morgan Kaufmann, 2008.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`cancel-mesh.js`](../../cancel-mesh.js) — Shared procedural 3D character / prop mesh generator.
