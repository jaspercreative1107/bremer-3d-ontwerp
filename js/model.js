import * as THREE from '../vendor/three/three.module.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';

/* Overgenomen uit de Bremer-offertemodule (site/js/ontwerp.js, 2026-12-08): het bouwen van
   huis, dakkapel, kozijnen, binnenkant en licht. Hier draait het niet op een volledige
   inmeting maar op een paar keuzes uit de funnel: breedte, kleuren en dakpannen. Daarom
   vervangt een kleine rekenhulp de Maatvoering-module, en verdeelt delen() het kozijn zelf. */
const M = {
  getal: v => (v == null || v === '' || !isFinite(+v)) ? null : +v,
  keten: () => ({ totaal: null, binnenmaat: null }),
  totaalmaat: d => d.breedte,
  vergunningsCheck: () => null
};
const R = window.Ral;

// alleen beeld, geen opgegeven maten
const BEELD = {
  boeideel: 0.24, onderbord: 0.12, overstek: 0.08, vanafGoot: 0.9, nokBoven: 0.9,
  kozijnBreed: 0.068, kozijnDiep: 0.12, raamBreed: 0.075, deurBreed: 0.105, dakDikte: 0.28,
  zijwang: 0.06, gevelOnder: -6, dakOverstek: 0.12,
  // de kamer binnen: de vloer ligt zo ver onder de onderkant van het kozijn; knieschot en
  // plafond komen uit het formulier (hoogte knieschot, hoogte plafond) en anders van hier
  borstwering: 0.95, knieschot: 0.9, plafond: 2.5
};
// zolang er geen kleur is gekozen: witte kozijnen, antraciet zijwangen en boeideel
const STANDAARD = { kozijnBuiten: '#f4f2ea', kozijnBinnen: '#f4f6f4', zijkant: '#383e42', polygoot: '#383e42' };
const PANKLEUR = { antraciet: '#41464a', zwart: '#26292b', rood: '#96442e', bruin: '#5e4233' };
const WIT_BINNEN = '#f2f0eb';
const TINT = '#300b11';

const klem = (v, a, b) => Math.min(b, Math.max(a, v));
const nl = n => Math.round(n).toLocaleString('nl-NL');

/* ---------- maten en kleuren uit de opname ---------- */
function maten(d) {
  const g = M.getal, kt = M.keten(d);
  const t = g(d.zijwang) != null ? klem(g(d.zijwang) / 1000, 0.02, 0.3) : BEELD.zijwang;
  // totaalmaat buitenwerks volgt uit de keten; zonder zijwang tekenen we een smalle wang als beeld
  const tm = M.totaalmaat(d);
  const b = klem((tm != null ? tm : kt.binnenmaat != null ? kt.binnenmaat + 2000 * t : 3000) / 1000, 0.8, 12);
  const dakIn = kt.totaal;
  const W = Math.max(dakIn ? dakIn / 1000 : b + 2, b + 0.3);
  const graden = klem(g(d.graden_kap) || 40, 15, 70);
  const a = graden * Math.PI / 180;
  const sin = Math.sin(a), cos = Math.cos(a), tan = Math.tan(a);
  const kh = klem((g(d.kozijnhoogte) || 1200) / 1000, 0.3, 3);
  const s0 = BEELD.vanafGoot;
  const y0 = s0 * sin, zf = -s0 * cos;
  const y1 = y0 + BEELD.onderbord + kh + BEELD.boeideel;
  const zb = -y1 / tan;
  const yR = y1 + BEELD.nokBoven, zR = -yR / tan;
  // links en rechts van buiten gezien; de afstand uit de keten loopt tot de binnenkant van de zijwang
  const check = M.vergunningsCheck(d);
  const xm = check ? klem(-W / 2 + check.links / 1000 - t + b / 2, -W / 2 + b / 2, W / 2 - b / 2) : 0;
  const yk0 = y0 + BEELD.onderbord;
  return { b, W, graden, a, sin, cos, tan, t, kh, s0, y0, zf, y1, zb, yR, zR, xm, check,
    yk0, yk1: yk0 + kh, zk: zf - 0.012, zijwangBekend: g(d.zijwang) != null, dakBekend: !!dakIn };
}

// kozijnen en tussenstukken, en per kozijn de vakken; met de begrensde maten van het model
function delen(d, m) {
  // één kozijn over de hele breedte; ramen van ongeveer 85 cm, buitenste twee draai-kiep
  const partij = Math.round((m.b - 2 * m.t) * 1000);
  const n = klem(Math.round(partij / 850), 2, 6), w = partij / n;
  const vakken = Array.from({ length: n }, (_, i) => ({
    van: Math.round(i * w), tot: Math.round((i + 1) * w),
    type: i === 0 ? 'draaikiep-l' : i === n - 1 ? 'draaikiep-r' : 'vast'
  }));
  return { delen: [{ soort: 'kozijn', nr: 1, van: 0, tot: partij }], kozijnen: [{ vakken }] };
}

function kleuren(d) {
  const k = (w, terug) => R.hex(w) || terug;
  const buiten = k(d.kleur_kozijn_buiten, STANDAARD.kozijnBuiten);
  return {
    buiten, binnen: k(d.kleur_kozijn_binnen, STANDAARD.kozijnBinnen), ramen: k(d.kleur_ramen, buiten),
    zijkant: k(d.kleur_zijkant, STANDAARD.zijkant), polygoot: k(d.kleur_polygoot, STANDAARD.polygoot),
    pannen: PANKLEUR[d.pannen_kleur] || (d.pannen === 'gebakken' ? PANKLEUR.rood : PANKLEUR.antraciet),
    rollen: d.pannen === 'gebakken' ? 1 : 2 // betonpan met twee rollen, gebakken holle pan met één golf
  };
}

