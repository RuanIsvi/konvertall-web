// Konvertall: interface.
{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const {AUD, VID, AUD_S, VID_S, EDIT} = Midia, {ENTRADA, SAIDA, LEG} = Textos;
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const guarda = { le(k, p) { try { return localStorage.getItem('kv-' + k) ?? p; } catch { return p; } }, poe(k, v) { try { localStorage.setItem('kv-' + k, v); } catch {} } };
const ext = n => (/\.([^.\/]+)$/.exec(n)?.[1] || '').toLowerCase(), base = n => n.replace(/\.[^.]+$/, '');
const tipo = e => AUD.includes(e) ? 'audio' : VID.includes(e) ? 'video' : ENTRADA.includes(e) || LEG.includes(e) ? 'texto' : null;
const COR = {audio:'som', video:'ver', texto:'ler'}, sinal = t => `<svg class="sinal" viewBox="0 0 44 44" aria-hidden="true"><use href="#s-${t}"/></svg>`;
const X = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const peso = n => n < 1e6 ? Math.max(1, Math.round(n / 1e3)) + ' KB' : n < 1e9 ? (n / 1e6).toFixed(1).replace('.', ',') + ' MB' : (n / 1e9).toFixed(2).replace('.', ',') + ' GB';
let tRec; const recado = t => { const r = $('#recado'); r.textContent = t; r.hidden = false; clearTimeout(tRec); tRec = setTimeout(() => r.hidden = true, 5000); };
let ids = 0;

// ---------- tema, abas ----------
const raiz = document.documentElement; if (guarda.le('tema')) raiz.dataset.theme = guarda.le('tema');
$('#tema').onclick = () => { const esc = raiz.dataset.theme ? raiz.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches; raiz.dataset.theme = esc ? 'light' : 'dark'; guarda.poe('tema', raiz.dataset.theme); };
const fundo = () => document.body.classList.toggle('interno', $('#converter').hidden || fila.length > 0);
const ABAS = ['converter','informacoes','cartao'];
function aba(n) { if (!ABAS.includes(n)) n = 'converter'; ABAS.forEach(a => $('#' + a).hidden = a !== n); $$('[data-aba]').forEach(b => b.dataset.aba === n ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); if (location.hash.slice(1) !== n) try { history.replaceState(null, '', '#' + n); } catch {} fundo(); scrollTo(0, 0); if (n === 'cartao') verCartao(); }
$$('[data-aba]').forEach(b => b.onclick = () => aba(b.dataset.aba)); addEventListener('hashchange', () => aba(location.hash.slice(1)));
$('.formas').innerHTML = '';
function formas() { const s = $('.formas'), w = s.clientWidth, h = s.clientHeight; if (!w) return; s.setAttribute('viewBox', `0 0 ${w} ${h}`); const u = Math.min(w * .3, h * .5, 230);
  s.innerHTML = `<rect x="${w - u * 1.02}" y="${-u * .06}" width="${u}" height="${u}" rx="${u * .3}" fill="#2f63f0"/><circle cx="${u * .5}" cy="${h - u * .56}" r="${u * .54}" fill="#ff5b3a"/><path transform="translate(${w - u * 1.45} ${h - u * .72}) scale(${u * .72 / 44})" d="M13 1h13l13 13v21a8 8 0 0 1-8 8H13a8 8 0 0 1-8-8V9a8 8 0 0 1 8-8z" fill="#ffc531"/>`; }
new ResizeObserver(formas).observe($('.formas'));

// ---------- salvar ----------
let baixador = null; const pronto = window.claude?.use ? window.claude.use('downloads').then(d => baixador = d, () => {}) : null;
const PODE = /\.(gif|png|jpe?g|webp|mp4|webm|txt|json|md|docx|pptx|epub|csv|html|svg|pdf|xlsx|zip|mp3|m4a)$/i;
async function empacota(arqs) { await Textos.lib('jszip.min.js'); const z = new JSZip(), usados = new Set(); for (const a of arqs) { let n = a.nome, i = 2; while (usados.has(n)) n = `${base(a.nome)} (${i++}).${ext(a.nome)}`; usados.add(n); z.file(n, a.blob); } return z.generateAsync({type:'blob', compression:'STORE'}); }
async function salva(nome, blob) {
  if (pronto) { await pronto; if (!baixador) return recado('Esta visualização não permite baixar arquivos.');
    if (!PODE.test(nome)) { blob = await empacota([{nome, blob}]); nome = base(nome) + '.zip'; }
    try { await baixador.save({filename:nome, data:blob}); } catch (e) { if (e?.code !== 'declined') recado('Não foi possível baixar o arquivo aqui.'); } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }

// ---------- entrada de arquivos ----------
let destino = 'converter';
$$('[data-abrir]').forEach(b => b.onclick = () => { destino = b.dataset.abrir; const l = destino === 'informacoes' ? EDIT : [...AUD, ...VID, ...ENTRADA, ...LEG]; const a = $('#arq'); a.accept = /iP(hone|ad|od)/.test(navigator.userAgent) ? '' : l.map(e => '.' + e).join(','); a.click(); });
$('#arq').onchange = e => { recebe([...e.target.files].map(f => ({file:f, nome:f.name})), destino); e.target.value = ''; };
addEventListener('dragover', e => { e.preventDefault(); $$('[data-solta]').forEach(s => s.classList.add('alvo')); });
addEventListener('dragleave', e => { if (!e.relatedTarget) $$('[data-solta]').forEach(s => s.classList.remove('alvo')); });
addEventListener('drop', e => { e.preventDefault(); $$('[data-solta]').forEach(s => s.classList.remove('alvo')); if (e.dataTransfer.files.length) recebe([...e.dataTransfer.files].map(f => ({file:f, nome:f.name})), $('#informacoes').hidden ? 'converter' : 'informacoes'); });
function recebe(arqs, onde) { const ok = [], nao = [];
  for (const a of arqs) { a.ext = ext(a.nome); a.tipo = tipo(a.ext); (onde === 'informacoes' ? EDIT.includes(a.ext) : a.tipo) ? ok.push(a) : nao.push(a); }
  if (nao.length) recado(nao.length === 1 ? (nao[0].ext === 'doc' ? 'O formato .doc antigo não é aceito. Salve como .docx e tente de novo.' : `Não trabalho com ${nao[0].ext ? '.' + nao[0].ext : 'esse tipo de arquivo'} ${onde === 'informacoes' ? 'nesta aba' : 'ainda'}.`) : `${nao.length} arquivos de formato não aceito ficaram de fora.`);
  if (!ok.length) return; aba(onde); (onde === 'informacoes' ? maisInfo : maisFila)(ok); }
// arquivos do cartão são relidos na hora, para pegar sempre a versão atual
const abre = async a => { if (!a.handle) return a.file; try { return a.file = await a.handle.getFile(); } catch { throw Error('Não encontrei o arquivo. O cartão ainda está conectado?'); } };

// ---------- converter ----------
let fila = [], rodando = false;
const saidasDe = a => a.tipo === 'audio' ? [['Áudio', AUD_S]] : a.tipo === 'video' ? [['Vídeo', VID_S], ['Só o áudio', a.ext === 'gif' ? [] : AUD_S]] : LEG.includes(a.ext) ? [['Legenda', [...LEG, 'txt'].filter(e => e !== a.ext)]] : [['Texto', SAIDA.filter(e => e !== a.ext && !(a.ext === 'htm' && e === 'html'))]];
function maisFila(arqs) { for (const a of arqs) { const op = saidasDe(a).flatMap(o => o[1]), pref = guarda.le('para-' + (LEG.includes(a.ext) ? 'leg' : a.tipo), {audio:'mp3', video:'mp4', texto:'pdf'}[a.tipo]); fila.push({...a, id:++ids, est:'', para: op.includes(pref) && pref !== a.ext ? pref : op.find(o => o !== a.ext)}); } pintaFila(); }
const metaDe = a => a.est === 'erro' ? a.msg : a.est === 'vai' ? a.fase || 'Na fila' : a.est === 'ok' ? `${peso(a.file.size)} para ${peso(a.blob.size)}${a.noCartao ? '. Salvo no cartão como ' + a.noCartao : ''}${a.aviso ? '. ' + a.aviso.replace(/\.$/, '') : ''}${a.editado ? '. Informações atualizadas' : ''}` : `${a.ext.toUpperCase()}, ${peso(a.file.size)}${a.caminho ? ', no cartão' : ''}`;
function pintaFila() { const tem = fila.length > 0; $('#converter').classList.toggle('compacto', tem); fundo(); $('#converter h1').textContent = tem ? 'Adicionar mais arquivos' : 'Solte seus arquivos aqui'; $('#fila').hidden = $('#opcoes').hidden = !tem;
  $('#fila').innerHTML = fila.map(a => `<li class="item ${COR[a.tipo]}${a.est === 'ok' ? ' pronto' : ''}" data-id="${a.id}">${sinal(a.tipo)}<div><div class="nome" title="${esc(a.nome)}">${esc(a.nome)}</div><div class="meta${a.est === 'erro' ? ' erro' : ''}">${esc(metaDe(a))}</div>${a.est === 'vai' ? `<div class="barra"><i style="width:${(a.p || 0) * 100}%"></i></div>` : ''}</div>
    <select id="para-${a.id}" aria-label="Converter ${esc(a.nome)} para" ${a.est === 'vai' ? 'disabled' : ''}>${saidasDe(a).filter(g => g[1].length).map(([g, l]) => `<optgroup label="${g}">${l.map(e => `<option value="${e}"${e === a.para ? ' selected' : ''}>${e.toUpperCase()}</option>`).join('')}</optgroup>`).join('')}</select>
    <div class="acoes">${editavel(a) ? '<button class="bt leve" data-edita>Editar informações</button>' : ''}${a.est === 'ok' ? '<button class="bt leve" data-baixa>Baixar</button>' : ''}<button class="x" data-tira aria-label="${a.est === 'vai' ? 'Cancelar' : 'Remover'} ${esc(a.nome)}">${X}</button></div></li>`).join('');
  for (const l of $$('[data-op]')) l.hidden = !(l.dataset.op === 'audio' ? fila.some(a => AUD_S.includes(a.para)) : fila.some(a => a.tipo === 'video' && VID_S.includes(a.para)));
  const fal = fila.filter(a => !a.est || a.est === 'erro').length; $('#ir').hidden = !fal && !rodando; $('#ir').disabled = rodando; $('#ir').textContent = rodando ? 'Convertendo' : fal > 1 ? `Converter ${fal} arquivos` : 'Converter'; $('#zip').hidden = fila.filter(a => a.est === 'ok').length < 2; $('#editaTudo').hidden = rodando || fila.filter(editavel).length < 2; $('#limpar').disabled = rodando; }
const editavel = a => a.est === 'ok' && EDIT.includes(a.feito), nomeFeito = a => (a.saida || base(a.nome)) + '.' + a.feito;
// leva os convertidos direto para a aba Informações, sem baixar antes
async function editaFeitos(as) { const novos = []; let alvo = null;
  for (const a of as) { if (a.info && infos.includes(a.info)) { alvo ||= a.info; continue; } const nome = a.noCartao || nomeFeito(a), n = {file:new File([a.blob], nome), nome, origem:a};
    if (a.noCartao) try { n.handle = await a.dir.getFileHandle(a.noCartao); } catch { recado('Não encontrei o arquivo convertido no cartão. Ele ainda está conectado?'); continue; } novos.push(n); }
  if (novos.length) { recebe(novos, 'informacoes'); infos.forEach(i => { if (i.origem) i.origem.info = i; }); } else if (alvo) { aba('informacoes'); escolhe(alvo); }
  const l = as.map(a => a.info).filter(i => infos.includes(i)); if (as.length > 1 && l.length > 1) marca(l); }
const anda = a => { const l = $(`[data-id="${a.id}"]`); if (!l) return; const b = l.querySelector('.barra i'); if (b) b.style.width = (a.p || 0) * 100 + '%'; const m = l.querySelector('.meta'); if (m) m.textContent = (a.fase || 'Convertendo') + (a.p ? ` ${Math.round(a.p * 100)}%` : ''); };
$('#fila').onclick = e => { const a = fila.find(a => a.id == e.target.closest('[data-id]')?.dataset.id); if (!a) return; if (e.target.closest('[data-baixa]')) salva(nomeFeito(a), a.blob); if (e.target.closest('[data-edita]')) editaFeitos([a]); if (e.target.closest('[data-tira]')) { if (a.est === 'vai') { a.sai = 1; if (a.ativo && a.tipo !== 'texto') Midia.cancela(); } fila = fila.filter(b => b !== a); pintaFila(); } };
$('#fila').onchange = e => { const a = fila.find(a => a.id == e.target.closest('[data-id]').dataset.id); a.para = e.target.value; if (a.est !== 'vai') a.est = ''; guarda.poe('para-' + (LEG.includes(a.ext) ? 'leg' : a.tipo), a.para); pintaFila(); };
for (const id of ['qa','qv','res']) { const s = $('#' + id); s.value = guarda.le(id, s.value); if (!s.value) s.selectedIndex = 0; s.onchange = () => { guarda.poe(id, s.value); fila.forEach(a => { if (a.est === 'ok' && a.tipo !== 'texto') a.est = ''; }); pintaFila(); }; }
$('#limpar').onclick = () => { fila = []; pintaFila(); };
$('#editaTudo').onclick = () => editaFeitos(fila.filter(editavel));
$('#zip').onclick = async () => salva('Konvertall.zip', await empacota(fila.filter(a => a.est === 'ok').map(a => ({nome:nomeFeito(a), blob:a.blob}))));
$('#ir').onclick = async () => { const vez = fila.filter(a => !a.est || a.est === 'erro'), op = {qa:$('#qa').value, qv:$('#qv').value, res:$('#res').value}; rodando = true; vez.forEach(a => { a.est = 'vai'; a.p = 0; a.fase = ''; a.noCartao = ''; a.aviso = ''; }); pintaFila();
  for (const a of vez) { if (a.sai) continue; a.ativo = 1; const prog = p => { a.p = p; anda(a); };
    try { const f = await abre(a); a.fase = 'Convertendo'; anda(a);
      const r = a.tipo === 'texto' ? {blob:await Textos.converte(f, a.ext, a.para, base(a.nome), prog)} : await Midia.converte(f, a.ext, a.para, op, prog, t => { a.fase = t; anda(a); });
      if (a.sai) continue; a.blob = r.blob; a.aviso = r.aviso; a.feito = a.para; a.saida = ''; a.editado = 0; if (a.info) { a.info.origem = null; a.info = null; } if (a.dir) a.noCartao = await novoNoCartao(a, base(a.nome), a.para, r.blob); a.est = 'ok'; }
    catch (e) { if (e.cancelado) { a.est = ''; } else { console.warn(e); a.est = 'erro'; a.msg = e.message || 'Algo deu errado neste arquivo.'; } }
    a.ativo = 0; pintaFila(); }
  rodando = false; pintaFila(); };

// ---------- informações ----------
let infos = [], sel = null;
const CA = [['title','Título',6],['artist','Artista',3],['album','Álbum',3],['album_artist','Artista do álbum',3],['composer','Compositor',3],['date','Ano',2],['genre','Gênero',2],['track','Faixa',1],['disc','Disco',1],['comment','Comentário',6]];
const CV = [['title','Título',6],['artist','Artista ou direção',3],['album','Álbum ou coleção',3],['show','Série',2],['season_number','Temporada',2],['episode_sort','Episódio',2],['date','Ano',2],['genre','Gênero',2],['copyright','Direitos autorais',2],['description','Descrição',6],['comment','Comentário',6]];
const campos = a => a.tipo === 'audio' ? CA : CV, semCapa = a => a.tipo === 'video' || /^(wav|aiff?|wma)$/.test(a.ext);
let arrasta = false, marcI = new Set(), vezL = 0, gravando = false;
const lote = () => infos.filter(a => marcI.has(a)), emLote = () => marcI.size > 1, alvos = () => emLote() ? lote().filter(a => a.val) : [sel];
function maisInfo(arqs) { const novos = arqs.map(a => ({...a, id:++ids, saida:base(a.nome)})); infos.push(...novos); novos.length > 1 ? marca(novos) : escolhe(novos[0]); }
const carrega = a => a.prom ||= (async () => { a.lendo = 'Lendo o arquivo';
  try { const r = await Midia.leInfo(await abre(a), a.ext, p => { a.lendo = `Preparando o motor ${Math.round(p * 100)}%`; if ((sel === a || emLote()) && $('#lendo')) $('#lendo').textContent = a.lendo; }); a.orig = r.tags; a.val = {...r.tags}; a.capa = r.capa; a.capaNova = undefined; }
  catch (e) { a.erro = e.message; } a.lendo = ''; })();
// abre um arquivo só
async function escolhe(a) { sel = a; marcI.clear(); vezL++; pintaInfos(); if (!a || a.val || a.erro) return; const p = carrega(a); pintaFicha(); await p; if (sel === a && !emLote()) pintaFicha(); pintaLista(); }
// marca um ou mais arquivos; com dois ou mais, a ficha vira edição em conjunto
async function marca(l) { const v = ++vezL; marcI = new Set(l); if (l.length === 1) sel = l[0]; else if (!l.includes(sel)) sel = l[0] || sel; pintaInfos(); const falta = (l.length ? l : [sel]).filter(a => a && !a.val && !a.erro);
  for (const [i, a] of falta.entries()) { const p = carrega(a); if ($('#lendo')) $('#lendo').textContent = falta.length > 1 ? `Lendo ${i + 1} de ${falta.length} arquivos` : a.lendo; await p; if (v !== vezL) return; } if (falta.length) pintaInfos(); }
const mudou = a => a.val && (a.capaNova !== undefined || campos(a).some(([k]) => (a.val[k] || '') !== (a.orig[k] || '')));
const pintaInfos = () => { $('#semInfo').hidden = infos.length > 0; $('#comInfo').hidden = !infos.length; pintaLista(); pintaFicha(); };
function pintaLista() { if (arrasta) return; const foco = document.activeElement?.id, um = !emLote();
  $('#todosInfo').hidden = infos.length < 2; const t = $('#mTodos'); t.checked = marcI.size === infos.length; t.indeterminate = marcI.size > 0 && marcI.size < infos.length; $('#nMarc').textContent = marcI.size > 1 ? `${marcI.size} selecionados` : 'Selecionar todos';
  $('#listaInfo').innerHTML = infos.map(a => `<div class="linha">${infos.length > 1 ? `<label class="cx"><input type="checkbox" id="mi${a.id}" data-mi="${a.id}"${marcI.has(a) ? ' checked' : ''} aria-label="Selecionar ${esc(a.nome)}"></label>` : ''}<button type="button" class="escolha" data-id="${a.id}" aria-current="${um ? a === sel : marcI.has(a)}">${sinal(a.tipo)}<span><span class="nome" style="display:block">${esc(a.val?.title || a.nome)}</span><span class="meta${a.erro ? ' erro' : ''}">${a.erro ? 'Não foi possível ler' : mudou(a) ? 'Não salvo' : esc(a.val?.artist || a.ext.toUpperCase())}</span></span></button>${infos.length > 1 ? `<button type="button" class="alca" id="al${a.id}" data-al="${a.id}" aria-label="Mover ${esc(a.nome)}. Use as setas para cima e para baixo" title="Arraste para mudar a ordem"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 5h12M2 11h12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>` : ''}</div>`).join('');
  $('#ordena').hidden = infos.length < 2;
  if (/^(mi|al)\d/.test(foco || '')) $('#' + foco)?.focus(); }
$('#listaInfo').onclick = e => { const b = e.target.closest('[data-id]'); if (b && !gravando) escolhe(infos.find(a => a.id == b.dataset.id)); };
// arrastar pela alça: funciona com mouse e com o dedo
$('#listaInfo').onpointerdown = e => { const al = e.target.closest('.alca'); if (!al || gravando || e.button) return; e.preventDefault(); al.focus(); const L = $('#listaInfo'), li = al.closest('.linha'); let y = e.clientY, q = 0; arrasta = true; li.classList.add('indo'); al.setPointerCapture(e.pointerId);
  const poe = () => { const antes = [...L.children].find(x => x !== li && y < (b => b.top + b.height / 2)(x.getBoundingClientRect())) || null; if (antes !== li.nextElementSibling) L.insertBefore(li, antes); };
  const rola = () => { const b = L.getBoundingClientRect(), v = y < b.top + 36 ? -7 : y > b.bottom - 36 ? 7 : 0; if (v) { L.scrollTop += v; poe(); } q = requestAnimationFrame(rola); }; q = requestAnimationFrame(rola);
  const move = ev => { y = ev.clientY; poe(); };
  // o navegador solta a captura quando a linha muda de lugar, então o movimento é ouvido na janela
  const fim = () => { cancelAnimationFrame(q); removeEventListener('pointermove', move); removeEventListener('pointerup', fim); removeEventListener('pointercancel', fim); infos = [...L.children].map(x => infos.find(a => a.id == x.querySelector('.alca').dataset.al)); arrasta = false; pintaLista(); $('#' + al.id)?.focus({preventScroll:true}); };
  addEventListener('pointermove', move); addEventListener('pointerup', fim); addEventListener('pointercancel', fim); };
$('#listaInfo').onkeydown = e => { const al = e.target.closest('.alca'), d = {ArrowUp:-1, ArrowDown:1}[e.key]; if (!al || !d || gravando) return; e.preventDefault(); const i = infos.findIndex(a => a.id == al.dataset.al), j = i + d; if (j < 0 || j >= infos.length) return; [infos[i], infos[j]] = [infos[j], infos[i]]; pintaLista(); };
$('#ordena').onclick = () => { if (gravando) return; infos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', {numeric:true})); pintaLista(); };
$('#listaInfo').onchange = e => { if (gravando) return pintaLista(); const a = infos.find(a => a.id == e.target.dataset.mi), l = lote(); marca(e.target.checked ? infos.filter(b => b === a || l.includes(b)) : l.filter(b => b !== a)); };
$('#mTodos').onchange = e => gravando ? pintaLista() : marca(e.target.checked ? [...infos] : []);
const iguais = (l, f) => l.every(b => f(b) === f(l[0])), campoLote = l => { const k = new Set(['title','track','episode_sort']), a = l.some(b => b.tipo === 'audio'), v = l.some(b => b.tipo === 'video'); return a && v ? CA.filter(c => ['artist','album','date','genre','comment'].includes(c[0])) : (v ? CV : CA).filter(c => !k.has(c[0])); };
function pintaLote() { const f = $('#ficha'), todos = lote(), l = todos.filter(a => a.val), ruins = todos.filter(a => a.erro).length, n = l.length;
  if (todos.some(a => !a.val && !a.erro)) { f.innerHTML = `<h2>${todos.length} arquivos selecionados</h2><p class="aviso" id="lendo">Lendo os arquivos</p>`; return; }
  if (!n) { f.innerHTML = '<h2>Não consegui ler estes arquivos</h2><p class="aviso">Clique em cada um para ver o motivo.</p><div class="fim"><button type="button" class="bt leve" data-f="tira">Remover da lista</button></div>'; return; }
  const cs = l.filter(b => !semCapa(b)), cp = b => b.capaNova === undefined ? b.capa : b.capaNova, c = cs.length && iguais(cs, cp) ? cp(cs[0]) : null; if (f.url) URL.revokeObjectURL(f.url); f.url = c ? URL.createObjectURL(c) : '';
  const cartao = l.every(b => b.handle), algum = l.some(b => b.handle);
  f.innerHTML = `<div class="cab">${cs.length ? `<button type="button" class="capa" data-f="capa" aria-label="Capa para todos">${c ? `<img src="${f.url}" alt="Capa dos selecionados">` : '<svg viewBox="0 0 44 44"><use href="#s-audio"/></svg>'}</button>` : ''}<div><h2>${n} arquivos selecionados</h2><p class="aviso" style="margin-top:4px">O que você preencher vale para todos. Campos em branco com "Vários valores" ficam como estão.</p><div class="acoes">${cs.length ? `<button type="button" class="bt leve" data-f="capa">Mesma capa em todos</button>${cs.some(cp) ? '<button type="button" class="bt leve" data-f="semcapa">Remover capas</button>' : ''}` : ''}${l.every(b => b.tipo === 'audio') ? '<button type="button" class="bt leve" data-f="numera">Numerar faixas</button>' : ''}</div></div></div>
  <div class="grade">${campoLote(l).map(([k, r, w]) => { const ig = iguais(l, b => b.val[k] || ''), v = ig ? l[0].val[k] || '' : '', at = `id="t-${k}" name="${k}"${ig ? '' : ' placeholder="Vários valores"'}`; return `<label class="${w === 6 ? 'c6' : w === 3 ? 'c3' : 'c2'}"><span>${r}</span>${k === 'comment' || k === 'description' ? `<textarea ${at}>${esc(v)}</textarea>` : `<input type="text" ${at} value="${esc(v)}">`}</label>`; }).join('')}</div>
  <p class="aviso${f.erroL ? ' erro' : ''}" id="nota">${esc(f.notaL || `${ruins ? `${ruins} ${ruins > 1 ? 'arquivos não puderam ser lidos e ficam' : 'arquivo não pôde ser lido e fica'} de fora. ` : ''}Para mudar o título de um arquivo, clique no nome dele na lista.`)}</p>
  <div class="fim"><button class="bt" id="gravar">${cartao ? `Salvar ${n} no cartão` : algum ? `Salvar ${n} arquivos` : `Salvar e baixar ${n} (.zip)`}</button>${l.some(b => b.origem) ? '<button type="button" class="bt leve" data-f="volta">Voltar aos convertidos</button>' : ''}<button type="button" class="bt leve" data-f="tira">Remover da lista</button></div>`; f.notaL = ''; f.erroL = 0; }
async function gravaLote() { const l = lote().filter(a => a.val), arqs = [], falhas = [], perd = []; let ok = 0; gravando = true; travaFicha(1);
  for (const [i, b] of l.entries()) { const nota = `Salvando ${i + 1} de ${l.length}${b.handle ? '. Não retire o cartão agora.' : ''}`; $('#nota').textContent = nota; if (!mudou(b)) { if (!b.handle) { arqs.push({nome:b.saida.trim() ? b.saida.trim().replace(/[\\/:*?"<>|]/g, ' ') + '.' + b.ext : b.nome, blob:b.file}); ok++; } continue; }
    const r = await grava(b, () => {}); if (b.erroG) falhas.push(b); else { ok++; if (/não guarda/.test(b.nota)) perd.push(b.ext.toUpperCase()); if (r) arqs.push(r); } pintaLista(); }
  if (arqs.length) await (arqs.length === 1 ? salva(arqs[0].nome, arqs[0].blob) : salva('Konvertall.zip', await empacota(arqs))); gravando = false; const f = $('#ficha'); f.erroL = falhas.length;
  f.notaL = falhas.length ? `${ok} salvos. ${falhas.length > 1 ? 'Falharam' : 'Falhou'}: ${falhas.map(b => b.nome).join(', ')}. ${falhas[0].nota}` : ok ? `${ok} ${ok > 1 ? 'arquivos salvos' : 'arquivo salvo'}.${perd.length ? ` Alguns campos não existem em ${[...new Set(perd)].join(' e ')} e ficaram de fora.` : ''}` : 'Nada mudou nestes arquivos.'; pintaInfos(); }
function pintaFicha() { const f = $('#ficha'), a = sel; if (!a) return; if (emLote()) return pintaLote();
  if (!a.val) { f.innerHTML = `<h2>${esc(a.nome)}</h2><p class="aviso${a.erro ? ' erro' : ''}" id="lendo">${esc(a.erro || a.lendo || '')}</p>${a.erro ? '<div class="fim"><button type="button" class="bt leve" data-f="tira">Remover da lista</button></div>' : ''}`; return; }
  const c = a.capaNova === undefined ? a.capa : a.capaNova; if (a.url) URL.revokeObjectURL(a.url); a.url = c ? URL.createObjectURL(c) : '';
  f.innerHTML = `<div class="cab">${semCapa(a) ? '' : `<button type="button" class="capa" data-f="capa" aria-label="Trocar capa">${c ? `<img src="${a.url}" alt="Capa atual">` : '<svg viewBox="0 0 44 44"><use href="#s-audio"/></svg>'}</button>`}<div><h2 style="overflow-wrap:anywhere">${esc(a.nome)}</h2><div class="acoes">${semCapa(a) ? '' : `<button type="button" class="bt leve" data-f="capa">${c ? 'Trocar capa' : 'Adicionar capa'}</button>${c ? '<button type="button" class="bt leve" data-f="semcapa">Remover</button>' : ''}`}${/\s[-–]\s/.test(base(a.nome)) ? '<button type="button" class="bt leve" data-f="nome">Preencher pelo nome do arquivo</button>' : ''}</div></div></div>
  <div class="grade">${campos(a).map(([k, r, w]) => `<label class="${w === 6 ? 'c6' : w === 3 ? 'c3' : w === 2 ? 'c2' : ''}"><span>${r}</span>${k === 'comment' || k === 'description' ? `<textarea id="t-${k}" name="${k}">${esc(a.val[k] || '')}</textarea>` : `<input type="text" id="t-${k}" name="${k}" value="${esc(a.val[k] || '')}">`}</label>`).join('')}${a.handle ? '' : `<label class="c6"><span>Nome do arquivo (.${a.ext})</span><input type="text" id="t-saida" name="saida" value="${esc(a.saida)}"></label>`}</div>
  <p class="aviso${a.erroG ? ' erro' : ''}" id="nota">${esc(a.nota || (a.handle ? 'Ao salvar, o arquivo do cartão é atualizado.' : a.origem ? 'Ao salvar, você baixa o arquivo convertido já com estas informações.' : 'Ao salvar, você baixa uma cópia atualizada. O original não muda.'))}</p>
  <div class="fim"><button class="bt" id="gravar">${a.handle ? 'Salvar no cartão' : 'Salvar e baixar'}</button>${a.origem ? '<button type="button" class="bt leve" data-f="volta">Voltar aos convertidos</button>' : ''}<button type="button" class="bt leve" data-f="tira">Remover da lista</button></div>`; }
$('#ficha').oninput = e => { const a = sel, k = e.target.name;
  // em conjunto: apagar um campo que tinha valores diferentes devolve o valor original de cada arquivo
  if (emLote()) { const l = alvos(), volta = !e.target.value && !iguais(l, b => b.orig[k] || ''); l.forEach(b => { b.val[k] = volta ? b.orig[k] || '' : e.target.value; b.nota = ''; }); if (volta) e.target.placeholder = 'Vários valores'; return pintaLista(); } if (k === 'saida') a.saida = e.target.value; else a.val[k] = e.target.value; if (a.nota) { a.nota = ''; a.erroG = 0; } pintaLista(); };
const inCapa = document.createElement('input'); inCapa.type = 'file'; inCapa.accept = 'image/*';
inCapa.onchange = async () => { const f = inCapa.files[0], as = alvos().filter(b => !semCapa(b)); inCapa.value = ''; if (!f) return; try { const b = await createImageBitmap(f), m = Math.min(1, 1200 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = b.width * m; c.height = b.height * m; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); const nova = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)); as.forEach(b => { b.capaNova = nova; b.nota = ''; }); pintaFicha(); pintaLista(); } catch { recado('Não consegui abrir essa imagem. Use JPG, PNG ou WebP.'); } };
$('#ficha').onclick = async e => { const f = e.target.closest('[data-f]')?.dataset.f, a = sel; if (!f) return;
  if (f === 'capa') inCapa.click(); if (f === 'semcapa') { alvos().filter(b => !semCapa(b)).forEach(b => b.capaNova = b.capa ? null : undefined); pintaFicha(); pintaLista(); }
  if (f === 'numera') { const l = alvos(); l.forEach((b, i) => { b.val.track = String(i + 1); b.nota = ''; }); pintaLista(); recado(`Faixas numeradas de 1 a ${l.length}, na ordem da lista. Falta salvar.`); }
  if (f === 'nome') { const p = base(a.nome).replace(/^\d{1,3}[\s._-]+(?=\S)/, '').split(/\s[-–]\s/); a.val.artist = p[0].trim(); a.val.title = p.slice(1).join(' - ').trim(); const n = /^(\d{1,3})[\s._-]/.exec(a.nome); if (n && !a.val.track) a.val.track = String(+n[1]); pintaFicha(); pintaLista(); }
  if (f === 'volta') aba('converter');
  if (f === 'tira') { const fora = emLote() ? lote() : [a]; infos = infos.filter(b => !fora.includes(b)); sel = null; marcI.clear(); if (infos.length) escolhe(infos[0]); else pintaInfos(); }
 };
const travaFicha = v => $('#ficha').querySelectorAll('button,input,textarea').forEach(x => x.disabled = !!v);
async function grava(a, nota = t => { if ($('#nota')) $('#nota').textContent = t; }) { a.erroG = 0; nota('Salvando');
  try { const t = {}; for (const [k] of campos(a)) if ((a.val[k] || '') !== (a.orig[k] || '')) t[k] = (a.val[k] || '').trim();
    const r = await Midia.gravaInfo(await abre(a), a.ext, t, a.capaNova, () => {}); let arq = null;
    if (a.handle) { nota('Gravando no cartão. Não retire agora.'); await escreve(a.handle, r.blob); } else arq = {nome:(a.saida.trim().replace(/[\\/:*?"<>|]/g, ' ') || base(a.nome)) + '.' + a.ext, blob:r.blob};
    if (!a.handle) a.file = new File([r.blob], a.nome); if (a.origem) { a.origem.blob = r.blob; a.origem.editado = 1; if (arq) a.origem.saida = base(arq.nome); pintaFila(); } a.orig = {...a.val}; if (a.capaNova !== undefined) { a.capa = a.capaNova; a.capaNova = undefined; }
    const nomes = r.perd.map(k => campos(a).find(c => c[0] === k)?.[1]); a.nota = nomes.length ? `Salvo, mas o formato ${a.ext.toUpperCase()} não guarda: ${nomes.join(', ')}.` : a.handle ? 'Salvo no cartão.' : 'Pronto, cópia atualizada.'; return arq; }
  catch (e) { console.warn(e); a.erroG = 1; a.nota = e.message; } }
$('#ficha').onsubmit = async e => { e.preventDefault(); if (gravando) return; if (emLote()) return gravaLote(); const a = sel; if (!mudou(a) && (a.handle || a.saida === base(a.nome))) { if (a.origem && !a.handle) return salva(a.nome, a.file); return recado('Nada mudou neste arquivo.'); } gravando = true; travaFicha(1); const r = await grava(a); if (r) await salva(r.nome, r.blob); gravando = false; if (sel === a) pintaFicha(); pintaLista(); };

// ---------- cartão SD ----------
const temAPI = 'showDirectoryPicker' in window && window.top === window; let dir = null, itens = [], on = false, permite = false, busca = '', filtro = 'tudo', lendo = false; const marc = new Set();
const banco = f => new Promise((ok, no) => { const r = indexedDB.open('konvertall', 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onerror = () => no(r.error); r.onsuccess = () => { const t = r.result.transaction('k', 'readwrite'), q = f(t.objectStore('k')); t.oncomplete = () => { ok(q.result); r.result.close(); }; }; });
async function escreve(h, blob) { let w; try { w = await h.createWritable(); await w.write(blob); await w.close(); } catch (e) { try { await w?.abort(); } catch {} throw Error(e.name === 'QuotaExceededError' ? 'Não há espaço suficiente no cartão. O original não foi alterado.' : e.name === 'NotAllowedError' ? 'Sem permissão para gravar. O cartão pode estar com a trava de proteção ligada.' : 'Não consegui gravar no cartão. Verifique se ele ainda está conectado.'); } }
async function novoNoCartao(a, nome, e, blob) { let n = `${nome}.${e}`, i = 2; for (;;) { try { await a.dir.getFileHandle(n); n = `${nome} (${i++}).${e}`; } catch (x) { if (x.name === 'NotFoundError') break; if (x.name === 'TypeMismatchError') { n = `${nome} (${i++}).${e}`; continue; } throw Error('Não consegui gravar no cartão. Verifique se ele ainda está conectado.'); } }
  let h; try { h = await a.dir.getFileHandle(n, {create:true}); } catch { throw Error('Não consegui gravar no cartão. Ele pode estar protegido ou desconectado.'); } try { await escreve(h, blob); } catch (x) { try { await a.dir.removeEntry(n); } catch {} throw x; } return n; }
async function varre() { if (lendo) return; lendo = true; const l = []; const anda = async (d, cam) => { for await (const h of d.values()) { if (/^[.$]|^System Volume/.test(h.name)) continue; if (h.kind === 'directory') { try { await anda(h, cam + h.name + '/'); } catch (e) { if (!cam && e.name === 'NotFoundError') throw e; } } else { const e = ext(h.name), t = tipo(e); if (t) l.push({nome:h.name, ext:e, tipo:t, handle:h, dir:d, caminho:cam + h.name}); } if (l.length >= 5000) return; } };
  try { await anda(dir, ''); on = true; itens = l.sort((a, b) => a.caminho.localeCompare(b.caminho, 'pt-BR', {numeric:true})); for (const m of marc) if (!l.some(i => i.caminho === m)) marc.delete(m); } catch { on = false; } lendo = false; pintaCartao(); }
async function olha() { if (!dir || !permite || lendo || document.hidden) return; let ha = true; try { for await (const _ of dir.values()) break; } catch { ha = false; } if (ha && !on) { recado('Cartão conectado.'); await varre(); } else if (!ha && on) { on = false; itens = []; marc.clear(); recado('Cartão desconectado.'); pintaCartao(); } }
setInterval(olha, 2500);
async function conecta() { try { dir = await showDirectoryPicker({id:'cartao', mode:'readwrite'}); permite = true; banco(s => s.put(dir, 'dir')).catch(() => {}); marc.clear(); pintaCartao('Lendo o cartão'); await varre(); } catch (e) { if (e.name !== 'AbortError') recado('O navegador não liberou essa pasta. Escolha outra.'); } }
let visto = false; async function verCartao() { if (!visto && temAPI) { visto = true; try { dir = await banco(s => s.get('dir')) || null; if (dir) permite = await dir.queryPermission({mode:'readwrite'}) === 'granted'; } catch {} } pintaCartao(); if (dir && permite) varre(); }
const visiveis = () => itens.filter(i => (filtro === 'tudo' || i.tipo === filtro) && i.caminho.toLowerCase().includes(busca));
function pintaCartao(espera) { const s = $('#cartao'); if (s.hidden) return; const vazio = (h, p, b) => `<div class="vidro vazio">${sinal('cartao')}<h1>${h}</h1><p>${p}</p>${b}</div>`;
  if (!temAPI) { s.innerHTML = vazio('Direto do cartão SD', window.top !== window ? 'Esta função só funciona no site publicado, aberto no Chrome ou no Edge do computador. Nesta prévia, o navegador não libera o acesso.' : 'Este navegador não permite que um site grave em um cartão. Abra o Konvertall no Chrome ou no Edge do computador. Enquanto isso, você pode escolher os arquivos do cartão pela aba Converter.', ''); return; }
  if (!dir) { s.innerHTML = vazio('Direto do cartão SD', 'Insira o cartão e escolha a unidade dele (também vale pendrive ou pasta). As conversões ficam ao lado do original, e as informações são gravadas no próprio arquivo.', '<button class="bt" data-c="novo">Escolher cartão</button>'); return; }
  if (!permite) { s.innerHTML = vazio('Reconectar cartão', `O navegador pede sua confirmação para voltar a acessar ${esc(dir.name || 'o cartão')}.`, '<div class="fim" style="justify-content:center"><button class="bt" data-c="religa">Permitir acesso</button><button class="bt leve" data-c="novo">Escolher outro</button></div>'); return; }
  const v = visiveis(), foco = document.activeElement?.id; s.innerHTML = `<div class="vidro titulo"><div><h2><span class="ponto${on ? ' on' : ''}"></span>${esc(dir.name && dir.name !== '\\' ? dir.name : 'Cartão')}</h2><p>${espera || (on ? `${itens.length} ${itens.length === 1 ? 'arquivo compatível' : 'arquivos compatíveis'}` : 'Aguardando o cartão ser inserido')}</p></div><div class="acoes"><button class="bt leve" data-c="novo">Trocar</button>${on ? '<button class="bt leve" data-c="varre">Atualizar</button>' : ''}</div></div>
  ${on ? `<div class="vidro lista"><div class="filtros"><input type="text" id="busca" placeholder="Buscar" aria-label="Buscar no cartão" value="${esc(busca)}"><select id="filtro" aria-label="Tipo">${[['tudo','Tudo'],['audio','Áudio'],['video','Vídeo'],['texto','Textos']].map(([k, r]) => `<option value="${k}"${k === filtro ? ' selected' : ''}>${r}</option>`).join('')}</select><button class="bt leve" data-c="todos">${v.length && v.every(i => marc.has(i.caminho)) ? 'Desmarcar' : 'Marcar todos'}</button></div>
  ${v.slice(0, 300).map((i, n) => `<label class="item sel"><input type="checkbox" id="m${n}" data-m="${esc(i.caminho)}"${marc.has(i.caminho) ? ' checked' : ''}>${sinal(i.tipo)}<span style="margin:0;color:inherit;font-size:16px"><span class="nome" style="margin:0;color:inherit;font-size:16px">${esc(i.nome)}</span><span class="meta" style="margin:0">${esc(i.caminho.slice(0, -i.nome.length - 1) || 'Raiz')}</span></span></label>`).join('') || '<p class="aviso" style="padding:12px 16px">Nenhum arquivo encontrado.</p>'}${v.length > 300 ? `<p class="aviso" style="padding:0 16px 12px">Mostrando 300 de ${v.length}. Use a busca para achar os outros.</p>` : ''}</div>
  <div class="vidro pe" style="align-items:center"><p>${marc.size} ${marc.size === 1 ? 'selecionado' : 'selecionados'}</p><div class="acoes"><button class="bt leve" data-c="info"${marc.size ? '' : ' disabled'}>Editar informações</button><button class="bt" data-c="conv"${marc.size ? '' : ' disabled'}>Converter</button></div></div>` : ''}`; if (foco === 'busca') { const b = $('#busca'); b?.focus(); b?.setSelectionRange(99, 99); } }
$('#cartao').onclick = async e => { const c = e.target.closest('[data-c]')?.dataset.c; if (!c) return; if (c === 'novo') conecta(); if (c === 'varre') varre();
  if (c === 'religa') { permite = await dir.requestPermission({mode:'readwrite'}) === 'granted'; pintaCartao(); if (permite) varre(); }
  if (c === 'todos') { const v = visiveis(), t = v.every(i => marc.has(i.caminho)); v.forEach(i => t ? marc.delete(i.caminho) : marc.add(i.caminho)); pintaCartao(); }
  if (c === 'info' || c === 'conv') { const l = []; for (const i of itens.filter(i => marc.has(i.caminho))) try { l.push({...i, file:await i.handle.getFile()}); } catch {} marc.clear(); if (l.length) recebe(l, c === 'info' ? 'informacoes' : 'converter'); } };
$('#cartao').onchange = e => { const m = e.target.dataset.m; if (m !== undefined) e.target.checked ? marc.add(m) : marc.delete(m); else if (e.target.id === 'filtro') filtro = e.target.value; else return; if (m !== undefined) { $('#cartao .pe p').textContent = `${marc.size} ${marc.size === 1 ? 'selecionado' : 'selecionados'}`; $$('[data-c=info],[data-c=conv]').forEach(b => b.disabled = !marc.size); } else pintaCartao(); };
$('#cartao').oninput = e => { if (e.target.id === 'busca') { busca = e.target.value.toLowerCase(); pintaCartao(); } };

addEventListener('beforeunload', e => { if (rodando || infos.some(mudou)) e.preventDefault(); });
aba(location.hash.slice(1) || 'converter');
if ('serviceWorker' in navigator && !window.claude && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
