function plate(
  title: string,
  paper: string,
  ink: string,
  art: string,
  detail: string,
) {
  return {
    title,
    body: `<style>body{margin:0;background:${paper};color:${ink};font:16px/1.6 system-ui}svg{width:100%;display:block}p{border-top:1px solid;padding:2em 8%;margin:0;max-width:52em}</style><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" fill="${ink}" font-family="monospace" font-size="18">${art}</svg><p>${detail}</p>`,
  };
}
const series = (count: number, draw: (i: number) => string) =>
  Array.from({ length: count }, (_, i) => draw(i)).join("");
export const examples = [
  plate(
    "Harmonic motion",
    "#161e30",
    "#c4dcff",
    `<text x="40" y="54">FIG 01 — PHASE</text><text x="685" y="54">2 : 3</text><g transform="translate(400 260)" fill="none" stroke="#93bbff" stroke-width="1.3">${series(36, (i) => `<ellipse rx="277" ry="102" transform="rotate(${i * 5}) scale(1 .67)"/>`)}</g>`
      .replaceAll("rotate(", "scale(1 .67) rotate(")
      .replaceAll(") scale(1 .67)", ")"),
    `A circle seen at an angle becomes an ellipse. Rotate one ellipse in five-degree steps and compress the whole field vertically to reveal a second, quieter outline. <label>Phase <input type="range" min="0" max="180" value="0" oninput="document.querySelector('g').setAttribute('transform','translate(400 260) rotate('+this.value+')')"></label>`,
  ),
  plate(
    "The shape of silence",
    "#eae4d7",
    "#201e1b",
    `<text x="42" y="55">ESSAYS / 01</text><circle cx="675" cy="368" r="93" fill="#cb4726"/><g font-family="Georgia,serif" font-size="135" letter-spacing="-8"><text x="35" y="204">The shape</text><text x="35" y="334" font-style="italic">of silence</text></g><text x="42" y="449">ON SPACE IN PRINT</text>`,
    `Silence on a page has dimensions. It is the interval between a heading and a thought, or the space around a single red circle. Move the circle an inch and the page begins to speak differently.`,
  ),
  plate(
    "Elevation studies",
    "#c2c9ab",
    "#293625",
    `<g stroke="currentColor" fill="none">${series(57, (i) => `<path d="M0 ${150 + i * 6} Q160 ${27 + i * 7} 293 ${180 + i * 4} T540 ${137 + i * 5} T845 ${60 + i * 8}"/>`)}</g><text x="36" y="49">TOPOGRAPHY</text><text x="670" y="49">Nº 03</text>`,
    `Contour study drawn with quadratic curves. The tighter the spacing, the steeper the apparent slope. This is an illustration, not a survey.`,
  ),
  plate(
    "A field guide to type",
    "#a7432b",
    "#ffe8cc",
    `<text x="42" y="55">SPECIMEN 04</text><text x="43" y="390" font-family="Georgia,serif" font-size="385" letter-spacing="-32">Aa</text><text x="612" y="449">ANTIQUA</text>`,
    `Compare the wide diagonal stance of the capital to the narrow counter of its lowercase companion. Set them on the same baseline and look at how differently they occupy the space.`,
  ),
  plate(
    "Binary clock",
    "#1c1c1d",
    "#eeeeec",
    `<text x="45" y="58">CLOCK / HH MM SS</text>${series(24, (i) => `<circle cx="${118 + (i % 6) * 112}" cy="${126 + Math.floor(i / 6) * 91}" r="30" fill="${[1, 4, 7, 12, 14, 15, 19, 21, 23].includes(i) ? "#b8cfff" : "#343538"}"/>`)}`,
    `Each column is one decimal digit, read from left to right. The four rows represent 8, 4, 2 and 1. Open this study to see your local time.<script>function draw(){let t=new Date().toTimeString().slice(0,8).replaceAll(':','');document.querySelectorAll('circle').forEach((c,i)=>c.setAttribute('fill',Number(t[i%6])&(8>>Math.floor(i/6))?'#b8cfff':'#343538'))}draw();setInterval(draw,1000)</script>`,
  ),
  plate(
    "Folded planes",
    "#ccd7ef",
    "#263960",
    `<text x="40" y="55">GEOMETRY / VI</text>${series(11, (i) => `<path d="M ${113 + i * 37} 397 l 100 -285 l 115 285Z" fill="${i % 2 ? "#5878bc" : "#243f76"}" stroke="#ccd7ef" stroke-width="2"/>`)}`,
    `A folded surface made from repeated triangles. The illusion of depth comes entirely from alternating two blues.`,
  ),
];
