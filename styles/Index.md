# Index

Use for a small catalogue, annotated bibliography, directory or collection of short texts. The desktop layout is deliberately off-center: a narrow contents strip against the left edge, a compact block of writing, then unused space. Keep the page background visible through both columns.

## Dimensions and hierarchy

| Element | Desktop | At 768px and below |
| --- | --- | --- |
| Contents | 150px of text, 20px inset on both sides, 1px right rule. Total 191px. | After the text, 20px inset, 1px top rule. |
| Main | 80px top, 60px sides, 20px bottom. Text width capped at 600px. | 40px top, 20px sides and bottom. No cap. |
| Identity | First line of the index, regular, 11px | Separate bold 14px line above the text, 15px block padding |
| Body | Helvetica 11px, normal leading (about 13px), paragraph margins 1em | Keep the compact setting for short notes; use the reading variant for long text. |
| Section label | 9px regular, uppercase, 0.08em tracking, 3px below | 14px with 16px above and 6px below |
| Entry | 11px with natural wraps and no extra leading | 14px with 6px between entries |

On a 1440px canvas the dividing rule is at x=190px, the first paragraph starts at x=251px and y≈91px, and the line stops at x=851px. Do not center this group. At 390px the text measure is 350px. The mobile title sits in a 47px strip, not a floating button. The article comes before the contents in reading order.

The background has a cool, almost metallic shift. Use a fixed 168° linear gradient, enlarged in both axes, with a very slow diagonal drift. It is the only moving element. Use #000 for text, #b4c0c8 for the vertical rule and #ccc for image outlines and mobile rules. The pale #999 is reserved for optional annotation; the darker label setting below is for text readers need. Never place text on a white panel over the gradient.

## CSS

```css
:root { --print:#000; --edge:#b4c0c8; --hair:#ccc; --note:#999; --label:#465159;
  --sans:Helvetica,Arial,sans-serif; --book:"Times New Roman",Times,serif }
html { min-height:100%; background-color:#eef1f3;
  background-image:linear-gradient(168deg,#ccd5db 0%,#dde3e7 30%,#eef1f3 60%,#f8f9fa 100%);
  background-size:220% 220%; background-attachment:fixed; background-repeat:no-repeat }
@keyframes drift { from { background-position:0 0 } to { background-position:100% 100% } }
@media(prefers-reduced-motion:no-preference){ html { animation:drift 75s ease-in-out infinite alternate } }
body { margin:0; color:var(--print); font:400 11px/normal var(--sans); overflow-wrap:anywhere }
.page { display:flex; min-height:100vh; align-items:stretch }
.index { order:-1; box-sizing:content-box; flex:0 0 150px; padding:20px; border-right:1px solid var(--edge) }
main { box-sizing:content-box; flex:1 1 0%; min-width:0; max-width:600px; padding:80px 60px 20px }
.mast { display:none }
p { margin:1em 0 }
h1,h2,h3 { font:inherit; margin:1em 0 }
nav section + section { margin-top:13px }
nav h2 { color:var(--label); text-transform:uppercase; font-size:9px; letter-spacing:.08em; margin:0 0 3px }
nav a,address a { display:block }
a { color:var(--print); text-decoration:none }
a:hover,a:focus-visible { text-decoration:underline }
:focus-visible { outline:1px solid currentColor; outline-offset:2px }
.index footer { margin-top:65px }
address { margin-top:35px; font-style:normal }
address a + a { margin-top:11px }
input[type=search] { appearance:none; box-sizing:content-box; width:70px; height:8px;
  padding:3px; margin-bottom:13px; border:1px solid; border-radius:0; background:transparent; font:inherit }
img { display:block; box-sizing:border-box; width:100%; max-width:600px; height:auto;
  margin:13px 0; border:1px solid var(--hair) }
.contents { padding:0; margin-top:13px; list-style:none; line-height:1.1 }
.contents li { margin-bottom:2px }
.pager { display:flex; justify-content:space-between; margin-top:26px }
.reading { font:400 14px/1.6 var(--book) }
.reading p { text-indent:2em }
@media(max-width:768px){
  .mast { display:block; font:700 14px/16px var(--sans); padding:15px 20px; border-bottom:1px solid var(--hair) }
  .page { display:block }
  main { max-width:none; padding:40px 20px 20px }
  .index { border:0; border-top:1px solid var(--hair); font-size:14px }
  .index > p { display:none }
  nav h2 { font-size:14px; margin:16px 0 6px }
  nav a { margin-bottom:6px }
  .index footer { margin-top:16px }
  input[type=search] { width:calc(100% - 8px); height:24px }
}
@media print { html { background:white; animation:none } .index,.mast { display:none } main { padding:0 } }
```

## Example

```html
<header class="mast">Specimen register</header>
<div class="page">
  <main>
    <p id="intro">The collection records the color of stone after rain.</p>
    <p>Each entry pairs a dry sample with the same surface ten minutes after wetting.</p>
    <ul class="contents"><li id="slate">01. Slate (grey)</li><li id="shale">02. Shale (rust)</li></ul>
  </main>
  <aside class="index">
    <p>Specimen register</p>
    <nav><section><h2>Samples</h2><a href="#slate">Slate</a><a href="#shale">Shale</a></section>
    <section><h2>Method</h2><a href="#intro">Overview</a></section></nav>
  </aside>
</div>
```

## Variants and checks

- For a compact index use short noun phrases, parenthetical dates, and ordinary paragraph breaks. Use an optional 65px pause before secondary links. Do not introduce a large title above the first paragraph.
- For a sustained reading task apply `.reading` to the prose alone. Preserve the sans-serif contents. For a larger accessible setting use 14px sans with 1.45 leading and 12px group labels. Never scale the whole page down to fit.
- A working text filter may sit between identity and contents. Its compact footprint is 78×16px. Omit the input when filtering is not implemented. For a single document use local fragment links to real headings.
- Test 768px and 769px. The identity appears once, the rail never competes with a second mobile menu, and keyboard focus follows the document without requiring hover.
