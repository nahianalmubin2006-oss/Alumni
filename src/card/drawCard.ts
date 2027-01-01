import qrcode from 'qrcode-generator';

/**
 * Draws the card in real millimetres, the size of a bank card (ISO ID-1). The same drawing serves the
 * screen, a saved picture and, one day, a printer: it is sharp at any scale, runs on past the edge
 * (bleed), and keeps every word at least 5 mm inside.
 */
export const CARD = { width: 85.6, height: 53.98, corner: 3.18 };

export interface CardFacts {
  name: string;
  university: string;
  shortName: string;
  department: string;
  /** "Class of 2015" or "Student". */
  standing: string;
  work: string;
  place: string;
  verified: boolean;
  /** Where the code on the back leads. */
  link: string;
  /** The colour of the university's logo. */
  colour: string;
}

export type FinishId = 'midnight' | 'campus' | 'graphite' | 'ivory' | 'marigold';
interface Finish { name: string; ground: [string, string]; foil: string[]; text: string; quiet: string; brushed?: boolean }

const CHAMPAGNE = ['#f9e9c2', '#cfa257', '#fff4d6', '#bd8b3e', '#f3dca6'];
const SILVER = ['#ffffff', '#a3aec0', '#f4f7fb', '#8f9bb0', '#e6ebf3'];
const INK = ['#0f1a3a', '#2f55b8', '#0f1a3a', '#3b68d8', '#16306f'];

export const FINISHES: Array<{ id: FinishId; name: string }> = [
  { id: 'midnight', name: 'Midnight' }, { id: 'campus', name: 'Campus' }, { id: 'graphite', name: 'Graphite' }, { id: 'ivory', name: 'Ivory' }, { id: 'marigold', name: 'Marigold' },
];