/* ---------- materialen en texturen (gedeeld, nooit weggegooid) ---------- */
const matCache = new Map();
function verf(hex, ruw = 0.5, extra) {
  const key = hex + '|' + ruw + '|' + (extra ? JSON.stringify(extra) : '');
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial(Object.assign({ color: hex, roughness: ruw, metalness: 0 }, extra)));
  return matCache.get(key);
}
const GLAS_BUITEN = new THREE.MeshPhysicalMaterial({ color: '#5b707f', roughness: 0.04, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.03 });
// glas krijgt een eigen omgevingskaart (sterker dan de rest van de scène), dus per renderer
const glasCache = new WeakMap();
function glasMateriaal(renderer) {
  if (!glasCache.has(renderer)) {
    const m = GLAS_BUITEN.clone();
    m.envMap = omgeving(renderer);
    m.envMapIntensity = 1.25;
    glasCache.set(renderer, m);
  }
  return glasCache.get(renderer);
}
let glasNu = GLAS_BUITEN; // wordt per scène gezet in bouwScene
// van binnen kijk je door het glas naar buiten: lucht die naar de horizon lichter wordt
let glasBinnenMat = null;
function glasBinnen() {
  if (glasBinnenMat) return glasBinnenMat;
  const c = document.createElement('canvas'); c.width = 8; c.height = 256;
  const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#9fc6ea'); gr.addColorStop(0.6, '#d3e6f5'); gr.addColorStop(1, '#f2f8fb');
  x.fillStyle = gr; x.fillRect(0, 0, 8, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  glasBinnenMat = new THREE.MeshBasicMaterial({ map: t });
  return glasBinnenMat;
}

/* Houten vloer voor het binnenaanzicht: planken van 20 cm in de diepte van de kamer.
   Eén tegel is 1 m breed (vijf planken) en 2 m lang. Alleen beeld. */
function vloerMateriaal() {
  if (matCache.has('vloer')) return matCache.get('vloer');
  const B = 512, H = 1024, c = document.createElement('canvas'); c.width = B; c.height = H;
  const x = c.getContext('2d'), rnd = rng(7), pb = B / 5, [r0, g0, b0] = rgb('#c8a67a');
  for (let i = 0; i < 5; i++) {
    const naad = Math.floor(rnd() * H);
    for (const [y0, y1] of [[0, naad], [naad, H]]) {
      const f = 0.9 + rnd() * 0.2;
      x.fillStyle = `rgb(${Math.min(255, r0 * f) | 0},${Math.min(255, g0 * f) | 0},${Math.min(255, b0 * f) | 0})`;
      x.fillRect(i * pb, y0, pb, y1 - y0);
      // nerf: dunne, iets donkerdere strepen in de lengte
      x.strokeStyle = 'rgba(90,60,30,0.10)'; x.lineWidth = 1;
      for (let n = 0; n < 7; n++) { const nx = i * pb + 6 + rnd() * (pb - 12); x.beginPath(); x.moveTo(nx, y0); x.lineTo(nx + (rnd() - 0.5) * 6, y1); x.stroke(); }
    }
    x.fillStyle = 'rgba(60,40,20,0.55)';
    x.fillRect(i * pb, 0, 2, H); x.fillRect(i * pb, naad, pb, 2);
  }
  const m = new THREE.MeshStandardMaterial({ map: canvasTextuur(c, true), roughness: 0.62, metalness: 0 });
  matCache.set('vloer', m);
  return m;
}

function rng(seed) {
  return function () {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function rgb(hex) { const h = hex.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); }

function canvasTextuur(canvas, kleur) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = kleur ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/* Dakpannen: 4 pannen breed (1,2 m) en 3 rijen hoog (1,0 m) per tegel. Bovenin elke rij
   de schaduw van de rij erboven, onderin een licht randje, en over de breedte het profiel. */
function panMateriaal(kleur, rollen) {
  const key = 'pan|' + kleur + '|' + rollen;
  if (matCache.has(key)) return matCache.get(key);
  const N = 512, KOL = 4, RIJ = 3, tw = N / KOL, th = N / RIJ;
  const kc = document.createElement('canvas'), hc = document.createElement('canvas');
  kc.width = kc.height = hc.width = hc.height = N;
  const kx = kc.getContext('2d'), hx = hc.getContext('2d');
  const kd = kx.createImageData(N, N), hd = hx.createImageData(N, N);
  const [r0, g0, b0] = rgb(kleur), rnd = rng(11);
  const tint = Array.from({ length: KOL * RIJ }, () => 1 + (rnd() - 0.5) * 0.16);
  for (let py = 0; py < N; py++) {
    const rij = Math.min(RIJ - 1, Math.floor(py / th)), v = (py - rij * th) / th;
    const vs = v < 0.16 ? 0.42 + 0.58 * Math.pow(v / 0.16, 0.6) : (v > 0.94 ? 1.12 : 1);
    const hv = v < 0.16 ? v / 0.16 : 1;
    for (let px = 0; px < N; px++) {
      const kol = Math.min(KOL - 1, Math.floor(px / tw)), u = (px - kol * tw) / tw;
      const golf = 0.5 + 0.5 * Math.cos(2 * Math.PI * rollen * (u - 0.25));
      const naad = u < 0.014 || u > 0.986 ? 0.6 : 1;
      const f = vs * (0.78 + 0.22 * golf) * naad * tint[rij * KOL + kol] * (0.97 + rnd() * 0.06);
      const i = (py * N + px) * 4;
      kd.data[i] = Math.min(255, r0 * f); kd.data[i + 1] = Math.min(255, g0 * f); kd.data[i + 2] = Math.min(255, b0 * f); kd.data[i + 3] = 255;
      const h = 255 * (0.2 + 0.8 * golf) * hv * (naad < 1 ? 0.4 : 1);
      hd.data[i] = hd.data[i + 1] = hd.data[i + 2] = h; hd.data[i + 3] = 255;
    }
  }
  kx.putImageData(kd, 0, 0); hx.putImageData(hd, 0, 0);
  const m = new THREE.MeshStandardMaterial({ map: canvasTextuur(kc, true), bumpMap: canvasTextuur(hc, false), bumpScale: 1.2, roughness: 0.8, metalness: 0 });
  matCache.set(key, m);
  return m;
}

/* Baksteen in halfsteens verband: 1,1 m breed en 0,5 m hoog per tegel. Neutrale kleur:
   de gevel van de klant kennen we niet. */
function steenMateriaal() {
  if (matCache.has('steen')) return matCache.get('steen');
  const B = 512, H = 233, c = document.createElement('canvas');
  c.width = B; c.height = H;
  const x = c.getContext('2d'), rnd = rng(3), laag = H / 8, steen = B / 5;
  x.fillStyle = '#bdb6ac'; x.fillRect(0, 0, B, H);
  for (let r = 0; r < 8; r++) {
    const off = r % 2 ? steen / 2 : 0;
    for (let i = -1; i < 6; i++) {
      const f = 0.86 + rnd() * 0.24, [rr, gg, bb] = rgb('#8a6253');
      x.fillStyle = `rgb(${rr * f | 0},${gg * f | 0},${bb * f | 0})`;
      x.fillRect(i * steen + off + 2, r * laag + 2, steen - 5, laag - 5);
    }
  }
  const m = new THREE.MeshStandardMaterial({ map: canvasTextuur(c, true), roughness: 0.92 });
  matCache.set('steen', m);
  return m;
}

/* Omgeving voor reflecties: een luchtkoepel met een zon, zodat het glas de lucht
   weerspiegelt. Hoort bij één renderer, dus per renderer apart. */
const envCache = new WeakMap();
function omgeving(renderer) {
  if (envCache.has(renderer)) return envCache.get(renderer);
  const s = new THREE.Scene(), g = new THREE.SphereGeometry(10, 48, 24), pos = g.attributes.position, kl = [], c = new THREE.Color();
  const top = new THREE.Color('#7fa9d4'), hor = new THREE.Color('#eef2f4'), grond = new THREE.Color('#6f6b64');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 10;
    if (y >= 0) c.copy(hor).lerp(top, Math.pow(y, 0.55)); else c.copy(hor).lerp(grond, Math.min(1, -y * 3));
    kl.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(kl, 3));
  s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const zon = new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 7.4, 6.6) }));
  zon.position.set(-4, 6, 5); s.add(zon);
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(s, 0.02).texture;
  pm.dispose();
  envCache.set(renderer, env);
  return env;
}

