// Sets a title as a solid block: every line is stretched (Archivo's width axis) to the full measure.
// Runs on the server for visitors, and in the browser only for the editor's preview.
const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 :.,'’!?&-–/()";
// Advance widths per 1000 em at weight 800, measured at four widths
const TABLE = {
  62: '500 482 505 503 452 395 532 504 243 426 501 411 677 508 543 472 543 498 454 458 495 473 703 487 480 463 427 361 417 424 414 427 427 380 415 427 117 221 212 212 199 198 258 409 534 240 310 271 365 365',
  80: '617 607 622 622 569 511 666 638 284 522 629 512 789 640 669 579 669 617 569 561 632 594 834 605 599 567 521 486 516 520 515 521 521 496 515 521 151 275 262 262 230 236 285 505 668 284 400 286 370 370',
  100: '747 745 752 755 699 641 815 787 329 630 770 623 914 787 810 698 810 750 697 675 783 729 979 736 732 682 625 625 625 625 626 625 625 625 625 625 189 334 318 318 263 279 314 612 816 333 500 302 374 374',
  125: '933 914 942 933 863 799 1012 989 373 734 951 754 1148 988 1013 861 1013 933 867 848 968 904 1213 940 918 857 786 703 783 789 781 789 791 726 803 791 304 344 350 350 278 305 358 715 1001 416 625 308 371 371',
};
const STOPS = [62, 80, 100, 125];
const ROWS = STOPS.map(s => TABLE[s].split(' ').map(Number));
// Kerning per 1000 em for the pairs that matter, at the narrowest and widest settings
const KERN = new Map('AC-5/-40 AG-5/-40 AO-5/-40 AQ-5/-40 AT-62/-138 AU-10/-18 AV-30/-65 AW-30/-65 AY-57/-129 BX-5/-18 BY-10/-25 CA-5/-16 CT-20/-30 CY-10/-25 DA-5/-40 DT-38/-28 DV-5/-40 DW-5/-40 DY-22/-35 D.-25/-25 EJ-10/-30 FA-40/-70 FY-15/-35 F_-25/-25 F.-60/-60 KA-30/-60 KC-25/-85 KG-25/-85 KO-25/-85 KT-20/-40 KV-19/-60 KW-19/-60 KY-19/-60 K_-9/-55 LC-32/-50 LG-32/-50 LO-32/-50 LT-85/-160 LU-30/-40 LV-55/-110 LW-55/-110 LY-102/-185 OA-5/-40 OT-38/-28 OV-5/-40 OW-5/-40 OX-18/-70 OY-22/-35 O.-25/-25 PA-30/-70 PY-20/-25 P_-50/-40 P.-90/-90 RJ-10/-40 RY-10/-25 SY-25/-40 TA-62/-138 TC-38/-28 TG-38/-28 TJ-65/-145 TO-38/-28 TY-10/-20 T:-20/-20 T.-50/-50 UA-10/-18 VA-30/-65 VC-5/-40 VG-5/-40 VO-5/-40 VY-20/-20 V:-7/-25 V.-76/-205 WA-30/-65 WC-5/-40 WG-5/-40 WO-5/-40 WY-20/-20 W.-76/-205 XC-15/-70 XO-15/-70 XT-20/-30 XY-30/-30 YA-57/-129 YC-25/-35 YG-25/-35 YO-25/-35 YS-35/-40 YT-10/-20 Y_0/-96 Y:-45/-45 Y.-109/-251 _Y0/-96'.split(' ').map(p => [p.slice(0, 2).replace('_', ' '), p.slice(2).split('/').map(Number)]));
const CAP = .687, TRACK = -.012;

/** Width of text in em at a given font-stretch. */
export function advance(text, width) {
  const i = Math.max(0, STOPS.findLastIndex(s => s <= width)), j = Math.min(3, i + 1);
  const f = i === j ? 0 : (width - STOPS[i]) / (STOPS[j] - STOPS[i]);
  let sum = 0, last = '';
  for (const ch of text.normalize('NFD').replace(/\p{M}/gu, '')) {
    const c = CHARS.indexOf(ch), at = c < 0 ? 7 : c;
    sum += (ROWS[i][at] * (1 - f) + ROWS[j][at] * f) / 1000 + TRACK;
    const k = KERN.get(last + ch); if (k) sum += (k[0] + (k[1] - k[0]) * (width - 62) / 63) / 1000;
    last = ch;
  }
  return sum;
}

function justify(text, size) {
  if (advance(text, 62) * size >= 100) return { text, width: 62, size: 100 / advance(text, 62) };
  if (advance(text, 125) * size <= 100) return { text, width: 125, size: 100 / advance(text, 125) };
  let lo = 62, hi = 125;
  for (let n = 0; n < 12; n++) { const mid = (lo + hi) / 2; advance(text, mid) * size > 100 ? hi = mid : lo = mid; }
  return { text, width: lo, size };
}

/** Best line breaks for a box of the given aspect. Sizes are in hundredths of the box width. */
export function fit(title, aspect, gap = 1.9) {
  const words = title.toUpperCase().trim().split(/\s+/), breaks = Math.min(words.length - 1, 9), H = 100 / aspect;
  let best;
  for (let mask = 0; mask < 1 << breaks; mask++) {
    const lines = [words[0]];
    for (let w = 1; w < words.length; w++) mask >> (w - 1) & 1 ? lines.push(words[w]) : lines[lines.length - 1] += ' ' + words[w];
    const room = H - gap * (lines.length - 1);
    if (lines.length > 7 || room <= 0) continue;
    // Lines may differ in height: find the size at which the justified lines together fill the box
    const tall = rs => rs.reduce((a, r) => a + r.size * CAP, 0), set = size => lines.map(l => justify(l, size));
    let lo = 1, hi = 400;
    for (let n = 0; n < 14; n++) { const mid = (lo + hi) / 2; tall(set(mid)) > room ? hi = mid : lo = mid; }
    const rows = set(lo), k = Math.min(1, room / tall(rows));
    const sizes = rows.map(r => r.size);
    // Fill the box, but don't let a stray "The" or "2" tower over the rest of the title
    const score = tall(rows) * k * k * (Math.min(...sizes) / Math.max(...sizes)) ** .45;
    if (!best || score > best.score) best = { score, rows: rows.map(r => ({ ...r, size: r.size * k * .985 })) };
  }
  return best.rows;
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const block = (title, aspect, cls = '') =>
  `<span class="t ${cls}">${fit(title, aspect).map(r => `<span class="l" style="--s:${r.size.toFixed(2)};--w:${r.width.toFixed(1)}%">${esc(r.text)}</span>`).join('')}</span>`;