const parts = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const mix = (from: string, to: string, share: number) => `#${parts(from).map((value, i) => Math.round(value + (parts(to)[i] - value) * share).toString(16).padStart(2, '0')).join('')}`;
const light = (hex: string) => { const [r, g, b] = parts(hex).map((v) => (v / 255) ** 2.2); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** A logo's colour, made deep enough for pale letters to be read on it. */
export function deepen(hex: string): string {
  let colour = /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#1f45a8';
  for (let i = 0; i < 12 && light(colour) > 0.055; i++) colour = mix(colour, '#05070f', 0.15);
  return colour;
}

export function finishOf(id: FinishId, colour: string): Finish {
  const campus = deepen(colour);
  return {
    midnight: { name: 'Midnight', ground: ['#16285f', '#070d22'], foil: CHAMPAGNE, text: '#f5efe0', quiet: '#aab4d0' },
    campus: { name: 'Campus', ground: [campus, mix(campus, '#05070f', 0.6)], foil: SILVER, text: '#ffffff', quiet: mix(campus, '#ffffff', 0.72) },
    graphite: { name: 'Graphite', ground: ['#34373d', '#121316'], foil: SILVER, text: '#f4f5f7', quiet: '#a9adb6', brushed: true },
    ivory: { name: 'Ivory', ground: ['#fdfcf8', '#e9e5d9'], foil: INK, text: '#0f1a3a', quiet: '#5d6478' },
    marigold: { name: 'Marigold', ground: ['#ffd069', '#e9a21f'], foil: INK, text: '#0f1a3a', quiet: '#5a4312' },
  }[id] as Finish;
}

/** A number that always comes out the same for the same words. */
function seedOf(words: string) {
  let h = 2166136261;
  for (const letter of words) h = Math.imul(h ^ letter.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
}

const DISPLAY = '"Bricolage Grotesque Variable", "Instrument Sans Variable", "Noto Sans Bengali", sans-serif';
const BODY = '"Instrument Sans Variable", "Noto Sans Bengali", sans-serif';
export const loadCardFonts = () => Promise.all([document.fonts.load(`600 20px ${DISPLAY}`), document.fonts.load(`500 20px ${BODY}`), document.fonts.load(`600 20px ${BODY}`)]).catch(() => undefined);

type Pen = CanvasRenderingContext2D;
const LOGO_GATE = 'M2 96L26.31 24A25 25 0 0 1 73.69 24L98 96H72V74A22 22 0 0 0 28 74V96z';

function foil(pen: Pen, colours: string[], x = 0, y = 0, w = CARD.width, h = CARD.height) {
  const shine = pen.createLinearGradient(x, y, x + w, y + h);
  colours.forEach((colour, i) => shine.addColorStop(i / (colours.length - 1), colour));
  return shine;
}

/** The largest size at which the words fit in the width, and two lines when even the smallest is too wide. */
function fit(pen: Pen, words: string, width: number, sizes: [number, number], weight: number, family: string): { lines: string[]; size: number } {
  const wide = (text: string, size: number) => { pen.font = `${weight} ${size}px ${family}`; return pen.measureText(text).width; };
  for (let size = sizes[0]; size >= sizes[1]; size -= 0.1) if (wide(words, size) <= width) return { lines: [words], size };
  const list = words.split(/\s+/);
  for (let size = sizes[0]; size >= sizes[1] * 0.7; size -= 0.1) {
    for (let cut = 1; cut < list.length; cut++) {
      const two = [list.slice(0, cut).join(' '), list.slice(cut).join(' ')];
      // The lines are as even as they can be.
      if (two.every((line) => wide(line, size) <= width) && (cut === list.length - 1 || wide(two[0], size) >= wide(two[1], size) * 0.7)) return { lines: two, size };
    }
  }
  let short = words;
  while (short.length > 4 && wide(`${short}…`, sizes[1]) > width) short = short.slice(0, -1).trimEnd();
  return { lines: [`${short}…`], size: sizes[1] };
}

function ground(pen: Pen, finish: Finish, bleed: number) {
  const { width: w, height: h } = CARD;
  const fill = pen.createLinearGradient(0, 0, w * 0.75, h * 1.2);
  fill.addColorStop(0, finish.ground[0]);
  fill.addColorStop(1, finish.ground[1]);
  pen.fillStyle = fill;
  pen.fillRect(-bleed, -bleed, w + bleed * 2, h + bleed * 2);
  if (!finish.brushed) return;
  const next = seedOf('brushed');
  for (let y = -bleed; y < h + bleed; y += 0.09) {
    pen.fillStyle = `rgba(${next() > 0.5 ? '255,255,255' : '0,0,0'},${0.05 * next()})`;
    pen.fillRect(-bleed, y, w + bleed * 2, 0.07);
  }
}

/**
 * Fine lines like those on a banknote, in the shape of the gate. How they weave follows from the
 * person's name, university and year, so no two people have the same card.
 */
function weave(pen: Pen, finish: Finish, facts: CardFacts, cx: number, base: number, strong: number) {
  const next = seedOf(`${facts.name}|${facts.university}|${facts.standing}`);
  const waves = 5 + Math.floor(next() * 7);
  const turn = next() * Math.PI * 2;
  const depth = 0.75 + next() * 0.75;
  const second = next() > 0.5 ? 2 : 3;
  pen.lineWidth = 0.1;
  pen.strokeStyle = foil(pen, finish.foil);
  for (let ring = 0; ring < 34; ring++) {
    const r = 13.5 + ring * 1.7;
    pen.globalAlpha = strong * Math.max(0.06, 1 - ring / 24);
    for (const side of [1, -1]) {
      pen.beginPath();
      for (let step = 0; step <= 260; step++) {
        // Up one leg, over the arch, down the other.
        const t = step / 260;
        const leg = 26;
        const arc = Math.PI * r;
        const along = t * (leg * 2 + arc);
        const sway = depth * Math.sin(t * waves * Math.PI * 2 + turn * side + ring * 0.33 * side) * (0.6 + 0.4 * Math.sin(t * second * Math.PI * 2 + turn));
        const reach = r + sway;
        let x: number; let y: number;
        if (along < leg) { x = cx - reach; y = base - along; }
        else if (along > leg + arc) { x = cx + reach; y = base - leg + (along - leg - arc); }
        else { const angle = Math.PI - (along - leg) / r; x = cx + reach * Math.cos(angle); y = base - leg - reach * Math.sin(angle); }
        if (step) pen.lineTo(x, y); else pen.moveTo(x, y);
      }
      pen.stroke();
    }
  }
  pen.globalAlpha = 1;
}

function mark(pen: Pen, x: number, y: number, size: number, gate: string | CanvasGradient, person: string | CanvasGradient) {
  pen.save();
  pen.translate(x, y);
  pen.scale(size / 100, size / 100);
  pen.fillStyle = gate;
  pen.fill(new Path2D(LOGO_GATE));
  pen.fillStyle = person;
  pen.beginPath();
  pen.arc(50, 32, 13.5, 0, Math.PI * 2);
  pen.fill();
  pen.restore();
}

function write(pen: Pen, words: string, x: number, y: number, size: number, colour: string | CanvasGradient, weight = 500, family = BODY) {
  pen.font = `${weight} ${size}px ${family}`;
  pen.fillStyle = colour;
  pen.fillText(words, x, y);
}

export function drawFront(pen: Pen, facts: CardFacts, id: FinishId, bleed = 0) {
  const finish = finishOf(id, facts.colour);
  const { width: w, height: h } = CARD;
  const edge = 6;
  ground(pen, finish, bleed);
  const cx = 66;
  const floor = h + 2;
  weave(pen, finish, facts, cx, floor, id === 'ivory' || id === 'marigold' ? 0.42 : 0.55);
  // The mark of the site, as large as a gate one could walk through. It runs off the lower edge.
  mark(pen, cx - 15.5, 21, 31, foil(pen, finish.foil, 10, 0, 80, 100), foil(pen, [...finish.foil].reverse(), 34, 16, 34, 34));

  pen.textBaseline = 'alphabetic';
  write(pen, 'AlumniSphere', edge, edge + 3, 3.7, finish.text, 600, DISPLAY);

  const room = cx - 15.5 - 1 - edge;
  const name = fit(pen, facts.name, room, [6.6, 4.9], 600, DISPLAY);
  const details = [facts.department, facts.shortName ? [facts.shortName, facts.standing.replace(/^Class/, 'class').replace(/^Student/, 'student')].filter(Boolean).join(', ') : facts.standing].filter(Boolean);
  let y = h - edge;
  details.reverse().forEach((line, i) => {
    const { lines, size } = fit(pen, line, room, [2.9, 2.55], i === details.length - 1 && details.length > 1 ? 500 : 600, BODY);
    lines.reverse().forEach((one) => { write(pen, one, edge, y, size, i === 0 ? finish.text : finish.quiet, i === 0 ? 600 : 500); y -= size * 1.38; });
  });
  y -= 1.3;
  name.lines.reverse().forEach((line) => { write(pen, line, edge, y, name.size, foil(pen, finish.foil, edge, y - name.size, room, name.size), 600, DISPLAY); y -= name.size * 1.08; });
}

export function drawBack(pen: Pen, facts: CardFacts, id: FinishId, logo: HTMLImageElement | null, bleed = 0) {
  const finish = finishOf(id, facts.colour);
  const { width: w, height: h } = CARD;
  const edge = 6;
  ground(pen, finish, bleed);
  pen.save();
  pen.beginPath(); pen.rect(-bleed, -bleed, w + bleed * 2, h + bleed * 2); pen.clip();
  weave(pen, finish, facts, 6, h + 22, 0.26);
  pen.restore();
  pen.textBaseline = 'alphabetic';

  // The code sits on white: phones read it in any light.
  const size = 25;
  const x = w - edge - size;
  const top = edge;
  pen.fillStyle = '#ffffff';
  pen.beginPath(); pen.roundRect(x, top, size, size, 2.2); pen.fill();
  const code = qrcode(0, 'M');
  code.addData(facts.link);
  code.make();
  const count = code.getModuleCount();
  const cell = (size - 4) / count;
  pen.fillStyle = '#0b1024';
  for (let row = 0; row < count; row++) for (let col = 0; col < count; col++) if (code.isDark(row, col)) pen.fillRect(x + 2 + col * cell, top + 2 + row * cell, cell * 1.07, cell * 1.07);
  pen.textAlign = 'center';
  write(pen, 'Scan to meet me', x + size / 2, top + size + 4, 2.5, finish.text, 600);
  pen.textAlign = 'left';

  const room = x - edge - 5;
  const tile = 12;
  let y = edge;
  if (logo) {
    pen.fillStyle = '#ffffff';
    pen.beginPath(); pen.roundRect(edge, y, tile, tile, 2.2); pen.fill();
    const share = Math.min((tile - 2) / logo.naturalWidth, (tile - 2) / logo.naturalHeight);
    const [lw, lh] = [logo.naturalWidth * share, logo.naturalHeight * share];
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(logo, edge + (tile - lw) / 2, y + (tile - lh) / 2, lw, lh);
    y += tile + 1.2;
  }
  const put = (words: string, sizes: [number, number], colour: string | CanvasGradient, weight: number, family = BODY) => {
    const { lines, size: s } = fit(pen, words, room, sizes, weight, family);
    lines.forEach((line) => { y += s * 1.34; write(pen, line, edge, y, s, colour, weight, family); });
  };
  put(facts.university, [3.7, 2.9], finish.text, 600, DISPLAY);
  y += 1;
  if (facts.work) put(facts.work, [2.7, 2.5], finish.quiet, 500);
  if (facts.place) put(facts.place, [2.7, 2.5], finish.quiet, 500);
  if (facts.verified) put('Verified by AlumniSphere', [2.7, 2.5], finish.text, 600);

  write(pen, 'Made by its holder on AlumniSphere. Not issued by the university.', edge, h - edge, 2.05, finish.quiet, 500);
}

/** Puts one side on a canvas that is so many pixels wide, with the round corners of a real card. */
export function paint(canvas: HTMLCanvasElement, pixels: number, draw: (pen: Pen) => void) {
  const scale = pixels / CARD.width;
  canvas.width = Math.round(pixels);
  canvas.height = Math.round(CARD.height * scale);
  const pen = canvas.getContext('2d');
  if (!pen) return;
  pen.setTransform(scale, 0, 0, scale, 0, 0);
  pen.beginPath();
  pen.roundRect(0, 0, CARD.width, CARD.height, CARD.corner);
  pen.clip();
  draw(pen);
}
