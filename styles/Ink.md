# Ink

Use for an essay, a project notebook, or a dated archive. Put the author's index on the left and the writing on the page itself. At desktop width, the empty space to the right is intentional. The page should still read well with the navigation removed.

## Composition

- Center a border-box shell no wider than 1217px. At 1280px and up, reserve equal 248px side tracks, even if the right one is empty. The center is 585px wide. At 1440px its left edge is 427.5px. Start both columns 52px down. Keep 80px after the last line.
- At 768–1279px remove the empty track. The text starts at x=316px. Leave the index sticky only if it fits vertically. Its 1px right rule follows the content, not the whole viewport. The gap and the index’s inner right padding are both 28px.
- Below 768px use 20px inline padding, 28px above the identity, a bottom rule and 28px before the article. Use a native disclosure for a long index. Below 640px stack the date above the title, 2px apart. Omit optional tags before shrinking words.
- Start with a short heading, a primary sentence and a quieter paragraph. Use 16px gaps inside that group and 28px before the next section. The first archive row follows a 16px label, 6px bottom inset and a rule. A one-line desktop row is 41px high.

## Type and tone

| Role | Size / line height | Weight and tracking |
| --- | --- | --- |
| Opening title | 30 / 36px | 400, −0.02em |
| Article title | 24 / 30px | 400, −0.015em |
| Article section | 20 / 28px | 400, 24px space above |
| Identity | 17 / 27.2px | 500, −0.02em |
| Prose and row title | 15 / 24px | 400, normal |
| Short description | 13 / 17.875px | 400, 6px below identity |
| Navigation | 13.5 / 19.575px | 400, current item 500 |
| Dates and section labels | 12 / 16px | mono, tabular digits; labels uppercase with 0.08em tracking |
| Group labels and tags | 10.5 / 16.8px and 11 / 17.6px | mono; group labels uppercase, tags lowercase |

Use the system UI sans for text and Geist Mono for metadata. If unavailable use the local mono stack below. Do not load a remote font. Keep dark mode as the default. The faint ink is for optional detail only; use muted ink for essential dates and navigation. In light mode switch the entire canvas to warm paper. Do not mix a dark sidebar with a light article.

## CSS

```css
:root {
  color-scheme: dark;
  --paper:#101010; --ink:#ededec; --muted:#949491; --faint:#666663;
  --rule:#232322; --inset:#171717; --tile:#212121;
  --mono:"Geist Mono",GeistMono,"Ioskeley Mono",ui-monospace,monospace;
}
:root[data-theme="light"] {
  color-scheme:light;
  --paper:#f7f5f0; --ink:#181614; --muted:#5d574e; --faint:#857d72;
  --rule:#d6cfc4; --inset:#f0ede6; --tile:#e6e0d6;
}
* { box-sizing:border-box }
body { margin:0; background:var(--paper); color:var(--ink);
  font:400 15px/24px ui-sans-serif,system-ui,sans-serif; overflow-wrap:anywhere }
.shell { display:grid; align-items:start; gap:28px; max-width:1217px;
  margin:auto; padding:28px 20px 80px }
main,section,aside,nav { display:grid; min-width:0; gap:16px }
main { gap:28px }
aside { padding-bottom:16px; border-bottom:1px solid var(--rule) }
h1,h2,p,ul { margin:0; padding:0; font-weight:400 }
h1 { font-size:30px; line-height:36px; letter-spacing:-.02em }
.essay h1 { font-size:24px; line-height:30px; letter-spacing:-.015em }
.essay h2 { margin-top:24px; font-size:20px; line-height:28px }
.identity { font-size:17px; line-height:1.6; font-weight:500; letter-spacing:-.02em }
.bio { display:none; margin-top:6px; color:var(--muted); font-size:13px; line-height:1.375 }
.quiet,nav a,time { color:var(--muted) }
a { color:var(--ink); text-decoration:none; transition:color .15s,text-decoration-color .15s }
p a { text-decoration:underline; text-decoration-color:color-mix(in srgb,var(--ink) 40%,transparent); text-underline-offset:4px }
a:hover { color:var(--ink); text-decoration:underline; text-decoration-color:currentColor }
:focus-visible { outline:2px solid currentColor; outline-offset:2px }
nav { gap:0 }
nav a { display:flex; align-items:center; gap:8px; padding:2px 0; font-size:13.5px; line-height:1.45 }
nav a::before { content:""; flex:0 0 6px; height:6px; border-radius:50% }
nav [aria-current] { color:var(--ink); font-weight:500 }
nav [aria-current]::before { background:currentColor }
.label,.bar,time { font:12px/16px var(--mono); font-variant-numeric:tabular-nums }
.label,.bar { text-transform:uppercase; letter-spacing:.08em; color:var(--muted) }
.label { margin-bottom:4px; font-size:10.5px; line-height:1.6 }
.bar { display:flex; justify-content:space-between; padding-bottom:6px; border-bottom:1px solid var(--rule) }
.bar a { text-transform:none; letter-spacing:0; color:var(--muted) }
li { display:flex; flex-direction:column; gap:2px; padding:8px 0; border-bottom:1px solid var(--rule) }
.tag { display:none; color:var(--faint); font:11px/1.6 var(--mono) }
@media(min-width:640px){
  li { display:grid; grid-template-columns:92px minmax(0,1fr) auto; gap:16px; align-items:baseline }
  .tag { display:block }
}
@media(min-width:768px){
  .shell { grid-template-columns:248px minmax(0,1fr); padding:52px 40px 80px }
  aside { padding:0 28px 0 0; border:0; border-right:1px solid var(--rule) }
  .bio { display:block }
}
@media(min-width:768px) and (min-height:640px){ aside { position:sticky; top:52px } }
@media(min-width:1280px){ .shell { grid-template-columns:248px minmax(0,1fr) 248px } }
@media(prefers-reduced-motion:reduce){ a { transition:none } }
```

## Example

```html
<div class="shell">
  <aside>
    <div><div class="identity">Field recordings</div><p class="bio">Notes on sound and place.</p></div>
    <nav><div class="label">Archive</div><a href="#notes" aria-current="page">Notes</a><a href="#winter">Winter</a></nav>
  </aside>
  <main>
    <section><h1>After the thaw</h1><p>The river is audible from the station again.</p>
      <p class="quiet">Compare the low hum here with the <a href="#winter">winter recording</a>.</p></section>
    <div id="notes"><h2 class="bar">Field notes</h2><ul>
      <li id="winter"><time>2026-02-08</time><span>Ice under the footbridge</span><span class="tag">river</span></li>
    </ul></div>
  </main>
</div>
```

Use a 4px radius only for a small utility inset, with a 1px rule, 12px horizontal padding and a 36px thumbnail. Do not put the writing in a card. Keep headings sentence case. Use real dates, not invented timestamps; remove the date track when the content has none. Test a two-line title: the first baseline aligns with its date, and the second line begins under the title, not the date.