let luchtTextuur = null;
function lucht() {
  if (luchtTextuur) return luchtTextuur;
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#c5d8e9'); gr.addColorStop(0.65, '#eef1f2'); gr.addColorStop(1, '#f5f1ec');
  x.fillStyle = gr; x.fillRect(0, 0, 4, 256);
  luchtTextuur = new THREE.CanvasTexture(c); luchtTextuur.colorSpace = THREE.SRGBColorSpace;
  return luchtTextuur;
}

/* ---------- geometrie-hulpjes ---------- */
function schaduw(m, werp = true, ontvang = true) { m.castShadow = werp; m.receiveShadow = ontvang; return m; }
function blok(x0, x1, y0, y1, z0, z1, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)), mat);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return schaduw(m);
}
// buitenhelft in de buitenkleur, binnenhelft in de binnenkleur
function tweeLagen(groep, x0, x1, y0, y1, zVoor, diep, buiten, binnen) {
  groep.add(blok(x0, x1, y0, y1, zVoor - diep / 2, zVoor, buiten));
  groep.add(blok(x0, x1, y0, y1, zVoor - diep, zVoor - diep / 2, binnen));
}
// vierhoek; punten tegen de klok in gezien vanaf de zichtbare kant
function vlak(p, uv, mat) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv.flat(), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return schaduw(new THREE.Mesh(g, mat));
}
// vorm in het (z, y)-vlak, dik van xVan tot xTot
function prisma(punten, xVan, xTot, mat, uvSchaal) {
  const s = new THREE.Shape(punten.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: xTot - xVan, bevelEnabled: false });
  g.applyMatrix4(new THREE.Matrix4().set(0, 0, -1, xTot, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1));
  if (uvSchaal) {
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uvSchaal[0], uv.getY(i) * uvSchaal[1]);
  }
  return schaduw(new THREE.Mesh(g, mat));
}
function staaf(lengte, straal, mat) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(straal, straal, lengte, 24), mat);
  m.rotation.z = Math.PI / 2;
  return schaduw(m);
}

