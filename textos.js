// Konvertall: conversão de textos. Tudo passa por uma lista simples de blocos.
const Textos = (() => {
const ENTRADA = ['txt','md','html','htm','docx','pdf','epub','rtf'], SAIDA = ['pdf','docx','txt','md','html','epub','rtf'];
const LEG = ['srt','vtt'];
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');
const lib = n => lib[n] ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/' + n; s.onload = ok; s.onerror = () => { delete lib[n]; s.remove(); no(Error('Não consegui carregar uma parte do app. Verifique a conexão e tente de novo.')); }; document.head.append(s); });
const plano = runs => runs.map(r => r.t).join('');
const decodifica = buf => { const u = new Uint8Array(buf);
  if (u[0] === 0xff && u[1] === 0xfe) return new TextDecoder('utf-16le').decode(u);
  if (u[0] === 0xfe && u[1] === 0xff) return new TextDecoder('utf-16be').decode(u);
  try { return new TextDecoder('utf-8', {fatal:true}).decode(u); } catch { return new TextDecoder('windows-1252').decode(u); } };

// ---------- HTML -> blocos ----------
const BLOCO = /^(P|DIV|SECTION|ARTICLE|MAIN|HEADER|FOOTER|ASIDE|NAV|FIGURE|FIGCAPTION|H[1-6]|UL|OL|LI|BLOCKQUOTE|PRE|HR|TABLE|DL|DT|DD|BODY|ADDRESS|DETAILS|SUMMARY)$/;
const IGNORA = /^(SCRIPT|STYLE|HEAD|TEMPLATE|NOSCRIPT|IFRAME|OBJECT|SVG|TITLE)$/i;
function deHTML(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html'), out = []; let runs = [], listas = 0;
  const arruma = rs => { const o = [];
    for (const r of rs) { let t = r.t; const ant = o.length ? o[o.length-1].t : '\n';
      if (/[ \n]$/.test(ant)) t = t.replace(/^ +/, ''); if (t) o.push({...r, t}); }
    while (o.length && !(o[o.length-1].t = o[o.length-1].t.replace(/\s+$/, ''))) o.pop();
    return o; };
  const fecha = ctx => { const rs = arruma(runs); runs = []; if (rs.length) { out.push({...ctx, runs: rs}); if (ctx.k === 'li') ctx.k = 'lic'; } };
  const inline = (n, f, ctx) => {
    if (n.nodeType === 3) { runs.push({...f, t: n.data.replace(/[\s\u00a0]+/g, ' ')}); return; }
    if (n.nodeType !== 1 || IGNORA.test(n.tagName)) return;
    const T = n.tagName;
    if (T === 'BR') { runs.push({...f, t: '\n'}); return; }
    if (T === 'IMG') { const s = n.getAttribute('src') || ''; if (/^data:image\/(png|jpe?g|gif|webp);base64,/i.test(s)) { fecha(ctx); out.push({k:'img', src:s, alt:n.alt || ''}); } return; }
    if (BLOCO.test(T)) { fecha(ctx); bloco(n, f, ctx); return; }
    const g = {...f}; if (/^(B|STRONG)$/.test(T)) g.b = 1; if (/^(I|EM|CITE)$/.test(T)) g.i = 1; if (/^(CODE|KBD|SAMP)$/.test(T)) g.c = 1;
    if (T === 'A') { const h = n.getAttribute('href') || ''; if (/^(https?:|mailto:)/i.test(h)) g.h = h; }
    n.childNodes.forEach(c => inline(c, g, ctx)); };
  const bloco = (n, f, ctx) => { const T = n.tagName;
    if (/^H[1-6]$/.test(T)) { const c = {k:'h', n:+T[1]}; n.childNodes.forEach(x => inline(x, f, c)); return fecha(c); }
    if (T === 'HR') return out.push({k:'hr'});
    if (T === 'PRE') { const t = n.textContent.replace(/\n$/, ''); if (t.trim()) out.push({k:'pre', runs:[{t, c:1}]}); return; }
    if (T === 'UL' || T === 'OL') { const id = ++listas, nv = (ctx.nv ?? -1) + 1; let i = +(n.getAttribute('start') || 1);
      for (const li of n.children) { if (li.tagName !== 'LI') { bloco(li, f, {...ctx, nv}); continue; }
        const c = {k:'li', o:T === 'OL', nv, num:i++, id}; li.childNodes.forEach(x => inline(x, f, c)); fecha(c); } return; }
    if (T === 'TABLE') { const rows = [...n.rows].map(r => [...r.cells].map(c => { const s = runs; runs = []; const alvo = out.length;
        c.childNodes.forEach(x => inline(x, f, {k:'p'})); fecha({k:'p'});
        const rs = []; out.splice(alvo).forEach(b => { if (b.runs) { if (rs.length) rs.push({t:'\n'}); rs.push(...b.runs); } }); runs = s; return rs; })).filter(r => r.length);
      if (rows.length) out.push({k:'tab', rows}); return; }
    const c = T === 'BLOCKQUOTE' ? {k:'q'} : {...ctx, k: ctx.k};
    n.childNodes.forEach(x => inline(x, f, c)); fecha(c); if (ctx.k === 'li' && c.k === 'lic') ctx.k = 'lic'; };
  bloco(doc.body, {}, {k:'p'}); return out;
}

// ---------- leitores ----------
const deTxt = t => t.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/).map(p => p.replace(/^\n+|\s+$/g, '')).filter(Boolean).map(p => ({k:'p', runs:[{t:p}]}));
function deRTF(s) {
  const out = []; let runs = [], pilha = [], e = {b:0,i:0,uc:1,pula:0}, come = 0;
  const poe = t => { if (e.pula) return; const u = runs[runs.length-1]; if (u && !!u.b === !!e.b && !!u.i === !!e.i) u.t += t; else runs.push({t, b:e.b, i:e.i}); };
  const par = () => { if (plano(runs).trim()) out.push({k:'p', runs}); runs = []; };
  const re = /\\([a-z]+)(-?\d+)? ?|\\'([0-9a-f]{2})|\\([^a-z])|([{}])|[\r\n]+|([^\\{}\r\n]+)/gi; let m;
  const cp = new TextDecoder('windows-1252');
  while ((m = re.exec(s))) {
    if (m[5] === '{') { pilha.push({...e}); come = 0; } else if (m[5] === '}') { e = pilha.pop() || e; come = 0; }
    else if (m[3]) { if (come) come--; else poe(cp.decode(new Uint8Array([parseInt(m[3], 16)]))); }
    else if (m[4]) { if (m[4] === '*') e.pula = 1; else if (m[4] === '~') poe(' '); else if ('\\{}'.includes(m[4])) poe(m[4]); else if (m[4] === '\n' || m[4] === '\r') { if (!e.pula) par(); } }
    else if (m[6]) { let t = m[6]; if (come) { const k = Math.min(come, t.length); t = t.slice(k); come -= k; } if (t) poe(t); }
    else if (m[1]) { const w = m[1], v = m[2];
      if (/^(fonttbl|colortbl|stylesheet|info|pict|header|footer|headerl|headerr|footerl|footerr|themedata|datastore|listtable|listoverridetable|fldinst|object)$/.test(w)) e.pula = 1;
      else if (e.pula && w !== 'uc') continue;
      else if (w === 'par' || w === 'sect' || w === 'row') par(); else if (w === 'line') poe('\n'); else if (w === 'tab' || w === 'cell') poe('\t');
      else if (w === 'b') e.b = v === '0' ? 0 : 1; else if (w === 'i') e.i = v === '0' ? 0 : 1; else if (w === 'plain') e.b = e.i = 0;
      else if (w === 'uc') e.uc = +v; else if (w === 'u') { poe(String.fromCharCode((+v + 65536) % 65536)); come = e.uc; }
      else { const x = {emdash:'—',endash:'–',lquote:'‘',rquote:'’',ldblquote:'“',rdblquote:'”',bullet:'•'}[w]; if (x) poe(x); } }
  }
  par(); return out;
}
async function dePDF(buf, prog) {
  await lib('pdf.min.js'); pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  let pdf; try { pdf = await pdfjsLib.getDocument({data:buf, isEvalSupported:false}).promise; }
  catch (e) { throw Error(e.name === 'PasswordException' ? 'Este PDF tem senha. Remova a senha antes de converter.' : 'Não consegui abrir este PDF. O arquivo pode estar corrompido.'); }
  const linhas = [], tam = {};
  for (let p = 1; p <= pdf.numPages; p++) {
    const tc = await (await pdf.getPage(p)).getTextContent(); let l = null;
    for (const it of tc.items) { if (it.str === undefined) continue;
      const y = it.transform[5], x = it.transform[4], h = Math.round(Math.hypot(it.transform[2], it.transform[3]) * 2) / 2;
      if (!l || Math.abs(l.y - y) > Math.max(2, l.h * .5)) { if (!it.str.trim()) continue; l = {t:'', y, x, h, p, fim:x}; linhas.push(l); }
      else if (x - l.fim > h * .15 && !/\s$/.test(l.t) && !/^\s/.test(it.str)) l.t += ' ';
      l.t += it.str; l.fim = x + it.width; tam[h] = (tam[h] || 0) + it.str.length; }
    prog(p / pdf.numPages * .8); }
  if (!linhas.length) throw Error('Este PDF só tem imagens (parece escaneado), então não há texto para extrair.');
  const corpo = +Object.entries(tam).sort((a, b) => b[1] - a[1])[0][0], out = []; let ant = null, larg = Math.max(...linhas.map(l => l.fim));
  for (const l of linhas) { const t = l.t.trim(); if (!t) continue;
    const tit = l.h > corpo * 1.15 && t.length < 160, b = out[out.length-1];
    const salto = ant && ant.p === l.p ? ant.y - l.y : 0, novaPag = ant && ant.p !== l.p;
    const item = /^([•▪◦‣–-]|\d{1,3}[.)])\s/.test(t);
    const junta = b && ant && !item && b.tit === tit && Math.abs(ant.h - l.h) < 1 && (novaPag ? !/[.!?:]$/.test(ant.t.trim()) : salto > 0 && salto < l.h * 1.75) && (tit || ant.fim > larg * .72);
    if (junta) b.runs[0].t = /[a-zà-ú]-$/i.test(b.runs[0].t) ? b.runs[0].t.slice(0, -1) + t : b.runs[0].t + ' ' + t;
    else if (tit) out.push({k:'h', n: l.h > corpo * 1.6 ? 1 : l.h > corpo * 1.3 ? 2 : 3, tit, runs:[{t}]});
    else { const m = /^[•▪◦‣]\s+(.*)/.exec(t); out.push(m ? {k:'li', o:false, nv:0, num:1, id:1, tit, runs:[{t:m[1]}]} : {k:'p', tit, runs:[{t}]}); }
    ant = l; }
  return out;
}
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(0, u.subarray(i, i + 32768)); return btoa(s); };
async function deEPUB(buf) {
  await lib('jszip.min.js'); const z = await JSZip.loadAsync(buf), xml = async p => new DOMParser().parseFromString(await z.file(p).async('string'), 'application/xml');
  if (z.file('META-INF/encryption.xml') && /EncryptedData/.test(await z.file('META-INF/encryption.xml').async('string')) && z.file('META-INF/rights.xml')) throw Error('Este EPUB tem proteção DRM e não pode ser convertido.');
  const opf = (await xml('META-INF/container.xml')).getElementsByTagNameNS('*', 'rootfile')[0].getAttribute('full-path'), base = opf.replace(/[^/]*$/, ''), d = await xml(opf);
  const res = (de, p) => decodeURIComponent(new URL(p, 'http://x/' + de).pathname.slice(1)), itens = {};
  for (const i of d.getElementsByTagNameNS('*', 'item')) itens[i.getAttribute('id')] = i; const out = [];
  for (const r of d.getElementsByTagNameNS('*', 'itemref')) { const it = itens[r.getAttribute('idref')]; if (!it || /\bnav\b/.test(it.getAttribute('properties') || '')) continue;
    const cam = res(base, it.getAttribute('href')), f = z.file(cam); if (!f) continue;
    const doc = new DOMParser().parseFromString(await f.async('string'), 'text/html');
    for (const im of doc.querySelectorAll('img[src]')) { const a = z.file(res(cam, im.getAttribute('src'))), x = im.getAttribute('src').split('.').pop().toLowerCase();
      if (a && /^(png|jpe?g|gif|webp)$/.test(x)) im.setAttribute('src', `data:image/${x === 'jpg' ? 'jpeg' : x};base64,` + await a.async('base64')); }
    out.push(...deHTML(doc.documentElement.outerHTML)); }
  return out;
}
async function ler(file, ext, prog) {
  const buf = await file.arrayBuffer();
  if (ext === 'txt') return deTxt(decodifica(buf));
  if (ext === 'md') { await lib('marked.min.js'); return deHTML(marked.parse(decodifica(buf))); }
  if (ext === 'html' || ext === 'htm') return deHTML(decodifica(buf));
  if (ext === 'rtf') return deRTF(new TextDecoder('windows-1252').decode(buf));
  if (ext === 'epub') return deEPUB(buf);
  if (ext === 'pdf') return dePDF(buf, prog);
  await lib('mammoth.browser.min.js');
  try { return deHTML((await mammoth.convertToHtml({arrayBuffer:buf}, {styleMap:["p[style-name='Title'] => h1:fresh","p[style-name='Título'] => h1:fresh","p[style-name='Quote'] => blockquote:fresh"]})).value); }
  catch { throw Error('Não consegui abrir este DOCX. O arquivo pode estar corrompido ou protegido.'); }
}

