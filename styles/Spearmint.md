# Spearmint

Make a two-ink topographic plate. Use for a field note, map, scientific illustration, restrained report or visual essay. Fill the page with sage paper. Run the drawing off the sides of the sheet. Keep headings small enough that the eye finds the pattern first.

## Palette and marks

| Role | Value | Use |
| --- | --- | --- |
| Paper | `#c2c9ab` | Canvas, figure and caption. No white margin or elevated surface. |
| Pine | `#293625` | Labels, numerals, body text, dividers, focus rings and linework. |
| Contour | 1 SVG unit | Unfilled, opaque, continuous. Use the same weight for all curves. |
| Boundary | 1 CSS px | Rule between a figure and caption; do not scale it with the SVG. |
| Selection | Paper on pine | Invert for selected text or the one pressed control. Also show state in words. |

Keep this paper color even inside a dark application. If a dark version is explicitly requested, exchange pine and paper, including the paths, rather than introducing a third ink. Use dash pattern, density, and direct labels for categories. Never add a gradient to suggest depth. Do not simulate paper grain with remote textures.

## Construct the field

1. Use an `800 × 500` viewBox, ratio 8:5. The label baseline is y=49. Start the left label at x=36. Start a short number like “Nº 03” at x=670; for variable-width numbers use an end anchor at x=764. Keep the upper band free of curves.
2. Draw 57 paths, indexed 0 through 56. Start each at x=0. The first quadratic control point is x=160; the first endpoint is x=293. Continue with smooth quadratics through x=540 and x=845. The last endpoint is outside the field so the paths clip neatly. Do not close the shapes.
3. For index `i`, use the following vertical coordinates. These are drawing units, not percentages.

| Position | y | First path | Last path |
| --- | --- | ---: | ---: |
| Start | `150 + 6i` | 150 | 486 |
| Control | `27 + 7i` | 27 | 419 |
| First end | `180 + 4i` | 180 | 404 |
| Second end | `137 + 5i` | 137 | 417 |
| Final end | `60 + 8i` | 60 | 508 |

Translate the group down 70 units and scale its height to 86% about its top edge. This keeps the high ridge below the number without moving the lower edge of the field. The `T` segments reflect the preceding control point. Replacing them with straight lines or shifting identical copies by a fixed distance loses the changes in slope. The title and number are the only marks above the ridge. Draw the text last.

## Typography and spacing

Use a regular monospaced face for the two labels, 18 units at design size, normal tracking, capitals. Choose Ioskeley Mono when installed; a native mono fallback is sufficient. Use system sans 16px/1.6 for the caption and prose. For an extended paper, use 24px/30px medium section headings with 32px above and 12px below. Use 12px/18px mono with tabular numerals for scales, measurements and units. Avoid letterspaced display slogans.

The illustration spans the available width. Place the caption immediately against the lower rule. Use 2em vertical padding (32px at 16px) and 8% horizontal insets. Limit text to 52em. At 800px the caption starts 64px in; its inset intentionally differs from the plate label. Do not put the drawing and prose in separate cards.

## CSS

```css
:root { --stock:#c2c9ab; --pine:#293625;
  --mono:"Ioskeley Mono",ui-monospace,"SFMono-Regular",monospace }
:root[data-theme="dark"] { --stock:#293625; --pine:#c2c9ab }
body { margin:0; background:var(--stock); color:var(--pine);
  font:400 16px/1.6 system-ui,sans-serif; overflow-wrap:anywhere }
figure { margin:0 }
svg { width:100%; height:auto; display:block; overflow:hidden; fill:currentColor }
svg text { font:400 18px var(--mono); font-variant-numeric:tabular-nums }
.contours { stroke:currentColor; fill:none; stroke-width:1 }
figcaption { border-top:1px solid; padding:2em 8% }
figcaption p { margin:0; max-width:52em }
h2 { margin:32px 0 12px; font:500 24px/30px system-ui,sans-serif }
.unit { font:12px/18px var(--mono); font-variant-numeric:tabular-nums }
a { color:inherit; text-underline-offset:3px }
button { border:1px solid; background:transparent; border-radius:0; color:inherit;
  padding:8px 12px; font:13px/18px var(--mono) }
button[aria-pressed=true],::selection { color:var(--stock); background:var(--pine) }
:focus-visible { outline:2px solid var(--pine); outline-offset:3px }
@media(max-width:520px){
  svg text { font-size:26px }
  .contours { stroke-width:1.4 }
  figcaption { padding:20px 6% }
}
@media print { figure { break-inside:avoid; print-color-adjust:exact } }
```

## Example

```html
<main>
  <figure>
    <svg viewBox="0 0 800 500" role="img" aria-labelledby="plate-name plate-desc">
      <title id="plate-name">Folded terrain</title>
      <desc id="plate-desc">A band of fine curves narrows at the central ridge and fans out to the right.</desc>
      <g class="contours" transform="translate(0 70) scale(1 .86)"></g>
      <text x="36" y="49">TOPOGRAPHY</text>
      <text x="764" y="49" text-anchor="end">Nº 03</text>
    </svg>
    <figcaption><p>At the ridge the lines draw closer together. The field opens out on the far slope.</p></figcaption>
  </figure>
</main>
<script>
(() => {
  const group = document.querySelector('.contours');
  for (let i = 0; i < 57; i++) {
    const path = document.createElementNS(group.namespaceURI, 'path');
    path.setAttribute('d', `M0 ${150+6*i} Q160 ${27+7*i} 293 ${180+4*i} T540 ${137+5*i} T845 ${60+8*i}`);
    group.append(path);
  }
})();
</script>
```

## Static export and data

Library thumbnails do not run scripts. For a visible thumbnail, run the loop at authoring time and put the resulting paths directly inside the group. Use `document.querySelector('svg').outerHTML` after rendering to get this markup. Keep the CSS or move its stroke, fill and type settings into SVG attributes. The example uses only browser primitives. No data or font request is necessary.

At phone width shorten labels rather than allowing overlap. Preserve the whole ridge; do not center-crop. In a quantitative plot replace decorative curves with real isolines and state the interval and units. Never imply measured elevations from the pattern above. Place explanatory text and any tabular equivalent outside the drawing.
