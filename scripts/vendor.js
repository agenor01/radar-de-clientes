// Copia as bibliotecas para app/vendor e gera o pacote de ícones (lucide, licença ISC).
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), nm = p => path.join(root, 'node_modules', p), out = p => path.join(root, 'app', 'vendor', p);
const cp = (a, b) => { fs.mkdirSync(path.dirname(out(b)), { recursive: true }); fs.copyFileSync(nm(a), out(b)); };
cp('@supabase/supabase-js/dist/umd/supabase.js', 'supabase.js');
cp('leaflet/dist/leaflet.js', 'leaflet/leaflet.js');
cp('leaflet/dist/leaflet.css', 'leaflet/leaflet.css');
cp('three/build/three.module.js', 'three/three.module.js');
cp('three/build/three.core.js', 'three/three.core.js');
for (const f of fs.readdirSync(nm('@fontsource-variable/inter/files')).filter(f => /latin-(ext-)?wght-normal\.woff2$/.test(f))) cp('@fontsource-variable/inter/files/' + f, 'fonts/' + f);
for (const f of fs.readdirSync(nm('@fontsource/jetbrains-mono/files')).filter(f => /latin-(400|500)-normal\.woff2$/.test(f))) cp('@fontsource/jetbrains-mono/files/' + f, 'fonts/' + f);
const l = require('lucide');
const names = ['Search','LayoutDashboard','Columns3','Map','Target','Settings','Bell','FileText','MessageCircle','Plus','Gauge','Globe','AtSign','Phone','Star','X','Check','Sparkles','Camera','RefreshCw','Trash2','ArrowRight','Clock','Users','Cloud','CloudOff','ExternalLink','Download','Upload','LogOut','Play','TrendingUp','AlertTriangle','MapPin','Send','Copy','Wand2','ChevronRight','Filter','Radar','Lock','Smartphone','Zap','Eye','UserPlus','Undo2','CalendarClock','Trophy','DollarSign','Store','Link','Image','Loader','Pencil','Inbox','CircleCheck','CircleX','Hand','Folder'];
const icons = {};
for (const n of names) { if (!l.icons[n]) throw new Error('ícone não existe: ' + n); icons[n.replace(/[A-Z]/g, (c, i) => (i ? '-' : '') + c.toLowerCase()).replace(/(\d)/, '-$1')] = l.icons[n]; }
fs.writeFileSync(out('icons.js'), 'export default ' + JSON.stringify(icons) + ';\n');
console.log('vendor ok,', Object.keys(icons).length, 'ícones');