/* ---------- het huis: twee dakvlakken, nok, goten, windveren, gevels ---------- */
function bouwHuis(m, k, groep) {
  const X = m.W / 2 + BEELD.dakOverstek, L = m.yR / m.sin, pan = panMateriaal(k.pannen, k.rollen);
  groep.add(vlak([[-X, 0, 0], [X, 0, 0], [X, m.yR, m.zR], [-X, m.yR, m.zR]], [[-X / 1.2, 0], [X / 1.2, 0], [X / 1.2, L], [-X / 1.2, L]], pan));
  groep.add(vlak([[-X, m.yR, m.zR], [X, m.yR, m.zR], [X, 0, 2 * m.zR], [-X, 0, 2 * m.zR]], [[-X / 1.2, L], [X / 1.2, L], [X / 1.2, 0], [-X / 1.2, 0]], pan));
  const nok = staaf(2 * X, 0.11, verf(new THREE.Color(k.pannen).multiplyScalar(0.8).getHexString().replace(/^/, '#'), 0.7));
  nok.position.set(0, m.yR + 0.015, m.zR); groep.add(nok);
  const zink = verf('#6e7275', 0.35, { metalness: 0.55 });
  for (const z of [0.07, 2 * m.zR - 0.07]) { const goot = staaf(2 * X, 0.065, zink); goot.position.set(0, -0.06, z); groep.add(goot); }
  const wit = verf('#efeee9', 0.5);
  for (const x of [-X - 0.035, X]) {
    groep.add(prisma([[0.02, 0.05], [m.zR, m.yR + 0.05], [m.zR, m.yR - 0.2], [0.02, -0.2]], x, x + 0.035, wit));
    groep.add(prisma([[m.zR, m.yR + 0.05], [2 * m.zR - 0.02, 0.05], [2 * m.zR - 0.02, -0.2], [m.zR, m.yR - 0.2]], x, x + 0.035, wit));
  }
  const zW = -0.3, zA = 2 * m.zR + 0.3, top = -zW * m.tan - 0.06, steen = steenMateriaal(), w = m.W / 2;
  groep.add(blok(-w - 0.1, w + 0.1, -0.05, -0.02, zW, 0.03, wit));
  groep.add(blok(-w - 0.1, w + 0.1, -0.05, -0.02, 2 * m.zR - 0.03, zA, wit));
  const o = BEELD.gevelOnder;
  groep.add(vlak([[-w, o, zW], [w, o, zW], [w, top, zW], [-w, top, zW]], [[-w / 1.1, o / 0.5], [w / 1.1, o / 0.5], [w / 1.1, top / 0.5], [-w / 1.1, top / 0.5]], steen));
  const gevel = [[zW, o], [zW, top], [m.zR, m.yR - 0.1], [zA, top], [zA, o]];
  groep.add(prisma(gevel, -w, -w + 0.3, steen, [1 / 1.1, 1 / 0.5]));
  groep.add(prisma(gevel, w - 0.3, w, steen, [1 / 1.1, 1 / 0.5]));
}

/* ---------- de dakkapel (lokale x, de groep schuift naar de plek op het dak) ---------- */
function kader(groep, x0, x1, y0, y1, w, zVoor, diep, buiten, binnen) {
  tweeLagen(groep, x0, x1, y1 - w, y1, zVoor, diep, buiten, binnen);
  tweeLagen(groep, x0, x1, y0, y0 + w, zVoor, diep, buiten, binnen);
  tweeLagen(groep, x0, x0 + w, y0 + w, y1 - w, zVoor, diep, buiten, binnen);
  tweeLagen(groep, x1 - w, x1, y0 + w, y1 - w, zVoor, diep, buiten, binnen);
}

function glas(groep, x0, x1, y0, y1, z) {
  const w = x1 - x0, h = y1 - y0;
  if (w <= 0.01 || h <= 0.01) return;
  const buiten = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glasNu);
  buiten.position.set((x0 + x1) / 2, (y0 + y1) / 2, z); buiten.receiveShadow = true;
  const binnen = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glasBinnen());
  binnen.position.set((x0 + x1) / 2, (y0 + y1) / 2, z - 0.004); binnen.rotation.y = Math.PI;
  groep.add(buiten, binnen);
}

/* Eén kozijn met zijn vakken ({ x0, x1, type }). Tussen twee vakken staat een stijl van
   het kozijn, half aan elke kant van de grens. Geeft de glasvlakken terug, voor de
   draairichting op het vooraanzicht.

   opts.vleugel (alleen het losse kozijn in stap 4; Jasper, 2026-11-24: "kan je de draaikiep
   beter zichtbaar maken"): een vak dat open kan krijgt een eigen raamprofiel dat voor het
   kozijn uitsteekt, met een donkere naad eromheen en een glaslat, zoals een echt kunststof
   draai-kiepraam. Zonder deze optie ligt de vleugel bijna vlak in het kozijn en zie je in
   één kleur geen verschil met vast glas.
   opts.schuifOpen: het schuivende deel van een schuifpui staat voor dit deel open (0 tot 1). */
