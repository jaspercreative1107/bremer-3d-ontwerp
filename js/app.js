/* ==========================================================================
   Funnel "Ontwerp je dakkapel in 3D": vier keuzes, dan de gegevens, dan bedankt.
   Het 3D-model komt uit js/model.js (overgenomen uit de offertemodule).
   ========================================================================== */
import { THREE, OrbitControls, bouwScene, ruimOp, maakRenderer, standen, lucht, binnenModus, HOEK_BUITEN, HOEK_BINNEN } from './model.js';

const CFG = window.BremerOntwerp || {};
const $ = s => document.querySelector(s);
const klem = (v, a, b) => Math.min(b, Math.max(a, v));
const STAPPEN = 5;

const keuze = { breedte: 350, kozijn: 'RAL 9010', zijkant: 'RAL 7016', pannen: 'antraciet' };

// herkomst van de bezoeker, voor de koppeling met Google Ads later
const params = new URLSearchParams(location.search);
const herkomst = {};
['gclid', 'gbraid', 'wbraid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].forEach(k => { if (params.get(k)) herkomst[k] = params.get(k); });

window.dataLayer = window.dataLayer || [];
const meld = (event, extra) => window.dataLayer.push(Object.assign({ event }, extra));

/* ---------- de opname die het model verwacht, uit de keuzes ---------- */
function opname() {
  const gebakken = keuze.pannen === 'rood' || keuze.pannen === 'bruin';
  return {
    breedte: keuze.breedte * 10,          // mm, buitenwerks
    graden_kap: 45,
    kozijnhoogte: 1250,
    kleur_kozijn_buiten: keuze.kozijn,
    kleur_ramen: keuze.kozijn,
    kleur_kozijn_binnen: 'RAL 9016',
    kleur_zijkant: keuze.zijkant,
    kleur_polygoot: keuze.zijkant,
    pannen: gebakken ? 'gebakken' : 'beton',
    pannen_kleur: keuze.pannen
  };
}
const aantalRamen = () => klem(Math.round((keuze.breedte * 10 - 120) / 850), 2, 6);

/* ---------- 3D ---------- */
// de standen uit de offertemodule, iets verder weg zodat er meer van het huis in beeld is
function beeldStanden(m) {
  const st = standen(m);
  st.rondom = st.midden.clone().add(st.rondom.clone().sub(st.midden).multiplyScalar(1.2));
  return st;
}
const doek = $('#doek');
let renderer, camera, controls, sc = null, gesleept = false, t0 = performance.now(), basisHoek = null;

function start3D() {
  try { renderer = maakRenderer({ preserveDrawingBuffer: true }); }
  catch (e) { doek.innerHTML = '<p class="geen-3d">Het 3D-beeld werkt niet op dit apparaat. Je ontwerp krijg je wel in je mail.</p>'; return false; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  doek.appendChild(renderer.domElement);
  camera = new THREE.PerspectiveCamera(HOEK_BUITEN, 1, 0.05, 200);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.maxPolarAngle = Math.PI * 0.6;
  controls.minDistance = 2;
  controls.maxDistance = 22;
  controls.addEventListener('start', () => {
    if (gesleept) return;
    gesleept = true;
    $('#draai-tip').classList.add('weg');
    meld('ontwerp_gedraaid');
  });
  new ResizeObserver(pasMaat).observe(doek);
  pasMaat();
  bouw(true);
  renderer.setAnimationLoop(tik);
  return true;
}

function pasMaat() {
  if (!renderer) return;
  const w = doek.clientWidth, h = doek.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

function bouw(eerste) {
  if (!renderer) return;
  const oud = sc;
  sc = bouwScene(opname(), renderer);
  sc.scene.background = lucht();
  const st = beeldStanden(sc.m);
  if (eerste) {
    camera.position.copy(st.rondom);
  } else {
    // zelfde kijkrichting, afstand meeschalen met de breedte
    const oudSt = oud ? beeldStanden(oud.m) : st;
    const r = st.rondom.distanceTo(st.midden) / oudSt.rondom.distanceTo(oudSt.midden);
    const richting = camera.position.clone().sub(controls.target).multiplyScalar(r);
    camera.position.copy(st.midden).add(richting);
  }
  controls.target.copy(st.midden);
  controls.update();
  if (oud) ruimOp(oud.scene);
}

// zolang de bezoeker niet zelf draait: rustig heen en weer, zodat het beeld leeft
function tik(nu) {
  if (!sc) return;
  if (!gesleept) {
    const v = camera.position.clone().sub(controls.target);
    const sf = new THREE.Spherical().setFromVector3(v);
    if (basisHoek === null) basisHoek = sf.theta;
    sf.theta = basisHoek + Math.sin((nu - t0) / 2600) * 0.32;
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sf));
  }
  controls.update();
  renderer.render(sc.scene, camera);
}

let bouwGepland = false;
function bouwStraks() {
  if (bouwGepland) return;
  bouwGepland = true;
  requestAnimationFrame(() => { bouwGepland = false; bouw(false); });
}

// JPG van het ontwerp in de standaardstand, voor de mail
function foto() {
  if (!renderer || !sc) return null;
  const pos = camera.position.clone(), w = doek.clientWidth, h = doek.clientHeight;
  const st = beeldStanden(sc.m);
  renderer.setSize(960, 640, false);
  camera.aspect = 1.5; camera.updateProjectionMatrix();
  camera.position.copy(st.rondom); camera.lookAt(st.midden);
  renderer.render(sc.scene, camera);
  const url = renderer.domElement.toDataURL('image/jpeg', 0.72);
  camera.position.copy(pos);
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  controls.update();
  return url;
}

/* ---------- de kluis: vier aanzichten op slot ---------- */
const SLOT = '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path class="beugel" d="M10.5 14v-3.5a5.5 5.5 0 0 1 11 0V14"/><rect x="7" y="14" width="18" height="13" rx="3.2" fill="currentColor" stroke="none"/></svg>';

function aanzichten() {
  if (!renderer || !sc) return [];
  const B = 720, H = 480, cam = new THREE.PerspectiveCamera(HOEK_BUITEN, B / H, 0.05, 200);
  const st = standen(sc.m), bst = beeldStanden(sc.m), w = doek.clientWidth, h = doek.clientHeight;
  const lijst = [
    { naam: 'Schuin van voren', pos: bst.rondom, doel: bst.midden },
    { naam: 'Vooraanzicht', pos: st.voor, doel: st.midden },
    { naam: 'Van links', pos: st.links, doel: st.midden },
    { naam: 'Binnenaanzicht', pos: st.binnen, doel: st.binnenDoel, binnen: true }
  ];
  renderer.setSize(B, H, false);
  const uit = lijst.map(a => {
    cam.fov = a.binnen ? HOEK_BINNEN : HOEK_BUITEN; cam.updateProjectionMatrix();
    cam.position.copy(a.pos); cam.lookAt(a.doel);
    binnenModus(sc, !!a.binnen);
    renderer.render(sc.scene, cam);
    return { naam: a.naam, url: renderer.domElement.toDataURL('image/jpeg', 0.8) };
  });
  binnenModus(sc, false);
  renderer.setSize(w, h, false);
  return uit;
}

const naamVan = veld => document.querySelector('[data-veld=' + veld + '] .gekozen').textContent.trim().toLowerCase();
function toonKluis(aan) {
  const kluis = $('#kluis');
  document.querySelector('.app').classList.toggle('op-slot', aan);
  if (!aan) { kluis.hidden = true; return; }
  $('#kluis-sub').textContent = (keuze.breedte / 100).toLocaleString('nl-NL', { minimumFractionDigits: 2 }) + ' m breed · kozijnen ' + naamVan('kozijn') + ' · zijkant ' + naamVan('zijkant');
  $('#kluis-grid').innerHTML = aanzichten().map(a =>
    '<figure class="slot"><img src="' + a.url + '" alt="' + a.naam + '"><span class="slot-ikoon">' + SLOT + '</span><figcaption class="slot-naam">' + a.naam + '</figcaption></figure>').join('');
  kluis.classList.remove('open');
  kluis.hidden = false;
}
function openKluis() {
  const kluis = $('#kluis');
  if (kluis.hidden) return;
  $('#kluis-badge').textContent = 'Ontgrendeld';
  $('#kluis-titel').textContent = 'Je 3D-ontwerp';
  setTimeout(() => kluis.classList.add('open'), 150);
}

/* ---------- stappen ---------- */
let stap = 1;
const volgende = $('#volgende'), terug = $('#terug');
const PIJL = '<svg class="pijl" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

function toonStap(n) {
  stap = n;
  document.querySelectorAll('.stap').forEach(f => f.classList.toggle('actief', +f.dataset.stap === n));
  $('#voortgang-tekst').textContent = 'Stap ' + n + ' van ' + STAPPEN;
  $('#voortgang-vul').style.width = (n / STAPPEN * 100) + '%';
  terug.hidden = n === 1;
  volgende.innerHTML = (n === STAPPEN ? 'Stuur mijn 3D-ontwerp' : 'Volgende') + PIJL;
  $('#intro').hidden = n === STAPPEN || (n > 1 && window.matchMedia('(max-width:860px)').matches);
  toonKluis(n === STAPPEN);
  meld('ontwerp_stap', { stap: n });
  if (n === STAPPEN) setTimeout(() => document.querySelector('[name=voornaam]').focus({ preventScroll: true }), 250);
}

volgende.addEventListener('click', () => { if (stap < STAPPEN) toonStap(stap + 1); else verstuur(); });
// pijltjestoetsen bladeren door de keuzestappen, niet als iemand in een veld of op de schuif zit
document.addEventListener('keydown', e => {
  if ((e.target instanceof Element && e.target.closest('input, textarea, select')) || !$('#bedankt').hidden) return;
  if (e.key === 'ArrowRight' && stap < STAPPEN) { e.preventDefault(); toonStap(stap + 1); }
  if (e.key === 'ArrowLeft' && stap > 1) { e.preventDefault(); toonStap(stap - 1); }
});
terug.addEventListener('click', () => { if (stap > 1) toonStap(stap - 1); });

// breedte
const breedte = $('#breedte');
function toonBreedte() {
  keuze.breedte = +breedte.value;
  const m = (keuze.breedte / 100).toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' m';
  $('#breedte-uit').textContent = m;
  $('#beeld-label').textContent = m + ' breed';
}
breedte.addEventListener('input', () => { toonBreedte(); bouwStraks(); });
breedte.addEventListener('change', () => meld('ontwerp_breedte', { breedte_cm: keuze.breedte }));

// kleurtegels: kiezen en 3D bijwerken; verder gaat de bezoeker zelf met de pijl
document.querySelectorAll('.tegels').forEach(groep => {
  groep.addEventListener('click', e => {
    const t = e.target.closest('.tegel');
    if (!t) return;
    groep.querySelectorAll('.tegel').forEach(x => x.classList.toggle('gekozen', x === t));
    keuze[groep.dataset.veld] = t.dataset.waarde;
    bouw(false);
  });
});

/* ---------- versturen ---------- */
const form = $('#funnel'), fout = $('#fout');

function postcode(v) {
  const m = String(v).toUpperCase().replace(/\s+/g, '').match(/^([1-9]\d{3})([A-Z]{2})$/);
  return m ? m[1] + ' ' + m[2] : null;
}
function telefoon(v) {
  const cijfers = String(v).replace(/[^\d+]/g, '');
  return /^(\+|00)?\d{10,13}$/.test(cijfers) ? cijfers : null;
}

function controleer() {
  const f = form.elements, mis = [];
  const vn = f.voornaam.value.trim(), em = f.email.value.trim();
  const tel = telefoon(f.telefoon.value), pc = postcode(f.postcode.value);
  f.voornaam.classList.toggle('mis', !vn); if (!vn) mis.push('je voornaam');
  const emOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em);
  f.email.classList.toggle('mis', !emOk); if (!emOk) mis.push('een geldig e-mailadres');
  f.telefoon.classList.toggle('mis', !tel); if (!tel) mis.push('een telefoonnummer van 10 cijfers');
  f.postcode.classList.toggle('mis', !pc); if (!pc) mis.push('je postcode (zoals 7913 AB)');
  if (mis.length) {
    fout.textContent = 'Vul nog ' + (mis.length > 1 ? mis.slice(0, -1).join(', ') + ' en ' + mis[mis.length - 1] : mis[0]) + ' in.';
    form.querySelector('.mis').focus();
    return null;
  }
  fout.textContent = '';
  return { voornaam: vn, email: em, telefoon: tel, postcode: pc };
}

