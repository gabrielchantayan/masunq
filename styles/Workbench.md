# Workbench

Use for code walkthroughs, inspection tables, process traces and paired comparisons. Give the material one shared frame. Use a rail for navigation, the large pane for the primary material and a narrower pane for evidence. Add output below only when it explains a result. A single reading pane is better than an invented file tree or a row of controls that does nothing.

## Geometry and type

At 1328×840, leave 40px on each side of a 1248×760px frame. Draw one-pixel rules, square corners and no shadow. The background continues through every pane. In a fluid layout cap the frame at 1248px and let height follow the contents.

Use Ioskeley Mono Normal throughout. The normal advance is 0.60em, cap height 0.69em and x-height 0.52em. SemiCondensed uses 0.54em advance; do not mix widths in aligned columns. At 13px the normal cell advances 7.8px. Use `ch` for alignment so a fallback changes the whole grid together. Prefer regular 400, bold 700 for keywords, and real italic 400 for comments. With no italic face available use regular and change the tone instead. For a portable export embed available WOFF2 faces as data in the document or use local fallbacks. Never fetch fonts at runtime.

| Role | Size / line | Layout |
| --- | --- | --- |
| Path bar | 11 / 16.5px | 8px vertical, 14px horizontal; 16px between path and metadata |
| Tree | 12 / 18px | 216px rail; 1px vertical padding, 14px inset and 14px per depth |
| Rail label | 10 / 15px | uppercase, 0.14em tracking, 8px below |
| Pane headings | 12 / 18px | 7px top, 14px sides, 8px bottom; active top hairline |
| Locator | 11 / 16.5px | 5px vertical, 14px horizontal |
| Code | 13 / 20.8px | 20 visible lines plus 11px allowance = 427px viewport |
| Output label | 10.5 / 15.75px | uppercase, 0.08em tracking, 22px between labels |
| Output | 12 / 18px | 4px top, 14px sides, 12px bottom |
| Footer | 11 / 16.5px | 5px vertical, 14px inset, 18px horizontal gap |

For a terminal-only block with box characters, use 12.5px/1.25 so vertical strokes meet. Turn off ligatures for diffs, identifiers and aligned data. For an explanatory specimen rather than a dense tool, use a 2:1 canvas, 72–76px margins at 1280px, a 48–52px bold heading and a 14–16px sample. Do not add this display heading to the dense layout.

## CSS