// ---------- escritores ----------
const paraTxt = bs => bs.map((b, i) => { const t = b.runs ? plano(b.runs) : ''; const n = bs[i+1], cola = /^lic?$/.test(b.k) && n && /^lic?$/.test(n.k) ? '\n' : '\n\n';
  if (b.k === 'img') return ''; if (b.k === 'hr') return '----------\n\n';
  if (b.k === 'tab') return b.rows.map(r => r.map(c => plano(c).replace(/\s+/g, ' ')).join('\t')).join('\n') + '\n\n';
  return (b.k === 'li' ? '  '.repeat(b.nv) + (b.o ? b.num + '. ' : '• ') : b.k === 'lic' ? '  '.repeat(b.nv + 1) : '') + t + cola; }).join('').trim() + '\n';
const mdRuns = rs => rs.map(r => { if (r.c) return '`' + r.t + '`'; let [, a, t, z] = /^(\s*)([\s\S]*?)(\s*)$/.exec(r.t); if (!t) return r.t;
  t = t.replace(/([\\`*_\[\]<])/g, '\\$1').replace(/\n/g, '  \n'); if (r.i) t = `*${t}*`; if (r.b) t = `**${t}**`; if (r.h) t = `[${t}](${r.h.replace(/[()\s]/g, encodeURIComponent)})`; return a + t + z; }).join('');
const paraMd = bs => bs.map((b, i) => { const n = bs[i+1], cola = /^lic?$/.test(b.k) && n?.k === 'li' ? '\n' : '\n\n', rec = '   '.repeat(b.nv || 0);
  if (b.k === 'h') return '#'.repeat(b.n) + ' ' + mdRuns(b.runs).replace(/\s*\n/g, ' ') + '\n\n'; if (b.k === 'hr') return '---\n\n'; if (b.k === 'img') return b.alt ? `*[Imagem: ${b.alt}]*\n\n` : '';
  if (b.k === 'pre') return '```\n' + plano(b.runs) + '\n```\n\n'; if (b.k === 'q') return '> ' + mdRuns(b.runs).replace(/\n/g, '\n> ') + '\n\n';
  if (b.k === 'li') return rec + (b.o ? b.num + '. ' : '- ') + mdRuns(b.runs) + cola; if (b.k === 'lic') return rec + '   ' + mdRuns(b.runs) + cola;
  if (b.k === 'tab') { const w = Math.max(...b.rows.map(r => r.length)), l = r => '| ' + Array.from({length:w}, (_, i) => mdRuns(r[i] || []).replace(/\s*\n/g, ' ').replace(/\|/g, '\\|')).join(' | ') + ' |'; return [l(b.rows[0]), '|' + ' --- |'.repeat(w), ...b.rows.slice(1).map(l)].join('\n') + '\n\n'; }
  return mdRuns(b.runs) + '\n\n'; }).join('').trim() + '\n';
const hRuns = rs => rs.map(r => { let t = esc(r.t).replace(/\n/g, '<br/>'); if (r.c) t = `<code>${t}</code>`; if (r.i) t = `<em>${t}</em>`; if (r.b) t = `<strong>${t}</strong>`; if (r.h) t = `<a href="${esc(r.h)}">${t}</a>`; return t; }).join('');
function paraCorpo(bs, img = b => b.src) { let h = '', pil = [];
  const ate = n => { while (pil.length > n) h += '</li></' + pil.pop().t + '>'; };
  for (const b of bs) {
    if (b.k === 'li') { ate(b.nv + 1); const t = b.o ? 'ol' : 'ul'; if (pil.length === b.nv + 1 && pil[b.nv].id !== b.id) ate(b.nv);
      if (pil.length === b.nv + 1) h += '</li>'; while (pil.length <= b.nv) { pil.push({t, id:b.id}); h += `<${t}${b.o && b.num > 1 ? ` start="${b.num}"` : ''}>`; if (pil.length <= b.nv) h += '<li>'; }
      h += '<li>' + hRuns(b.runs); continue; }
    if (b.k === 'lic') { h += `<p>${hRuns(b.runs)}</p>`; continue; }
    ate(0);
    h += b.k === 'h' ? `<h${b.n}>${hRuns(b.runs)}</h${b.n}>` : b.k === 'hr' ? '<hr/>' : b.k === 'img' ? `<p><img src="${esc(img(b))}" alt="${esc(b.alt)}"/></p>` : b.k === 'pre' ? `<pre><code>${esc(plano(b.runs))}</code></pre>` : b.k === 'q' ? `<blockquote><p>${hRuns(b.runs)}</p></blockquote>`
      : b.k === 'tab' ? '<table>' + b.rows.map(r => '<tr>' + r.map(c => `<td>${hRuns(c)}</td>`).join('') + '</tr>').join('') + '</table>' : `<p>${hRuns(b.runs)}</p>`; h += '\n'; }
  ate(0); return h; }
const CSS = 'body{font:17px/1.6 system-ui,sans-serif;max-width:42rem;margin:2rem auto;padding:0 1rem}img{max-width:100%}table{border-collapse:collapse}td{border:1px solid #999;padding:.35rem .6rem;vertical-align:top}pre{white-space:pre-wrap}blockquote{margin-left:1rem;padding-left:1rem;border-left:2px solid #999}';
const paraHTML = (bs, nome) => `<!doctype html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>${esc(nome)}</title>\n<style>${CSS}</style>\n</head>\n<body>\n${paraCorpo(bs)}</body>\n</html>\n`;
function paraRTF(bs) { const u = s => s.replace(/[\\{}]/g, '\\$&').replace(/\n/g, '\\line ').replace(/\t/g, '\\tab ').replace(/[^\x00-\x7f]/g, c => `\\u${c.charCodeAt(0) > 32767 ? c.charCodeAt(0) - 65536 : c.charCodeAt(0)}?`);
  const rr = rs => rs.map(r => `{${r.b ? '\\b' : ''}${r.i ? '\\i' : ''}${r.c ? '\\f1' : ''} ${u(r.t)}}`).join('');
  return '{\\rtf1\\ansi\\ansicpg1252\\deff0{\\fonttbl{\\f0 Calibri;}{\\f1 Courier New;}}\\fs22\n' + bs.map(b => b.k === 'img' ? '' : b.k === 'hr' ? '\\pard\\brdrb\\brdrs\\par\n' : b.k === 'tab' ? b.rows.map(r => '\\trowd' + r.map((_, i) => `\\clbrdrt\\brdrs\\clbrdrl\\brdrs\\clbrdrb\\brdrs\\clbrdrr\\brdrs\\cellx${Math.round(9000 / r.length * (i + 1))}`).join('') + r.map(c => `\\pard\\intbl ${rr(c)}\\cell`).join('') + '\\row\n').join('')
    : `\\pard\\sa160${b.k === 'h' ? `\\b\\fs${[40,32,28,26,24,22][b.n-1]}` : ''}${b.nv !== undefined ? `\\li${360 * (b.nv + 1)}\\fi-${b.k === 'li' ? 300 : 0}` : ''}${b.k === 'q' ? '\\li500' : ''} ${b.k === 'li' ? u(b.o ? b.num + '. ' : '• ') : ''}${rr(b.runs)}\\par\\b0\\fs22\n`).join('') + '}'; }
const medida = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
const jpg = async src => { const i = await medida(src); if (!i || !i.naturalWidth) return null; const png = /^data:image\/png/i.test(src); let s = src;
  if (!/^data:image\/(png|jpe?g)/i.test(src)) { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); s = c.toDataURL('image/png'); }
  return {src:s, w:i.naturalWidth, h:i.naturalHeight, tipo: png || s !== src ? 'png' : 'jpeg'}; };
const plana = async src => { const i = await medida(src); if (!i || !i.naturalWidth) return null; const m = Math.min(1, 2000 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = i.naturalWidth * m; c.height = i.naturalHeight * m; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); return {src:c.toDataURL('image/jpeg', .9), w:i.naturalWidth, h:i.naturalHeight}; };
async function paraDOCX(bs) {
  await lib('jszip.min.js'); const z = new JSZip(), rels = [], nums = []; let nImg = 0;
  const rel = (tipo, alvo, ext) => { rels.push(`<Relationship Id="r${rels.length + 10}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${tipo}" Target="${esc(alvo)}"${ext ? ' TargetMode="External"' : ''}/>`); return 'r' + (rels.length + 9); };
  const wr = rs => rs.map(r => { const x = `<w:r><w:rPr>${r.h ? '<w:rStyle w:val="Hyperlink"/>' : ''}${r.c ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>' : ''}${r.b ? '<w:b/>' : ''}${r.i ? '<w:i/>' : ''}</w:rPr>` + r.t.split('\n').map(l => l.split('\t').map(p => `<w:t xml:space="preserve">${esc(p)}</w:t>`).join('<w:tab/>')).join('<w:br/>') + '</w:r>'; return r.h ? `<w:hyperlink r:id="${rel('hyperlink', r.h, 1)}">${x}</w:hyperlink>` : x; }).join('');
  const wp = (pr, c) => `<w:p><w:pPr>${pr}</w:pPr>${c}</w:p>`; let corpo = '';
  for (const b of bs) {
    if (b.k === 'h') corpo += wp(`<w:pStyle w:val="Heading${b.n}"/>`, wr(b.runs));
    else if (b.k === 'hr') corpo += wp('<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="999999"/></w:pBdr>', '');
    else if (b.k === 'img') { const i = await jpg(b.src); if (!i) continue; const n = ++nImg, f = `media/i${n}.${i.tipo}`; z.file('word/' + f, i.src.split(',')[1], {base64:true});
      const cx = Math.round(Math.min(i.w * 9525, 5400000)), cy = Math.round(cx * i.h / i.w), id = rel('image', f);
      corpo += wp('', `<w:r><w:drawing><wp:inline><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Imagem ${n}" descr="${esc(b.alt)}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="i${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`); }
    else if (b.k === 'tab') { const w = Math.max(...b.rows.map(r => r.length)), lw = Math.floor(9000 / w);
      corpo += `<w:tbl><w:tblPr><w:tblW w:w="${lw * w}" w:type="dxa"/><w:tblBorders>${['top','left','bottom','right','insideH','insideV'].map(s => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`).join('')}</w:tblBorders></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${lw}"/>`.repeat(w)}</w:tblGrid>` + b.rows.map(r => '<w:tr>' + Array.from({length:w}, (_, i) => `<w:tc><w:tcPr><w:tcW w:w="${lw}" w:type="dxa"/></w:tcPr>${wp('<w:spacing w:after="40"/>', wr(r[i] || []))}</w:tc>`).join('') + '</w:tr>').join('') + '</w:tbl>' + wp('', ''); }
    else if (b.k === 'li') { let i = nums.findIndex(n => n.id === b.id); if (i < 0) i = nums.push({id:b.id, o:b.o, ini:b.num, nv:b.nv}) - 1; corpo += wp(`<w:numPr><w:ilvl w:val="${Math.min(b.nv, 8)}"/><w:numId w:val="${i + 1}"/></w:numPr><w:spacing w:after="60"/>`, wr(b.runs)); }
    else corpo += wp(b.k === 'q' ? '<w:pStyle w:val="Quote"/>' : b.k === 'lic' ? `<w:ind w:left="${720 * (b.nv + 1)}"/>` : '', wr(b.runs)); }
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const lv = (o, i) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${o ? 'decimal' : 'bullet'}"/><w:lvlText w:val="${o ? '%' + (i + 1) + '.' : '•'}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 * (i + 1)}" w:hanging="360"/></w:pPr></w:lvl>`;
  z.file('[Content_Types].xml', H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>');
  z.file('_rels/.rels', H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  z.file('word/_rels/document.xml.rels', H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="r2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>' + rels.join('') + '</Relationships>');
  z.file('word/numbering.xml', H + `<w:numbering ${NS}>` + [0, 1].map(o => `<w:abstractNum w:abstractNumId="${o}"><w:multiLevelType w:val="multilevel"/>${[0,1,2,3,4,5,6,7,8].map(i => lv(o, i)).join('')}</w:abstractNum>`).join('') + nums.map((n, i) => `<w:num w:numId="${i + 1}"><w:abstractNumId w:val="${+n.o}"/>${n.o ? `<w:lvlOverride w:ilvl="${Math.min(n.nv, 8)}"><w:startOverride w:val="${n.ini}"/></w:lvlOverride>` : ''}</w:num>`).join('') + '</w:numbering>');
  z.file('word/styles.xml', H + `<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>` + [40,32,28,26,24,22].map((s, i) => `<w:style w:type="paragraph" w:styleId="Heading${i+1}"><w:name w:val="heading ${i+1}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="280" w:after="100"/><w:outlineLvl w:val="${i}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${s}"/></w:rPr></w:style>`).join('') + '<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="500"/></w:pPr><w:rPr><w:i/></w:rPr></w:style><w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style></w:styles>');
  z.file('word/document.xml', H + `<w:document ${NS} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${corpo}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return z.generateAsync({type:'blob', compression:'DEFLATE'});
}
async function paraEPUB(bs, nome) {
  await lib('jszip.min.js'); const z = new JSZip(); z.file('mimetype', 'application/epub+zip', {compression:'STORE'});
  z.file('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/livro.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  const nv = Math.min(...bs.filter(b => b.k === 'h').map(b => b.n), 9), caps = []; let man = '', nImg = 0;
  for (const b of bs) { if (!caps.length || b.k === 'h' && b.n === nv && caps[caps.length-1].bs.length) caps.push({t:'', bs:[]}); const c = caps[caps.length-1]; if (b.k === 'h' && b.n === nv && !c.t) c.t = plano(b.runs).replace(/\s+/g, ' '); c.bs.push(b); }
  const img = b => { const [, t, d] = /^data:image\/(\w+);base64,(.*)$/s.exec(b.src), f = `i${++nImg}.${t}`; z.file('OEBPS/' + f, d, {base64:true}); man += `<item id="i${nImg}" href="${f}" media-type="image/${t}"/>`; return f; };
  const pag = (t, c) => `<?xml version="1.0" encoding="utf-8"?><!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="pt-BR"><head><title>${esc(t)}</title></head><body>${c}</body></html>`;
  caps.forEach((c, i) => { c.t ||= i ? 'Parte ' + (i + 1) : nome; z.file(`OEBPS/c${i}.xhtml`, pag(c.t, paraCorpo(c.bs, img))); man += `<item id="c${i}" href="c${i}.xhtml" media-type="application/xhtml+xml"/>`; });
  z.file('OEBPS/nav.xhtml', pag('Sumário', `<nav epub:type="toc"><h1>Sumário</h1><ol>${caps.map((c, i) => `<li><a href="c${i}.xhtml">${esc(c.t)}</a></li>`).join('')}</ol></nav>`));
  z.file('OEBPS/livro.opf', `<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">urn:uuid:${crypto.randomUUID()}</dc:identifier><dc:title>${esc(nome)}</dc:title><dc:language>pt-BR</dc:language><meta property="dcterms:modified">${new Date().toISOString().slice(0, 19)}Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${man}</manifest><spine>${caps.map((_, i) => `<itemref idref="c${i}"/>`).join('')}</spine></package>`);
  return z.generateAsync({type:'blob', compression:'DEFLATE', mimeType:'application/epub+zip'});
}
const fontes = {};
async function paraPDF(bs, nome) {
  await lib('jspdf.umd.min.js'); const d = new jspdf.jsPDF({unit:'pt', format:'a4', compress:true}), M = 62, W = 595.28 - 2 * M, FIM = 842 - 62; let y = M;
  const usa = new Set(['normal']); const vê = rs => rs.forEach(r => usa.add((r.b ? 'bold' : '') + (r.i ? 'italic' : '') || 'normal'));
  bs.forEach(b => { if (b.k === 'h') { usa.add('bold'); if (b.runs.some(r => r.i)) usa.add('bolditalic'); } if (b.k === 'q') { usa.add('italic'); if (b.runs.some(r => r.b)) usa.add('bolditalic'); } b.runs && vê(b.runs); b.rows?.flat().forEach(vê); });
  for (const s of usa) { fontes[s] ||= await fetch(`vendor/noto-${s}.ttf`).then(async r => { if (!r.ok) throw Error('Não consegui carregar as fontes do PDF.'); return b64(new Uint8Array(await r.arrayBuffer())); }); d.addFileToVFS(s + '.ttf', fontes[s]); d.addFont(s + '.ttf', 'Noto', s); }
  d.setProperties({title:nome});
  const quebra = (rs, larg, tam, f = {}) => { const ls = [[]]; let x = 0;
    for (const r of rs) { const s = ((r.b || f.b) ? 'bold' : '') + ((r.i || f.i) ? 'italic' : '') || 'normal'; d.setFont('Noto', s); d.setFontSize(tam);
      for (let p of r.t.replace(/\t/g, '    ').split(/(\n| +)/)) { if (!p) continue; if (p === '\n') { ls.push([]); x = 0; continue; } let w = d.getTextWidth(p);
        if (x + w > larg && p.trim()) { if (x) { ls.push([]); x = 0; }
          while (w > larg) { let n = p.length; while (n > 1 && d.getTextWidth(p.slice(0, n)) > larg) n--; ls[ls.length-1].push({t:p.slice(0, n), x:0, s, h:r.h, w:larg}); ls.push([]); p = p.slice(n); w = d.getTextWidth(p); } }
        if (!x && !p.trim() && !f.pre) continue; ls[ls.length-1].push({t:p, x, s, h:r.h, w}); x += w; } }
    return ls; };
  const linha = (l, x, tam) => { for (const p of l) { if (!p.t.trim()) continue; d.setFont('Noto', p.s); d.setFontSize(tam); d.setTextColor(p.h ? '#0b57c4' : '#1a1a1a'); d.text(p.t, x + p.x, y + tam); if (p.h) d.link(x + p.x, y, p.w, tam * 1.3, {url:p.h}); } };
  const cabe = h => { if (y + h > FIM) { d.addPage(); y = M; } };
  for (const b of bs) {
    if (b.k === 'hr') { cabe(20); d.setDrawColor('#999'); d.line(M, y + 8, M + W, y + 8); y += 20; continue; }
    if (b.k === 'img') { const i = await plana(b.src); if (!i) continue; let w = Math.min(i.w * .75, W), h = w * i.h / i.w; if (h > FIM - M) { w *= (FIM - M) / h; h = FIM - M; } cabe(h); d.addImage(i.src, 'JPEG', M, y, w, h); y += h + 12; continue; }
    if (b.k === 'tab') { const n = Math.max(...b.rows.map(r => r.length)), cw = W / n, T = n > 5 ? 8 : 10, L = T * 1.4;
      for (const r of b.rows) { const cs = Array.from({length:n}, (_, i) => quebra(r[i] || [], cw - 10, T)); let resta = Math.max(...cs.map(c => c.length)), ini = 0;
        while (resta > 0) { cabe(L + 10); const q = Math.min(resta, Math.max(1, Math.floor((FIM - y - 10) / L))), h = q * L + 10, y0 = y; d.setDrawColor('#aaaaaa');
          cs.forEach((c, i) => { d.rect(M + i * cw, y0, cw, h); c.slice(ini, ini + q).forEach((l, j) => { y = y0 + 4 + j * L; linha(l, M + i * cw + 5, T); }); }); y = y0 + h; ini += q; resta -= q; } } y += 12; continue; }
    const T = b.k === 'h' ? [22,17,14.5,13,12,11][b.n-1] : b.k === 'pre' ? 9 : 11, L = T * (b.k === 'h' ? 1.3 : 1.5), rec = b.nv !== undefined ? 20 * (b.nv + 1) : b.k === 'q' ? 22 : 0;
    const ls = quebra(b.runs, W - rec, T, {b:b.k === 'h', i:b.k === 'q', pre:b.k === 'pre'}); if (b.k === 'h' && y > M) y += T * .6; cabe(b.k === 'h' ? L * ls.length + 32 : L);
    if (b.k === 'li') { d.setFont('Noto', 'normal'); d.setFontSize(T); d.setTextColor('#1a1a1a'); const m = b.o ? b.num + '.' : '•'; d.text(m, M + rec - 6 - d.getTextWidth(m), y + T); }
    for (const l of ls) { cabe(L); linha(l, M + rec, T); y += L; } y += b.k === 'li' || b.k === 'lic' ? 3 : 7; }
  return d.output('blob');
}

// ---------- legendas ----------
async function legenda(file, de, para) { let t = decodifica(await file.arrayBuffer()).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
  const falas = t.split(/\n{2,}/).map(c => { const m = /(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{3})\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{3})[^\n]*\n([\s\S]*)/.exec(c); if (!m) return null; const f = (h, mi, s, ms) => `${(h || '0').padStart(2, '0')}:${mi.padStart(2, '0')}:${s},${ms}`; return {a:f(m[1], m[2], m[3], m[4]), b:f(m[5], m[6], m[7], m[8]), t:m[9].trim()}; }).filter(f => f && f.t);
  if (!falas.length) throw Error('Não encontrei legendas neste arquivo.');
  const s = para === 'srt' ? falas.map((f, i) => `${i + 1}\n${f.a} --> ${f.b}\n${f.t.replace(/<(?!\/?[biu]>)[^>]*>/g, '')}\n`).join('\n') : para === 'vtt' ? 'WEBVTT\n\n' + falas.map(f => `${f.a.replace(',', '.')} --> ${f.b.replace(',', '.')}\n${f.t}\n`).join('\n') : falas.map(f => f.t.replace(/<[^>]*>/g, '')).join('\n') + '\n';
  return new Blob([s], {type:'text/plain'}); }

async function converte(file, de, para, nome, prog = () => {}) {
  if (LEG.includes(de)) return legenda(file, de, para);
  const bs = await ler(file, de, prog); prog(.85);
  if (!bs.length) throw Error('Não encontrei texto neste arquivo.');
  if (para === 'docx') return paraDOCX(bs); if (para === 'epub') return paraEPUB(bs, nome); if (para === 'pdf') return paraPDF(bs, nome);
  return new Blob([{txt:() => paraTxt(bs), md:() => paraMd(bs), html:() => paraHTML(bs, nome), rtf:() => paraRTF(bs)}[para]()], {type:'text/plain'});
}
return {ENTRADA, SAIDA, LEG, converte, lib};
})();