async function verstuur() {
  const gegevens = controleer();
  if (!gegevens) return;
  volgende.disabled = true;
  volgende.textContent = 'Even geduld…';
  const aanvraag = Object.assign({}, gegevens, {
    breedte_cm: keuze.breedte,
    aantal_ramen: aantalRamen(),
    kleur_kozijnen: keuze.kozijn,
    kleur_zijkant: keuze.zijkant,
    dakpannen: keuze.pannen,
    pagina: location.href.split('?')[0],
    verstuurd: new Date().toISOString()
  }, herkomst);
  if (CFG.MET_AFBEELDING) aanvraag.ontwerp_afbeelding = foto();

  try {
    if (CFG.AANVRAAG_URL) {
      const r = await fetch(CFG.AANVRAAG_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(aanvraag) });
      if (!r.ok) throw new Error('status ' + r.status);
    } else {
      const lijst = JSON.parse(localStorage.getItem('bremer-test-aanvragen') || '[]');
      lijst.push(Object.assign({}, aanvraag, { ontwerp_afbeelding: aanvraag.ontwerp_afbeelding ? '(afbeelding, ' + Math.round(aanvraag.ontwerp_afbeelding.length / 1024) + ' kB)' : null }));
      localStorage.setItem('bremer-test-aanvragen', JSON.stringify(lijst));
      console.info('[testmodus] aanvraag niet verstuurd, wel bewaard:', aanvraag);
    }
  } catch (e) {
    volgende.disabled = false;
    volgende.innerHTML = 'Stuur mijn 3D-ontwerp' + PIJL;
    fout.textContent = 'Het versturen lukte niet. Probeer het over een minuut nog eens.';
    meld('ontwerp_fout', { fout: String(e && e.message) });
    return;
  }

  meld('ontwerp_aangevraagd', { breedte_cm: keuze.breedte, kleur_kozijnen: keuze.kozijn, kleur_zijkant: keuze.zijkant, dakpannen: keuze.pannen });
  form.hidden = true;
  $('#voortgang').hidden = true;
  $('#intro').hidden = true;
  $('#bedankt-mail').textContent = gegevens.email;
  $('#bedankt').hidden = false;
  openKluis();
}

form.addEventListener('submit', e => { e.preventDefault(); verstuur(); });
form.addEventListener('keydown', e => { if (e.key === 'Enter' && stap === STAPPEN) { e.preventDefault(); verstuur(); } });

toonBreedte();
toonStap(1);
start3D();
