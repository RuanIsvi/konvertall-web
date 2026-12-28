// Konvertall: áudio e vídeo, com FFmpeg rodando dentro do navegador.
const Midia = (() => {
const AUD = ['mp3','m4a','aac','wav','flac','ogg','oga','opus','wma','aiff','aif','amr','ac3','m4b','mka'], VID = ['mp4','mov','mkv','webm','avi','m4v','wmv','flv','mpg','mpeg','3gp','ts','mts','ogv','gif'];
const AUD_S = ['mp3','m4a','wav','flac','ogg','opus','aac','aiff','wma'], VID_S = ['mp4','mov','mkv','webm','avi','gif'];
const EDIT = ['mp3','m4a','m4b','flac','ogg','oga','opus','wav','aiff','aif','wma','mp4','m4v','mov','mkv','webm','avi'];
// Este trecho roda dentro do worker (ou na própria página, se o worker for bloqueado).
const nucleo = `
let C, L = [];
async function carrega(bin) { C = await createFFmpegCore({wasmBinary: bin, mainScriptUrlOrBlob: '#' + btoa(JSON.stringify({wasmURL:'x.wasm', workerURL:'x.js'}))}); C.setLogger(e => { L.push(e.message); avisa({log: e.message}); }); }
async function roda({args, ent, saidas}) { const FS = C.FS; L = []; let mont = 0; const tem = [];
  try {
    const bl = ent.filter(e => e.blob), W = FS.filesystems && FS.filesystems.WORKERFS;
    if (typeof FileReaderSync !== 'undefined' && W) { try { FS.mkdir('/in'); } catch {} if (bl.length) { FS.mount(W, {blobs: bl.map(e => ({name: e.nome, data: e.blob}))}, '/in'); mont = 1; } }
    else { try { FS.mkdir('/in'); } catch {} for (const e of bl) { FS.writeFile('/in/' + e.nome, new Uint8Array(await e.blob.arrayBuffer())); tem.push('/in/' + e.nome); } }
    C.setTimeout(-1); C.exec('-hide_banner', '-nostdin', '-y', ...args); const ret = C.ret; C.reset();
    const out = {}; for (const s of saidas) { try { const u = FS.readFile(s); out[s] = u; FS.unlink(s); } catch {} }
    return {ret, logs: L, out};
  } finally { for (const t of tem) try { FS.unlink(t); } catch {} if (mont) try { FS.unmount('/in'); } catch {} } }`;
let usos = 0, motor = null, ouvinte = null, rejeita = null, fila = Promise.resolve();
async function baixaMotor(prog) {
  const r = await fetch('vendor/motor.wasm'); if (!r.ok) throw Error('Não consegui carregar o motor de conversão. Verifique a conexão e tente de novo.');
  const TOT = 10200000, ler = r.body.getReader(), ps = []; let n = 0;
  for (;;) { const {done, value} = await ler.read(); if (done) break; ps.push(value); n += value.length; prog(Math.min(n / TOT, 1)); }
  const b = new Blob(ps), ini = new Uint8Array(await b.slice(0, 2).arrayBuffer());
  return ini[0] === 0x1f ? new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b.arrayBuffer();
}
let bin = null;
async function liga(prog) {
  if (motor) return motor; bin ||= await baixaMotor(prog);
  try {
    const js = await (await fetch('vendor/ffmpeg-core.js')).text();
    const w = new Worker(URL.createObjectURL(new Blob([js, nucleo, `;const avisa = m => postMessage(m);
      onmessage = async ({data}) => { try { if (data.bin) { await carrega(data.bin); postMessage({ok:1}); } else { const r = await roda(data); postMessage({ok:r}, Object.values(r.out).map(u => u.buffer)); } } catch (e) { postMessage({erro: String(e && e.message || e)}); } };`], {type:'text/javascript'})));
    const pede = m => new Promise((ok, no) => { rejeita = no; w.onmessage = ({data}) => { if (data.log !== undefined) ouvinte?.(data.log); else if (data.erro) no(Error(data.erro)); else ok(data.ok); }; w.onerror = e => { e.preventDefault(); no(Error('worker')); }; w.postMessage(m); });
    await pede({bin}); motor = {roda: pede, fim: () => w.terminate()};
  } catch (e) { if (e.cancelado) throw e;
    await Textos.lib('ffmpeg-core.js'); const m = new Function('avisa', nucleo + ';return {carrega, roda};')(m => ouvinte?.(m.log)); await m.carrega(bin.slice(0)); motor = {roda: m.roda, fim() {}}; }
  return motor;
}
const cancela = () => { motor?.fim(); motor = null; rejeita?.(Object.assign(Error('Cancelado'), {cancelado:1})); };
// Uma tarefa de cada vez: o motor é um só.
const vez = f => { const p = fila.then(f, f); fila = p.catch(() => {}); return p; };
async function exec(args, ent, saidas = [], log) { ouvinte = log; if (motor && ++usos > 20) { motor.fim(); motor = null; } if (!motor) usos = 0; try { return await (await liga(() => {})).roda({args, ent: ent.map(e => ({...e, blob: copias.get(e.blob) || e.blob})), saidas}); }
  catch (e) { if (!e.cancelado) { motor?.fim(); motor = null; throw Error(/memory|alloc|bounds/i.test(e.message) ? 'O arquivo é grande demais para a memória do navegador. Tente uma resolução menor.' : 'O motor de conversão parou neste arquivo. Ele pode estar corrompido.'); } throw e; } finally { ouvinte = null; } }

const copias = new WeakMap();
// Quando nada é reconhecido, descobre o motivo em vez de culpar o arquivo.
async function motivo(file, t) {
  const u = new Uint8Array(await file.slice(0, 4096).arrayBuffer()), txt = String.fromCharCode(...u.slice(0, 64)), det = (t.split('\n').filter(l => /^\[|\/in\/|error|invalid/i.test(l)).pop() || 'sem resposta do motor').replace(/@ 0x\w+/, '').replace(/\/in\/e\.\w+: ?/, '').slice(0, 120);
  if (!u.length || u.every(x => !x)) return 'O arquivo está vazio por dentro. A cópia ou o download não terminou. Copie ou baixe de novo.';
  if (/^\s*(<!doctype|<html|<\?xml|\{)/i.test(txt)) return 'Este arquivo tem nome de vídeo, mas por dentro é uma página de texto. Baixe de novo pelo botão de download.';
  if (/moov atom not found/.test(t) && txt.slice(4, 8) === 'ftyp') return 'O vídeo está incompleto: falta a parte final do arquivo. Isso acontece quando a gravação, a exportação ou o download é interrompido. Exporte ou baixe de novo.';
  return 'Não consegui ler o conteúdo deste arquivo. Detalhe técnico: ' + det; }
async function examina(file, ext) { const nome = 'e.' + ext, ler = async () => (await exec(['-i', '/in/' + nome], [{nome, blob:file}])).logs.join('\n'), tem = t => /Stream #0:\d+[^\n]*?: (Audio|Video):/.test(t); let t = '';
  try { t = await ler(); } catch (e) { if (e.cancelado) throw e; }
  if (!tem(t)) { let buf; try { buf = await file.arrayBuffer(); } catch { throw Error('O navegador não conseguiu ler este arquivo. Ele pode estar só na nuvem, aberto em outro programa ou bloqueado pelo computador. Copie para outra pasta e tente de novo.'); }
    motor?.fim(); motor = null; copias.set(file, new Blob([buf])); t = await ler(); }
  const i = {dur:0, a:[], v:[], capa:-1, leg:0};
  const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(t); if (d) i.dur = +d[1] * 3600 + +d[2] * 60 + +d[3];
  for (const m of t.matchAll(/Stream #0:(\d+)[^\n]*?: (Audio|Video|Subtitle): (\w+)([^\n]*)/g)) { if (m[2] === 'Audio') i.a.push(m[3]); else if (m[2] === 'Subtitle') i.leg++; else if (/attached pic/.test(m[4])) i.capa = +m[1]; else { i.v.push(m[3]); i.dim = /, (\d{2,5})x(\d{2,5})/.exec(m[4])?.slice(1, 3).map(Number); } }
  if (!i.a.length && !i.v.length) throw Error(await motivo(file, t)); return i; }

const KB = {alta:{mp3:320,m4a:256,aac:256,ogg:'8',opus:192,wma:192}, media:{mp3:192,m4a:192,aac:192,ogg:'5',opus:128,wma:160}, leve:{mp3:128,m4a:128,aac:128,ogg:'3',opus:64,wma:96}};
function codA(f, q) { const k = KB[q][f]; return {mp3:['-c:a','libmp3lame','-b:a',k+'k'], m4a:['-c:a','aac','-b:a',k+'k'], aac:['-c:a','aac','-b:a',k+'k'], ogg:['-c:a','libvorbis','-q:a',k], opus:['-c:a','libopus','-b:a',k+'k'], flac:['-c:a','flac'], wav:['-c:a','pcm_s16le'], aiff:['-c:a','pcm_s16be','-write_id3v2','1'], wma:['-c:a','wmav2','-b:a',k+'k']}[f]; }
const CABE = {mp4:[/^(h264|hevc|av1)$/, /^(aac|mp3|ac3|alac)$/], mov:[/^(h264|hevc|prores)$/, /^(aac|mp3|ac3|alac|pcm_s16le)$/], mkv:[/./, /./], webm:[/^(vp8|vp9|av1)$/, /^(opus|vorbis)$/], avi:[/^(mpeg4|mjpeg)$/, /^(mp3|ac3)$/]};

async function converte(file, de, para, op, prog, fase) {
  if (!motor) { fase('Preparando o motor'); await liga(p => prog(p * .999)); } prog(0); fase('Convertendo');
  const i = await examina(file, de), e = '/in/e.' + de, s = 's.' + para, dur = i.dur; let a = ['-i', e];
  const deOgg = /^(ogg|oga|opus)$/.test(de), paraOgg = /^(ogg|opus)$/.test(para), so = AUD_S.includes(para); let aviso = '';
  if (so) { if (!i.a.length) throw Error('Este vídeo não tem áudio para extrair.');
    a.push('-map', '0:a:0'); if (i.capa >= 0 && /^(mp3|m4a|flac)$/.test(para)) a.push('-map', '0:' + i.capa, '-c:v', 'copy', '-disposition:v', 'attached_pic');
    a.push(...codA(para, op.qa), '-map_metadata', deOgg ? '0:s:a:0' : '0'); if (para === 'mp3') a.push('-id3v2_version', '3');
    if (paraOgg && !deOgg) { const t = await etiquetas(file, de); for (const [k, v] of Object.entries(t)) if (v) a.push('-metadata:s:a:0', `${k}=${v}`); }
    if (/^(mp3|m4a|aac|wma)$/.test(de) && /^(wav|flac|aiff)$/.test(para)) aviso = 'O arquivo fica maior, mas não ganha qualidade: o original já era comprimido.'; }
  else { if (!i.v.length) throw Error('Este arquivo só tem áudio. Escolha um formato de áudio.');
    const [cv, ca] = CABE[para] || [], alt = +op.res || 0, copV = cv?.test(i.v[0]) && op.qv === 'original' && !(alt && i.dim && i.dim[1] > alt), copA = i.a.length && ca?.test(i.a[0]) && op.qv !== 'leve';
    if (para === 'gif') { const g = Math.min(alt || 480, 480); a.push('-filter_complex', `[0:v:0]fps=12,scale=-2:'min(${g},ih)':flags=lanczos,split[x][y];[x]palettegen=stats_mode=diff[p];[y][p]paletteuse=dither=bayer:bayer_scale=4`, '-loop', '0'); if (dur > 20) aviso = 'GIF de vídeo longo fica pesado. Trechos de até 20 segundos funcionam melhor.'; }
    else { a.push('-map', '0:v:0', '-map', '0:a?'); const crf = {original:20, media:25, leve:30}[op.qv];
      if (para === 'mkv' && copV && i.leg) a.push('-map', '0:s?', '-c:s', de === 'mkv' || de === 'webm' ? 'copy' : 'srt');
      if (copV) { a.push('-c:v', 'copy'); if (i.v[0] === 'hevc' && /mp4|mov/.test(para)) a.push('-tag:v', 'hvc1'); }
      else { a.push('-vf', alt ? `scale=-2:'trunc(min(${alt},ih)/2)*2'` : 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-pix_fmt', 'yuv420p');
        a.push(...(para === 'webm' ? ['-c:v','libvpx','-deadline','realtime','-cpu-used','5','-crf',{original:8, media:16, leve:28}[op.qv]+'','-b:v',{original:'6M', media:'2500k', leve:'1M'}[op.qv]] : para === 'avi' ? ['-c:v','mpeg4','-q:v',{original:3, media:6, leve:10}[op.qv]+''] : ['-c:v','libx264','-preset','veryfast','-crf',crf+''])); }
      if (i.a.length) a.push(...(copA ? ['-c:a','copy'] : para === 'webm' ? codA('ogg', op.qv === 'leve' ? 'leve' : 'media') : codA(para === 'avi' ? 'mp3' : 'aac', op.qv === 'leve' ? 'leve' : 'media')));
      if (/mp4|mov/.test(para)) a.push('-movflags', '+faststart'); if (copV && (copA || !i.a.length)) aviso = 'Convertido sem perda: só mudou a embalagem do arquivo.'; } }
  a.push(s); const r = await exec(a, [{nome:'e.' + de, blob:file}], [s], l => { const m = /time=(\d+):(\d+):([\d.]+)/.exec(l); if (m && dur) prog(Math.min((+m[1] * 3600 + +m[2] * 60 + +m[3]) / dur, .99)); });
  const u = r.out[s]; if (r.ret !== 0 || !u?.length) { console.warn(r.logs.slice(-15).join('\n')); throw Error(!so && i.v[0] === 'av1' ? 'Este vídeo usa o formato AV1, que o Konvertall ainda não consegue recomprimir. Ele pode virar MP4, MKV ou WEBM com a qualidade Original e sem mudar a resolução, ou ter só o áudio extraído.' : 'Não consegui converter este arquivo para ' + para.toUpperCase() + '.'); }
  return {blob:new Blob([u]), aviso};
}

// ---------- informações (tags) ----------
const CAMPOS = ['title','artist','album','album_artist','date','genre','track','disc','composer','comment','description','show','season_number','episode_sort','copyright'];
function leMeta(t) { const o = {}; let sec = ''; t = t.replace(/\\\n/g, '\u0001');
  for (const l of t.split('\n')) { if (/^\[/.test(l)) { sec = l; continue; } if (sec) continue; const m = /^((?:\\.|[^=\\])+)=(.*)$/s.exec(l); if (!m) continue;
    const k = m[1].replace(/\\(.)/g, '$1').toLowerCase(), v = m[2].replace(/\\(.)/g, '$1').replace(/\u0001/g, '\n'); const kk = {tracknumber:'track', discnumber:'disc', albumartist:'album_artist', year:'date', season:'season_number', episode_id:'episode_sort', synopsis:'description'}[k] || k; if (CAMPOS.includes(kk) && !o[kk]) o[kk] = v; }
  return o; }
async function etiquetas(file, ext) { const ogg = /^(ogg|oga|opus)$/.test(ext), r = await exec(['-i', '/in/e.' + ext, ...(ogg ? ['-map_metadata', '0:s:a:0'] : []), '-f', 'ffmetadata', 'm.txt'], [{nome:'e.' + ext, blob:file}], ['m.txt']); return r.out['m.txt'] ? leMeta(new TextDecoder().decode(r.out['m.txt'])) : {}; }
async function leInfo(file, ext) { const i = await examina(file, ext), tags = await etiquetas(file, ext); let capa = null;
  if (i.capa >= 0) { const r = await exec(['-i', '/in/e.' + ext, '-map', '0:' + i.capa, '-c', 'copy', '-frames:v', '1', '-f', 'image2pipe', 'c.img'], [{nome:'e.' + ext, blob:file}], ['c.img']); const u = r.out['c.img']; if (u?.length) capa = new Blob([u], {type:u[0] === 0x89 ? 'image/png' : 'image/jpeg'}); }
  return {tags, capa, info:i}; }
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(0, u.subarray(i, i + 32768)); return btoa(s); };
async function blocoCapa(blob) { const im = new Uint8Array(await blob.arrayBuffer()), mt = new TextEncoder().encode(blob.type), bm = await createImageBitmap(blob), d = new DataView(new ArrayBuffer(32 + mt.length + im.length)), u = new Uint8Array(d.buffer); let p = 0; const n = v => { d.setUint32(p, v); p += 4; };
  n(3); n(mt.length); u.set(mt, p); p += mt.length; n(0); n(bm.width); n(bm.height); n(24); n(0); n(im.length); u.set(im, p); return b64(u); }
// capa: undefined = manter, null = remover, Blob = trocar
async function gravaInfo(file, ext, tags, capa, prog) { const i = await examina(file, ext), ogg = /^(ogg|oga|opus)$/.test(ext), vid = i.v.length > 0, s = 's.' + ext, ent = [{nome:'e.' + ext, blob:file}]; prog?.(.3);
  if (ogg && capa === undefined && i.capa >= 0) capa = (await leInfo(file, ext)).capa;
  const a = ['-i', '/in/e.' + ext], troca = capa && !ogg && !vid; if (troca) { ent.push({nome:'c.' + (capa.type === 'image/png' ? 'png' : 'jpg'), blob:capa}); a.push('-i', '/in/' + ent[1].nome); }
  if (vid) { a.push('-map', '0:v', '-map', '0:a?', '-map', '0:s?'); if (ext === 'mkv') a.push('-map', '0:t?'); }
  else { a.push('-map', '0:a'); if (troca) a.push('-map', '1:v', '-disposition:v', 'attached_pic', '-metadata:s:v', 'title=Album cover', '-metadata:s:v', 'comment=Cover (front)'); else if (capa === undefined && i.capa >= 0) a.push('-map', '0:' + i.capa, '-disposition:v', 'attached_pic'); }
  a.push('-c', 'copy', '-map_metadata', '0'); if (ext !== 'wav' && ext !== 'avi') a.push('-map_chapters', '0');
  const alvo = ogg ? '-metadata:s:a:0' : '-metadata'; for (const [k, v] of Object.entries(tags)) a.push(alvo, `${k}=${v}`);
  if (ogg) a.push(alvo, 'METADATA_BLOCK_PICTURE=' + (capa ? await blocoCapa(capa) : ''));
  if (ext === 'mp3') a.push('-id3v2_version', '3', '-write_id3v1', '1'); if (/^aiff?$/.test(ext)) a.push('-write_id3v2', '1'); if (/^(mp4|m4v|mov|m4a|m4b)$/.test(ext)) a.push('-movflags', '+faststart');
  a.push(...(ext === 'oga' ? ['-f', 'ogg'] : ext === 'm4b' ? ['-f', 'ipod'] : []), s); const r = await exec(a, ent, [s]), u = r.out[s]; prog?.(.8);
  if (r.ret !== 0 || !u?.length) { console.warn(r.logs.slice(-15).join('\n')); throw Error('Não consegui gravar as informações neste arquivo. O original não foi alterado.'); }
  const blob = new Blob([u]), d = await examina(blob, ext); if (d.a.length !== i.a.length || d.v.length !== i.v.length || Math.abs(d.dur - i.dur) > Math.max(1, i.dur * .02)) throw Error('A conferência do arquivo novo falhou, então não gravei nada. O original não foi alterado.');
  const li = await etiquetas(blob, ext), perd = Object.keys(tags).filter(k => tags[k] && !String(li[k] || '').startsWith(String(tags[k]).slice(0, 30).trim())); return {blob, perd}; }
return {AUD, VID, AUD_S, VID_S, EDIT, cancela, converte:(...x) => vez(() => converte(...x)), leInfo:(f, e, pr, fs) => vez(async () => { if (!motor) { fs?.('Preparando o motor'); await liga(pr || (() => {})); } return leInfo(f, e); }), gravaInfo:(...x) => vez(() => gravaInfo(...x))};
})();