```css
:root {
  color-scheme:light; --paper:#f2f0ea; --ink:#292826; --secondary:#4e4d49;
  --dim:#6e6b65; --keyword:#68655f; --operator:#6e6b65; --punct:#6f6c66;
  --comment:#6f6c66; --on-tint:#5c5954; --mark:#913832; --strong:#171614;
  --rule:#d3d0c8; --guide:#bdbab2; --selection:#e2dfd8;
  --mono:"Ioskeley Mono",ui-monospace,"SFMono-Regular",Consolas,monospace;
}
:root[data-theme="dark"] {
  color-scheme:dark; --paper:#101010; --ink:#d8d5ce; --secondary:#b8b5af;
  --dim:#7e7c77; --keyword:#85837d; --operator:#807e78; --punct:#7e7c77;
  --comment:#7e7c77; --on-tint:#8f8d86; --mark:#b04a43; --strong:#ece9e2;
  --rule:#343330; --guide:#4a4843; --selection:#302f2b;
}
* { box-sizing:border-box }
body { margin:0; padding:40px; background:var(--paper); color:var(--secondary);
  font:400 12px/1.5 var(--mono); font-synthesis:none; font-variant-numeric:tabular-nums }
.desk { margin:auto; max-width:1248px; border:1px solid var(--rule) }
header,footer { display:flex; justify-content:space-between; gap:16px; padding:8px 14px;
  font-size:11px; border-bottom:1px solid var(--rule); overflow-wrap:anywhere }
.layout { display:grid; grid-template-columns:216px minmax(0,1fr) }
aside { border-right:1px solid var(--rule); padding:12px 0 16px }
h2 { margin:0; padding:0 14px 8px; font:400 10px/15px var(--mono);
  letter-spacing:.14em; text-transform:uppercase; color:var(--dim) }
aside a { display:block; padding:1px 14px 1px calc(14px + 14px * var(--depth,0));
  text-decoration:none; color:inherit; overflow-wrap:anywhere }
aside a:hover,aside [aria-current] { background:var(--selection); color:var(--strong) }
main,section { min-width:0 }
.pair { display:grid; grid-template-columns:58% 9px minmax(0,1fr) }
.split { background:linear-gradient(var(--rule),var(--rule)) center/1px 100% no-repeat }
h3 { margin:0; padding:7px 14px 8px; font:inherit; color:var(--strong);
  border-bottom:1px solid var(--rule); box-shadow:inset 0 1px var(--ink); overflow-wrap:anywhere }
.path { padding:5px 14px; font-size:11px; color:var(--dim) }
pre { margin:0; padding:2px 0 12px; max-height:427px; overflow:auto;
  color:var(--ink); font:400 13px/1.6 var(--mono); tab-size:2; overscroll-behavior:contain }
.line { display:block; min-width:max-content; padding-right:2ch }
.line::before { content:attr(data-line); display:inline-block; text-align:right;
  width:5ch; padding-right:2ch; color:var(--dim) }
.line b { color:var(--keyword) }
.line i { color:var(--comment) }
.line.active { background:color-mix(in srgb,var(--ink) 6%,transparent);
  --dim:var(--on-tint); --keyword:var(--on-tint); --comment:var(--on-tint) }
.output { border-top:1px solid var(--rule) }
.output h2 { padding:7px 14px; letter-spacing:.08em; font-size:10.5px }
.output pre { padding:4px 14px 12px; font-size:12px; line-height:1.5 }
footer { border:0; border-top:1px solid var(--rule); padding-block:5px; gap:6px 18px; flex-wrap:wrap }
:focus-visible { outline:1px solid var(--ink); outline-offset:-2px }
@media(max-width:1179px){ .pair { display:block } .split { display:none } }
@media(max-width:759px){
  body { padding:12px; font-size:11px } .layout { display:block }
  aside,header .meta { display:none }
  pre { font-size:11.5px; max-height:342.2px } .output pre { font-size:10.5px }
}
```

## Example

```html
<div class="desk">
  <header><span>temperature / convert</span><span class="meta">°C → °F</span></header>
  <div class="layout">
    <aside><h2>Contents</h2><a href="#formula" aria-current="location">Formula</a><a href="#checks">Checks</a></aside>
    <main>
      <div class="pair">
        <section id="formula"><h3>Conversion</h3><div class="path">Celsius to Fahrenheit</div>
          <pre><span class="line" data-line="1"><b>function</b> fahrenheit(c) {</span><span class="line active" data-line="2">  <b>return</b> c * 9 / 5 + 32;</span><span class="line" data-line="3">}</span></pre>
        </section>
        <div class="split"></div>
        <section id="checks"><h3>Checks</h3><div class="path">Freezing and boiling</div>
          <pre><span class="line" data-line="1">fahrenheit(0) === 32</span><span class="line" data-line="2">fahrenheit(100) === 212</span></pre>
        </section>
      </div>
      <div class="output"><h2>Worked example</h2><pre>20 × 9 / 5 + 32 = 68</pre></div>
    </main>
  </div>
  <footer><span>Linear conversion</span><span>°C → °F</span></footer>
</div>
```

## State and adaptation

Use the ink for identifiers and values. Reduce the contrast of punctuation and operators before muting data. Guides are decorative, never a text color. A single small red tick can mark a baseline or active position; no red headings, warnings without words, filled controls or multicolor syntax. Mark a selection with both a tonal fill and a change in text weight or a rule.

At 760–1179px retain the rail and stack comparisons. Under 760px use 18 visible code lines, hide the redundant index, and allow horizontal scrolling only inside the code. If the rail is the only way to reach other material, replace it with a disclosure instead. Check the smallest screen with a long unbroken identifier and a three-digit line number. In a real analysis, label observed output separately from expected results.
