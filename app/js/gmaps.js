// Mapa do Google (Maps JavaScript API) com tema escuro. Usa a chave do Maps ou, se vazia, a da Places.
let carregando = null;
export function carregarGoogleMaps(key) {
  if (window.google && window.google.maps && window.google.maps.Map) return Promise.resolve(window.google.maps);
  if (carregando) return carregando;
  carregando = new Promise((ok, falha) => {
    const cb = '__radarMaps' + Date.now();
    window[cb] = () => { ok(window.google.maps); delete window[cb]; };
    const avisar = (nome) => { if (window.__radarMapsAuthErro) return; window.__radarMapsAuthErro = nome || 'AuthFailure'; document.dispatchEvent(new CustomEvent('radar-maps-erro', { detail: window.__radarMapsAuthErro })); };
    window.gm_authFailure = () => avisar(window.__radarMapsUltimo);
    // O Google só escreve o motivo no console (ex.: BillingNotEnabledMapError). Captura para explicar e cair no mapa aberto.
    const orig = console.error.bind(console);
    console.error = (...a) => { const m = String(a[0] || '').match(/([A-Za-z]+MapError)/); if (m) { window.__radarMapsUltimo = m[1]; if (/Billing|ApiNotActivated|Referer|InvalidKey|ApiTargetBlocked|ExpiredKey|MissingKey/.test(m[1])) avisar(m[1]); } orig(...a); };
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&callback=${cb}&language=pt-BR&region=BR&loading=async&v=weekly`;
    s.async = true;
    s.onerror = () => { carregando = null; s.remove(); falha(new Error('Não consegui carregar o Google Maps. Confira a internet.')); };
    document.head.append(s);
  });
  return carregando;
}

export const ESTILO_ESCURO = [
  { elementType: 'geometry', stylers: [{ color: '#141416' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#939bae' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0a0d18' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: '#30384f' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#c5cad6' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#1f2538' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#171c2c' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#30384f' }] },
  { featureType: 'road.highway', elementType: 'labels.text.fill', stylers: [{ color: '#c5cad6' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#060811' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#5f6a85' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#0e1220' }] }
];