function kozijn(groep, x0, x1, y0, y1, z, vakken, kb, kn, rb, opts) {
  const fw = BEELD.kozijnBreed, uit = [], o = opts || {};
  kader(groep, x0, x1, y0, y1, fw, z, BEELD.kozijnDiep, kb, kn);
  vakken.forEach((v, j) => {
    const eerste = j === 0, laatste = j === vakken.length - 1, type = v.type;
    // een deur (alleen bij een los kozijn, stap 4) heeft een breder profiel dan een raam
    const deur = type === 'deur-l' || type === 'deur-r', rw = deur ? BEELD.deurBreed : BEELD.raamBreed;
    if (!eerste) tweeLagen(groep, v.x0 - fw / 2, v.x0 + fw / 2, y0 + fw, y1 - fw, z, BEELD.kozijnDiep, kb, kn);
    let gx0 = eerste ? x0 + fw : v.x0 + fw / 2, gx1 = laatste ? x1 - fw : v.x1 - fw / 2, gy0 = y0 + fw, gy1 = y1 - fw;
    if (type !== 'vast') {
      // de vleugel is een eigen groep, zodat een schuifdeur als geheel opzij kan
      const vl = new THREE.Group();
      groep.add(vl);
      let voor = z + 0.006;
      if (o.vleugel) {
        const naad = 0.007, lat = 0.016;
        kader(groep, gx0, gx1, gy0, gy1, naad + 0.004, z - 0.004, 0.06, NAAD, NAAD); // donkere naad tussen kozijn en vleugel
        gx0 += naad; gx1 -= naad; gy0 += naad; gy1 -= naad;
        voor = z + 0.018;
        kader(vl, gx0, gx1, gy0, gy1, rw - lat, voor, 0.087, rb, kn);
        kader(vl, gx0 + rw - lat, gx1 - rw + lat, gy0 + rw - lat, gy1 - rw + lat, lat, voor - 0.012, 0.04, rb, kn); // glaslat, een trede lager
      } else kader(vl, gx0, gx1, gy0, gy1, rw, voor, 0.075, rb, kn);
      // greep aan de binnenkant, tegenover de scharnieren
      const greep = verf('#d6d9dc', 0.3, { metalness: 0.6 });
      let hx = (gx0 + gx1) / 2, hy = (gy0 + gy1) / 2;
      if (type === 'draaikiep-l' || type === 'draai-l' || type === 'deur-l' || type === 'schuif') hx = gx1 - rw / 2;
      else if (type === 'draaikiep-r' || type === 'draai-r' || type === 'deur-r') hx = gx0 + rw / 2;
      else if (type === 'kiep') hy = gy1 - rw / 2;
      const staand = type !== 'kiep', a = staand ? 0.012 : 0.07, bb = staand ? 0.07 : 0.012;
      if (deur) deurkruk(vl, hx, Math.min(gy0 + 1.0, gy1 - 0.2), voor, z - 0.069, type === 'deur-l' ? -1 : 1, greep);
      else vl.add(blok(hx - a, hx + a, hy - bb, hy + bb, z - 0.1, z - 0.069, greep));
      const breedVleugel = gx1 - gx0;
      gx0 += rw; gx1 -= rw; gy0 += rw; gy1 -= rw;
      glas(vl, gx0, gx1, gy0, gy1, z - 0.03);
      // schuifpui: het schuivende deel staat een stuk open, achter het vaste deel langs
      if (type === 'schuif' && o.schuifOpen) { vl.position.x = breedVleugel * o.schuifOpen; vl.position.z = -0.055; }
    } else {
      kader(groep, gx0, gx1, gy0, gy1, 0.02, z + 0.004, 0.03, kb, kn); // glaslat
      gx0 += 0.02; gx1 -= 0.02; gy0 += 0.02; gy1 -= 0.02;
      glas(groep, gx0, gx1, gy0, gy1, z - 0.03);
    }
    uit.push({ type, gx0, gx1, gy0, gy1 });
  });
  return uit;
}
// de schaduwnaad tussen kozijn en vleugel
const NAAD = new THREE.MeshStandardMaterial({ color: '#14171a', roughness: 0.9, metalness: 0 });

// deurkruk met langschild, binnen en buiten; de kruk wijst naar het scharnier (naar: -1 = links).
// zVoor en zAchter zijn de voor- en achterkant van de deurvleugel: het schild ligt erop.
function deurkruk(groep, hx, hy, zVoor, zAchter, naar, mat) {
  const x0 = Math.min(hx, hx + naar * 0.125) - 0.011, x1 = Math.max(hx, hx + naar * 0.125) + 0.011;
  for (const [vlak, uit] of [[zVoor, 1], [zAchter, -1]]) {
    const z1 = vlak + uit * 0.008, z2 = vlak + uit * 0.05;
    groep.add(blok(hx - 0.019, hx + 0.019, hy - 0.115, hy + 0.115, vlak, z1, mat));
    groep.add(blok(hx - 0.011, hx + 0.011, hy + 0.019, hy + 0.041, z1, z2, mat));
    groep.add(blok(x0, x1, hy + 0.019, hy + 0.041, z2 - uit * 0.018, z2, mat));
  }
}

