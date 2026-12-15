// Busca de negócios: mapa aberto (OpenStreetMap, grátis) ou Google Places (API New).
import { norm, sleep } from './util.js';
import { store } from './store.js';

export const PRESETS={
 'barbearia':['["shop"="hairdresser"]["hairdresser"~"barber",i]','["shop"="barber"]','["shop"="hairdresser"]["name"~"barb",i]'],
 'salão de beleza':['["shop"="hairdresser"]','["shop"="beauty"]'],
 'estética':['["shop"="beauty"]'],
 'manicure':['["shop"="beauty"]["beauty"~"nails",i]','["name"~"(unha|nail|manicure)",i]["shop"]'],
 'restaurante':['["amenity"="restaurant"]'],
 'pizzaria':['["amenity"~"^(restaurant|fast_food)$"]["cuisine"~"pizza",i]','["amenity"]["name"~"pizz",i]'],
 'hamburgueria':['["amenity"~"^(restaurant|fast_food)$"]["cuisine"~"burger",i]','["amenity"]["name"~"burg",i]'],
 'lanchonete':['["amenity"="fast_food"]'],
 'açaí':['["amenity"="ice_cream"]["name"~"a[cç]a[ií]",i]','["name"~"a[cç]a[ií]",i]["amenity"]','["name"~"a[cç]a[ií]",i]["shop"]'],
 'sorveteria':['["amenity"="ice_cream"]'],
 'padaria':['["shop"="bakery"]'],
 'cafeteria':['["amenity"="cafe"]'],
 'bar':['["amenity"~"^(bar|pub)$"]'],
 'academia':['["leisure"="fitness_centre"]'],
 'pet shop':['["shop"="pet"]','["shop"="pet_grooming"]'],
 'veterinário':['["amenity"="veterinary"]'],
 'oficina mecânica':['["shop"="car_repair"]'],
 'lava-jato':['["amenity"="car_wash"]'],
 'loja de roupas':['["shop"~"^(clothes|boutique)$"]'],
 'loja de calçados':['["shop"="shoes"]'],
 'mercadinho':['["shop"~"^(convenience|supermarket|greengrocer)$"]'],
 'floricultura':['["shop"="florist"]'],
 'ótica':['["shop"="optician"]'],
 'farmácia':['["amenity"="pharmacy"]'],
 'dentista':['["amenity"="dentist"]','["healthcare"="dentist"]'],
 'clínica':['["amenity"~"^(clinic|doctors)$"]'],
 'papelaria':['["shop"="stationery"]'],
 'assistência técnica':['["shop"~"^(mobile_phone|electronics|computer)$"]','["craft"="electronics_repair"]']
};
export const PKEYS = Object.keys(PRESETS);

