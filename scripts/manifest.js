// Gera app/versao.json com o hash de cada arquivo da interface. Rode: node scripts/manifest.js <versao> "notas" (uma novidade por linha)
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const base = path.join(__dirname, '..', 'app'), arquivos = {};
const versao = Number(process.argv[2]); if (!versao) throw new Error('informe a versão (número)');
fs.writeFileSync(path.join(base, 'js', 'versao.js'), `// Gerado por scripts/manifest.js\nexport const VERSAO = ${versao};\nexport const NOTAS = ${JSON.stringify(process.argv[3] || '')};\n`);
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f), rel = path.relative(base, p).split(path.sep).join('/'); if (rel === 'versao.json') continue; fs.statSync(p).isDirectory() ? walk(p) : arquivos[rel] = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'); } })(base);
fs.writeFileSync(path.join(base, 'versao.json'), JSON.stringify({ versao, casca: 1, notas: process.argv[3] || '', arquivos }, null, 1));
console.log('versao', versao, Object.keys(arquivos).length, 'arquivos');