function bouwDakkapel(d, m, k, groep) {
  const { b, t, y0, zf, y1, zb, yk0, yk1, zk, tan } = m;
  const ov = BEELD.overstek, hb = BEELD.boeideel, tau = BEELD.dakDikte;
  const pg = verf(k.polygoot, 0.4), zij = verf(k.zijkant, 0.55), wit = verf(WIT_BINNEN, 0.9);
  const yTop = y1 - 0.075, zTop = -yTop / tan; // net onder de dakbedekking

  // zijwangen: buitenlaag in de kleur zijkant, binnenlaag wit (aftimmering), binnenlaag
  // loopt door tot de binnenkant van het dak zodat er binnen geen kier zit. De witte laag
  // begint pas achter de kozijnen: de voorkant van de zijwang is over de hele dikte in de
  // kleur zijkant. Tot 2026-11-24 stak de witte laag naar voren en stond er naast een
  // donker kozijn een witte strook.
  const zp = zk - BEELD.kozijnDiep; // binnenkant van de kozijnen
  const buitenVorm = [[zf, y0 - 0.05], [zf, yTop], [zTop, yTop], [zTop, yTop - 0.05]];
  const voorVorm = [[zf, y0 - 0.05], [zf, yTop], [zp, yTop], [zp, -zp * tan - 0.05]];
  const binnenVorm = [[zp, -zp * tan - tau / m.cos], [zp, yTop], [zTop - tau / m.sin, yTop]];
  groep.add(prisma(buitenVorm, -b / 2, -b / 2 + t / 2, zij));
  groep.add(prisma(buitenVorm, b / 2 - t / 2, b / 2, zij));
  groep.add(prisma(voorVorm, -b / 2 + t / 2, -b / 2 + t, zij));
  groep.add(prisma(voorVorm, b / 2 - t, b / 2 - t / 2, zij));
  for (const p of [prisma(binnenVorm, -b / 2 + t / 2, -b / 2 + t, wit), prisma(binnenVorm, b / 2 - t, b / 2 - t / 2, wit)]) groep.add(schaduw(p, false, false));

  // boeideel voor en opzij, daktrim erop, dakbedekking erachter
  groep.add(blok(-b / 2 - ov, b / 2 + ov, y1 - hb, y1, zf + ov - 0.035, zf + ov, pg));
  groep.add(blok(-b / 2 - ov, -b / 2 - ov + 0.035, y1 - hb, y1, zb, zf + ov, pg));
  groep.add(blok(b / 2 + ov - 0.035, b / 2 + ov, y1 - hb, y1, zb, zf + ov, pg));
  groep.add(blok(-b / 2 - ov - 0.006, b / 2 + ov + 0.006, y1 - 0.004, y1 + 0.016, zf + ov - 0.05, zf + ov + 0.012, pg));
  groep.add(blok(-b / 2 - ov + 0.035, b / 2 + ov - 0.035, y1 - 0.07, y1 - 0.025, zb, zf + ov - 0.035, verf('#2a2c2e', 0.92)));

  // onderbord en lood op de pannen
  groep.add(blok(-b / 2 - 0.012, b / 2 + 0.012, y0 - 0.06, yk0, zf - 0.1, zf + 0.03, pg));
  const P = (u, v) => [u, v * m.sin + 0.014 * m.cos, -v * m.cos + 0.014 * m.sin];
  const u0 = -b / 2 - 0.1, u1 = b / 2 + 0.1, v0 = m.s0 - 0.22, v1 = m.s0 + 0.02;
  groep.add(vlak([P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)], [[0, 0], [1, 0], [1, 1], [0, 1]], verf('#5c6062', 0.6)));

  // kozijnen en tussenstukken, van links naar rechts (van buiten gezien)
  const kb = verf(k.buiten, 0.42), kn = verf(k.binnen, 0.5), rb = verf(k.ramen, 0.42), xL = -b / 2 + t;
  const vakken = [];
  let nr = 0;
  for (const dl of m.delen) {
    const x0 = xL + dl.van / 1000, x1 = xL + dl.tot / 1000;
    if (dl.soort === 'tussenstuk') { tweeLagen(groep, x0, x1, yk0, yk1, zk, BEELD.kozijnDiep, kb, kn); continue; }
    const kz = m.kozijnen[nr];
    nr++;
    const lijst = kz ? kz.vakken.map(v => ({ x0: xL + v.van / 1000, x1: xL + v.tot / 1000, type: v.type })) : [{ x0, x1, type: 'vast' }];
    vakken.push(...kozijn(groep, x0, x1, yk0, yk1, zk, lijst, kb, kn, rb));
  }
  return vakken;
}

/* ---------- binnenkant: de zolderkamer ----------
   Sinds 2026-11-17 een hele kamer in plaats van alleen het dakbeschot: houten vloer,
   knieschot, schuine wanden voor en achter, zijwanden, plafond, een diepe vensterbank en
   daglicht dat door de dakkapel op de vloer valt. Uit het formulier: hoogte knieschot en
   hoogte plafond. Alleen beeld: waar de vloer ligt (BEELD.borstwering onder het kozijn), de
   vloer zelf en de diepte van de kamer (het huis is in het model symmetrisch). */
function binnenMaten(d, m) {
  const g = M.getal, dik = BEELD.dakDikte / m.cos;
  const yDak = z => -z * m.tan - dik;             // binnenkant van het voorste dakvlak op diepte z
  const zBij = y => -(y + dik) / m.tan;           // en andersom: de diepte waar het dak op hoogte y zit
  const zp = m.zk - BEELD.kozijnDiep;             // binnenkant van de kozijnen
  const yVloer = m.yk0 - BEELD.borstwering, yBank = m.yk0 - 0.035;
  // knieschot: waar het dak zo hoog boven de vloer zit. Nooit hoger dan de vensterbank en
  // nooit buiten de gevel.
  const hk = klem((g(d.hoogte_knieschot) || BEELD.knieschot * 1000) / 1000, 0.3, yBank - yVloer);
  const zKnie = Math.max(Math.min(zBij(yVloer + hk), -0.34), m.zR + 0.8);
  const yNok = m.yR - dik;
  const hp = klem((g(d.hoogte_plafond) || BEELD.plafond * 1000) / 1000, 1.9, 4);
  let yPlafond = Math.max(yVloer + hp, m.yk1 + 0.1);
  const vlak = yPlafond < yNok - 0.25;            // anders loopt het dak door tot in de nok
  if (!vlak) yPlafond = yNok;
  const xw = m.W / 2 - 0.305;                     // net binnen de gevels van het model
  return { yDak, zBij, zp, yVloer, yBank, zKnie, yKnie: yDak(zKnie), yPlafond, vlak, zPlafond: vlak ? zBij(yPlafond) : m.zR, xw,
    achter: z => 2 * m.zR - z };                  // zelfde punt op het achterste dakvlak
}