function filtersFor(term) {
  const t = norm(term);
  const hit = PKEYS.find(k => norm(k) === t) || PKEYS.find(k => norm(k).includes(t) || t.includes(norm(k)));
  if (hit) return { label: hit, f: PRESETS[hit] };
  const safe = t.replace(/[\\"]/g, '').replace(/[.*+?^${}()|[\]]/g, '\\\\$&');
  return { label: term, f: [`["name"~"${safe}",i]["shop"]`, `["name"~"${safe}",i]["amenity"]`, `["name"~"${safe}",i]["craft"]`, `["name"~"${safe}",i]["office"]`] };
}
async function geocode(q) {
  const u = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&accept-language=pt-BR&q=' + encodeURIComponent(q);
  const r = await fetch(u);
  if (!r.ok) throw new Error('Não consegui localizar "' + q + '" (erro ' + r.status + ').');
  const j = await r.json();
  if (!j.length) throw new Error('Não encontrei "' + q + '". Tente "bairro, cidade".');
  let [s, n, w, e] = j[0].boundingbox.map(Number);
  if (n - s < 0.01) { const c = (n + s) / 2; s = c - 0.01; n = c + 0.01; }
  if (e - w < 0.01) { const c = (e + w) / 2; w = c - 0.01; e = c + 0.01; }
  if ((n - s) * (e - w) > 1.2) throw new Error('Essa área é grande demais para o mapa aberto. Busque por uma cidade ou bairro.');
  return { s, n, w, e, city: (j[0].display_name || '').split(',').slice(0, 2).join(',') };
}
const OVERPASS = ['https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://maps.vk.com/osm/tools/overpass/api/interpreter'];
async function overpass(q, status) {
  let last = '';
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < OVERPASS.length; i++) {
      if (round || i) status(`Servidor do mapa ocupado, tentando outro (${round * OVERPASS.length + i + 1} de ${OVERPASS.length * 2})…`);
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 45000);
      try {
        const r = await fetch(OVERPASS[i], { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q), signal: ctl.signal });
        if (r.ok) { const j = await r.json(); if (j && Array.isArray(j.elements)) return j; last = 'resposta inválida'; }
        else last = 'erro ' + r.status;
      } catch (e) { last = e && e.name === 'AbortError' ? 'demorou demais' : 'sem conexão'; }
      finally { clearTimeout(t); }
    }
    if (!round) await sleep(3000);
  }
  throw new Error('Os servidores do mapa aberto estão ocupados agora (' + last + '). Espere alguns minutos e tente de novo, ou use a fonte Google.');
}
export async function buscarOSM(term, place, status) {
  status('Localizando ' + place + '…');
  const g = await geocode(place);
  const { label, f } = filtersFor(term);
  const bb = `${g.s},${g.w},${g.n},${g.e}`;
  const q = `[out:json][timeout:40];(${f.map(x => `nwr${x}(${bb});`).join('')});out center tags 400;`;
  status('Buscando ' + label + ' no mapa aberto…');
  const j = await overpass(q, status);
  const seen = new Set(), out = [];
  for (const el of j.elements || []) {
    const t = el.tags || {};
    if (!t.name) continue;
    const key = norm(t.name); if (seen.has(key)) continue; seen.add(key);
    const addr = [[t['addr:street'], t['addr:housenumber']].filter(Boolean).join(', '), t['addr:suburb'] || t['addr:neighbourhood'], t['addr:city']].filter(Boolean).join(' – ');
    const lat = el.lat ?? el.center?.lat, lng = el.lon ?? el.center?.lon;
    out.push({ id: `osm-${el.type}-${el.id}`, fonte: 'osm', nome: t.name, categoria: label, endereco: addr || g.city, area: place,
      telefone: t.phone || t['contact:phone'] || t['contact:mobile'] || t['contact:whatsapp'] || '',
      site: t.website || t['contact:website'] || t.url || '', social: t['contact:instagram'] || t['contact:facebook'] || '',
      rating: null, reviews: null, lat, lng,
      maps: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(t.name + (lat ? ` ${lat},${lng}` : ' ' + place)) });
  }
  return out;
}
const FIELDS = 'places.id,places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.internationalPhoneNumber,places.websiteUri,places.rating,places.userRatingCount,places.googleMapsUri,places.businessStatus,places.primaryTypeDisplayName,places.location,nextPageToken';
export async function buscarGoogle(term, place, status) {
  const key = store.settings.placesKey;
  if (!key) throw new Error('Coloque a chave da Places API em Ajustes, ou use o mapa aberto.');
  const out = []; let token = '';
  for (let i = 0; i < 3; i++) {
    status(`Buscando no Google (página ${i + 1} de até 3)…`);
    const body = { textQuery: `${term} em ${place}`, languageCode: 'pt-BR', regionCode: 'BR', pageSize: 20 };
    if (token) body.pageToken = token;
    const r = await fetch('https://places.googleapis.com/v1/places:searchText', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELDS }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error('Google recusou a busca: ' + (j.error?.message || ('erro ' + r.status)));
    for (const p of j.places || []) out.push({ id: 'g-' + p.id, fonte: 'google', nome: p.displayName?.text || '(sem nome)', categoria: p.primaryTypeDisplayName?.text || term, endereco: p.formattedAddress || '', area: place,
      telefone: p.internationalPhoneNumber || p.nationalPhoneNumber || '', site: p.websiteUri || '', social: '',
      rating: p.rating ?? null, reviews: p.userRatingCount ?? null, maps: p.googleMapsUri || '', fechado: !!p.businessStatus && p.businessStatus !== 'OPERATIONAL',
      lat: p.location?.latitude ?? null, lng: p.location?.longitude ?? null });
    token = j.nextPageToken;
    if (!token) break;
    await sleep(1200);
  }
  return out;
}