function bouwBinnen(m, groep) {
  const bi = m.bi, tau = BEELD.dakDikte, X = bi.xw, V = THREE.Vector2;
  const wit = verf(WIT_BINNEN, 0.92, { side: THREE.DoubleSide }), plafondWit = verf('#f8f7f3', 0.95, { side: THREE.DoubleSide });
  const xi0 = m.xm - m.b / 2 + m.t, xi1 = m.xm + m.b / 2 - m.t, zp = bi.zp;
  const vBij = z => (-z - tau * m.sin) / m.cos;   // plek langs het dakvlak (vanaf de goot) bij diepte z
  const vOnder = vBij(zp), yOnder = vOnder * m.sin - tau * m.cos;
  const yDkPlafond = m.yk1 + 0.01, vBoven = (yDkPlafond + tau * m.cos) / m.sin, zt = -vBoven * m.cos - tau * m.sin;
  const vKnie = vBij(bi.zKnie), vTop = vBij(bi.zPlafond);
  const diep = bi.zKnie < zp - 0.03;              // het knieschot staat voor de kozijnen: diepe vensterbank

  // voorste schuine wand, vanaf het knieschot tot het plafond, met de opening van de dakkapel
  let vorm;
  if (vOnder <= vKnie + 0.01) {
    vorm = new THREE.Shape([new V(-X, vKnie), new V(xi0, vKnie), new V(xi0, vBoven), new V(xi1, vBoven), new V(xi1, vKnie), new V(X, vKnie), new V(X, vTop), new V(-X, vTop)]);
  } else {
    vorm = new THREE.Shape([new V(-X, vKnie), new V(X, vKnie), new V(X, vTop), new V(-X, vTop)]);
    vorm.holes.push(new THREE.Path([new V(xi0, vOnder), new V(xi0, vBoven), new V(xi1, vBoven), new V(xi1, vOnder)]));
  }
  const g = new THREE.ShapeGeometry(vorm);
  const en = new THREE.Vector3(0, m.cos, m.sin);
  g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, m.sin, -m.cos), en).setPosition(en.clone().multiplyScalar(-tau)));
  const schuinVoor = new THREE.Mesh(g, wit);

  // knieschot voor: over de hele breedte, en onder de dakkapel doorgetrokken tot de vensterbank
  const kn = diep
    ? [new V(-X, bi.yVloer), new V(X, bi.yVloer), new V(X, bi.yKnie), new V(xi1, bi.yKnie), new V(xi1, bi.yBank), new V(xi0, bi.yBank), new V(xi0, bi.yKnie), new V(-X, bi.yKnie)]
    : [new V(-X, bi.yVloer), new V(X, bi.yVloer), new V(X, bi.yKnie), new V(-X, bi.yKnie)];
  const knieGeo = new THREE.ShapeGeometry(new THREE.Shape(kn));
  knieGeo.translate(0, 0, bi.zKnie);
  const knie = new THREE.Mesh(knieGeo, wit);

  const zKa = bi.achter(bi.zKnie), zPa = bi.achter(bi.zPlafond), yV = bi.yVloer, yP = bi.yPlafond;
  const uvNul = [[0, 0], [1, 0], [1, 1], [0, 1]];
  // zijwanden: vijfhoek (of zeshoek met een vlak plafond) in het vlak van de gevel
  const zij = [[bi.zKnie, yV], [bi.zKnie, bi.yKnie], [bi.zPlafond, yP]];
  if (bi.vlak) zij.push([zPa, yP]);
  zij.push([zKa, bi.yKnie], [zKa, yV]);

  const delen = [
    [schuinVoor, true, true],
    [knie, false, true],
    // achterste schuine wand en het knieschot daar
    [vlak([[-X, bi.yKnie, zKa], [X, bi.yKnie, zKa], [X, yP, zPa], [-X, yP, zPa]], uvNul, wit), true, true],
    [vlak([[X, yV, zKa], [-X, yV, zKa], [-X, bi.yKnie, zKa], [X, bi.yKnie, zKa]], uvNul, wit), false, true],
    [prisma(zij, -X - 0.01, -X, wit), true, true],
    [prisma(zij, X, X + 0.01, wit), true, true],
    // vloer: planken in de diepte, één tegel is 1 m breed en 2 m lang
    [vlak([[-X, yV, bi.zKnie], [X, yV, bi.zKnie], [X, yV, zKa], [-X, yV, zKa]],
      [[-X, bi.zKnie / 2], [X, bi.zKnie / 2], [X, zKa / 2], [-X, zKa / 2]], vloerMateriaal()), false, true],
    // plinten langs het knieschot en de zijwanden
    [blok(-X, X, yV, yV + 0.07, bi.zKnie - 0.014, bi.zKnie, wit), false, true],
    [blok(-X, -X + 0.014, yV, yV + 0.07, zKa, bi.zKnie, wit), false, true],
    [blok(X - 0.014, X, yV, yV + 0.07, zKa, bi.zKnie, wit), false, true],
    // de dakkapel zelf: borstwering, vensterbank (diep als het knieschot ervoor staat), plafond
    [blok(xi0, xi1, yOnder, m.yk0 - 0.02, zp - 0.02, zp, wit), false, true],
    [blok(xi0 - 0.01, xi1 + 0.01, bi.yBank, m.yk0, (diep ? bi.zKnie : zp - 0.2) - 0.03, zp + 0.01, plafondWit), true, true],
    [blok(xi0, xi1, yDkPlafond, yDkPlafond + 0.02, zt, zp, plafondWit), true, true]
  ];
  if (bi.vlak) delen.push([vlak([[-X, yP, bi.zPlafond], [X, yP, bi.zPlafond], [X, yP, zPa], [-X, yP, zPa]], uvNul, plafondWit), true, true]);
  // Het dak en het plafond houden de zon tegen, de vloer en de wanden vangen hem op: zo valt
  // het licht alleen door de dakkapel naar binnen.
  delen.forEach(([dl, werp, ontvang]) => groep.add(schaduw(dl, werp, ontvang)));
}

/* ---------- licht ---------- */
function lichten(scene, m) {
  const hemi = new THREE.HemisphereLight('#eef3f8', '#8a8178', 0.85);
  const midden = new THREE.Vector3(m.xm, (m.y0 + m.y1) / 2, m.zf);
  const zon = new THREE.DirectionalLight('#fff2df', 2.7);
  zon.position.copy(midden).add(new THREE.Vector3(-3.2, 6.5, 6));
  zon.target.position.copy(midden);
  zon.castShadow = true;
  zon.shadow.mapSize.set(2048, 2048);
  zon.shadow.radius = 3;
  const r = Math.max(m.W / 2 + 1, -m.zR + 1.5, 4), sc = zon.shadow.camera;
  sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 0.5; sc.far = 40;
  zon.shadow.bias = -0.0004; zon.shadow.normalBias = 0.02;
  // binnen: zacht licht van achter de kijker, iets van boven en opzij, zodat de wand met de
  // kozijnen leesbaar blijft en de vlakken van elkaar verschillen
  const binnenlicht = new THREE.DirectionalLight('#fff8ee', 0);
  binnenlicht.position.copy(midden).add(new THREE.Vector3(1.6, 1.2, -5));
  binnenlicht.target.position.copy(midden);
  scene.add(hemi, zon, zon.target, binnenlicht, binnenlicht.target);
  return { hemi, zon, binnenlicht };
}

// binnen: de kamer krijgt zijn licht van de lucht (zacht), van achter de kijker en van de zon
// door het raam; de grond buiten telt niet mee, de warme vloer wel
function binnenModus(sc, aan) {
  const l = sc.licht;
  l.binnenlicht.intensity = aan ? 1.1 : 0;
  l.hemi.groundColor.set(aan ? '#f4eee4' : '#8a8178');
  l.hemi.intensity = aan ? 2.3 : 0.85;
  // de omgeving (lucht boven, donkere grond onder) kleurt buiten het glas en de kozijnen;
  // binnen zou de donkere grond het plafond bruin maken
  sc.scene.environmentIntensity = aan ? 0.12 : 0.6;
}

function bouwScene(d, renderer) {
  const m = maten(d), k = kleuren(d);
  const dl = delen(d, m);
  m.delen = dl.delen;
  m.kozijnen = dl.kozijnen;
  m.bi = binnenMaten(d, m);
  const scene = new THREE.Scene();
  glasNu = glasMateriaal(renderer);
  scene.environment = omgeving(renderer);
  scene.environmentIntensity = 0.6;
  const huis = new THREE.Group(), dakkapel = new THREE.Group(), binnen = new THREE.Group();
  bouwHuis(m, k, huis);
  const vakken = bouwDakkapel(d, m, k, dakkapel);
  dakkapel.position.x = m.xm;
  bouwBinnen(m, binnen);
  scene.add(huis, dakkapel, binnen);
  return { scene, m, k, vakken, huis, licht: lichten(scene, m) };
}

function ruimOp(scene) {
  scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
}

function maakRenderer(opties) {
  const r = new THREE.WebGLRenderer(Object.assign({ antialias: true }, opties));
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.0;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  return r;
}

/* ==========================================================================
   Live bekijken in stap 3
   ========================================================================== */
/* Eén renderer voor het live beeld, in stap 3 (dakkapel) en in stap 4 (los kozijn). Een
   tablet staat maar een paar WebGL-contexten toe en de aanzichten in stap 6 hebben er al
   een. Het canvas verhuist daarom mee naar de stap die open staat (toonLive); wat = wat er
   nu op staat, zicht = de stand waarin het andere beeld is achtergelaten. */
const live = { klaar: false, wat: 'dakkapel', doek: null, zicht: {} };

function standen(m) {
  const c = new THREE.Vector3(m.xm, (m.y0 + m.y1) / 2, m.zf - 0.3), afst = Math.max(m.W, m.b + 3) * 1.25;
  return {
    midden: c,
    rondom: c.clone().add(new THREE.Vector3(-0.55, 0.42, 0.95).multiplyScalar(afst)),
    voor: c.clone().add(new THREE.Vector3(0, 0.08, 1).multiplyScalar(afst)),
    links: c.clone().add(new THREE.Vector3(-1, 0.25, 0.25).multiplyScalar(afst)),
    rechts: c.clone().add(new THREE.Vector3(1, 0.25, 0.25).multiplyScalar(afst)),
    binnen: binnenCamera(m),
    binnenDoel: new THREE.Vector3(m.xm, m.yk0 + 0.3, m.zk)
  };
}

// Waar je staat in het binnenaanzicht: op ooghoogte, zo ver van de kozijnen dat de hele
// dakkapel met een stuk vloer en wand in beeld is, maar altijd binnen de kamer en onder het
// dak of het plafond.
const HOEK_BUITEN = 32, HOEK_BINNEN = 58;
function binnenCamera(m) {
  const bi = m.bi, z = Math.max(m.zk - klem(m.b * 0.8 + 1.6, 3.4, 6), bi.achter(bi.zKnie) + 0.45);
  const yDakHier = z < m.zR ? bi.yDak(bi.achter(z)) : bi.yDak(z);
  return new THREE.Vector3(m.xm, Math.min(bi.yVloer + 1.55, bi.yPlafond - 0.2, yDakHier - 0.2), z);
}


export { THREE, OrbitControls, bouwScene, ruimOp, maakRenderer, standen, lucht, binnenModus, HOEK_BUITEN, HOEK_BINNEN };
