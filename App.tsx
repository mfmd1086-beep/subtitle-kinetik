import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';

const CFG = (window as any).KSS_CONFIG || {};
const db = CFG.url && CFG.key ? createClient(CFG.url, CFG.key) : null;
const OV = new URLSearchParams(location.search).get('overlay');
const newRoom = () => { try { const old = localStorage.getItem('kss-room'); if (old) return old; const id = crypto.randomUUID(); localStorage.setItem('kss-room', id); return id; } catch { return crypto.randomUUID(); } };
const ROOM = OV || newRoom();
const URL_OVERLAY = `${location.origin}${location.pathname}?overlay=${ROOM}`;

const NAV = ['Dashboard', 'Subtitle Editor', 'Animation', 'Microphone', 'Overlay & OBS', 'Settings'] as const;
type View = typeof NAV[number];
type Anim = 'pop' | 'fade' | 'slide' | 'scale';
type Lang = 'id' | 'en';
const ANIMS: [Anim, string][] = [['pop', 'Pop & Bounce'], ['fade', 'Fade In'], ['slide', 'Slide Up'], ['scale', 'Scale']];
const LINES: [string, string][] = [
  ['Halo semuanya, selamat datang di siaran kami', 'Hello everyone, welcome to our stream'],
  ['Hari ini kita akan mencoba sesuatu yang baru', 'Today we will try something new'],
  ['Jangan lupa tinggalkan komentar di bawah', "Don't forget to leave a comment below"],
];
const DEF = { font: 'Montserrat', size: 46, weight: 800, color: '#FFFFFF', hi: '#00B7FF', align: 'center', stroke: 2, strokeColor: '#000000', shadow: 14, speed: 420 };
type Style = typeof DEF;

function Range(p: { label: string; value: number; min: number; max: number; step?: number; unit: string; on: (n: number) => void }) {
  return <label className="f"><span>{p.label}<b>{p.value}{p.unit}</b></span>
    <input type="range" min={p.min} max={p.max} step={p.step ?? 1} value={p.value} onChange={e => p.on(+e.target.value)} /></label>;
}
function Toggle(p: { label: string; on: boolean; set: (b: boolean) => void }) {
  return <button className="tg" role="switch" aria-checked={p.on} onClick={() => p.set(!p.on)}>{p.label}<i /></button>;
}

function App() {
  const [view, setView] = useState<View>('Dashboard');
  const [s, setS] = useState<Style>(DEF);
  const set = <K extends keyof Style>(k: K, v: Style[K]) => setS(o => ({ ...o, [k]: v }));
  const [anim, setAnim] = useState<Anim>('pop');
  const [text, setText] = useState(OV ? '' : LINES[0][0]);
  const [line, setLine] = useState(0);
  const [word, setWord] = useState(0);
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(!OV);
  const [mic, setMic] = useState(false);
  const [lang, setLang] = useState<Lang>('id');
  const [translate, setTranslate] = useState(false);
  const [clear, setClear] = useState(false);
  const [cleared, setCleared] = useState(false);
  const [transparent, setTransparent] = useState(true);
  const [safe, setSafe] = useState(true);
  const [toast, setToast] = useState('');

  const [tall, setTall] = useState(true);
  const [pos, setPos] = useState(22);
  const [live, setLive] = useState(false);
  const [err, setErr] = useState('');
  const rec = useRef<any>(null);
  const timer = useRef<number>();
  const clearRef = useRef(clear); clearRef.current = clear;
  const stopMic = () => { const x = rec.current; rec.current = null; x?.stop(); setMic(false); };
  const startMic = (l: Lang = lang) => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { setErr('Browser ini tidak mendukung pengenalan suara. Buka file HTML di Google Chrome.'); return; }
    const x = new SR();
    x.lang = l === 'id' ? 'id-ID' : 'en-US'; x.continuous = true; x.interimResults = true;
    x.onresult = (e: any) => {
      if (rec.current !== x) return;
      const all: string[] = e.results[e.results.length - 1][0].transcript.trim().split(/\s+/);
      const chunk = all.slice(Math.floor((all.length - 1) / 5) * 5);
      setText(chunk.join(' ')); setWord(chunk.length - 1); setCleared(false);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => { if (clearRef.current) setCleared(true); }, 2000);
    };
    x.onerror = (e: any) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      setErr(e.error === 'not-allowed' ? 'Izin mikrofon ditolak atau diblokir. Izinkan di browser, atau buka file HTML di Chrome.' : `Pengenalan suara gagal (${e.error}). Periksa mikrofon dan internet.`);
      if (rec.current === x) { rec.current = null; setMic(false); }
    };
    x.onend = () => { if (rec.current === x) { try { x.start(); } catch { rec.current = null; setMic(false); } } };
    rec.current = x; setErr(''); setPlaying(false); setText(''); setCleared(false);
    try { x.start(); setMic(true); } catch { rec.current = null; setErr('Mikrofon tidak bisa dimulai. Coba lagi.'); }
  };
  useEffect(() => () => { const x = rec.current; rec.current = null; x?.stop(); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setLive(false); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);

  const [link, setLink] = useState(db ? 'Menghubungkan…' : 'Belum diatur: isi config.js');
  const chan = useRef<any>(null);
  const data = { text, word, cleared, s, anim, tall, pos, run, line, translate: translate && !mic, lang };
  const latest = useRef(data); latest.current = data;
  const send = () => { const c = chan.current; if (!OV && c?.state === 'joined') c.send({ type: 'broadcast', event: 'state', payload: latest.current }); };
  useEffect(() => {
    if (!db) return;
    const c = db.channel(`kss-${ROOM}`);
    if (OV) c.on('broadcast', { event: 'state' }, ({ payload: p }: any) => {
      setText(p.text); setWord(p.word); setCleared(p.cleared); setS(p.s); setAnim(p.anim); setTall(p.tall); setPos(p.pos); setRun(p.run); setLine(p.line); setTranslate(p.translate); setLang(p.lang);
    });
    else c.on('broadcast', { event: 'hello' }, send);
    c.subscribe(st => {
      const ok = st === 'SUBSCRIBED';
      setLink(ok ? 'Server terhubung' : 'Server terputus, mencoba lagi…');
      if (ok) { if (OV) c.send({ type: 'broadcast', event: 'hello', payload: {} }); else send(); }
    });
    chan.current = c;
    return () => { db.removeChannel(c); };
  }, []);
  useEffect(send, [JSON.stringify(data)]);

  const li = lang === 'id' ? 0 : 1;
  const shown = text;
  const words = shown.trim().split(/\s+/).filter(Boolean);

  const play = () => { stopMic(); setWord(0); setCleared(false); setPlaying(true); setRun(r => r + 1); };
  const load = (i: number, l = li) => { setLine(i); setText(LINES[i][l]); play(); };

  useEffect(() => {
    if (!playing) return;
    const last = word >= words.length - 1;
    const t = setTimeout(() => {
      if (!last) setWord(word + 1);
      else setPlaying(false);
    }, last ? 1200 : s.speed);
    return () => clearTimeout(t);
  }, [playing, word, run, mic, s.speed, words.length]);

  useEffect(() => {
    if (!clear || playing) return;
    const t = setTimeout(() => setCleared(true), 1500);
    return () => clearTimeout(t);
  }, [clear, playing, run]);

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 3500); return () => clearTimeout(t); }, [toast]);

  const ready = !!db && location.protocol.startsWith('http');
  const copy = async () => {
    if (!ready) { setToast('Isi config.js dan buka dashboard dari alamat Vercel terlebih dahulu.'); return; }
    try { await navigator.clipboard.writeText(URL_OVERLAY); setToast('Link overlay disalin.'); }
    catch { setToast('Tidak bisa menyalin otomatis. Pilih teks link lalu salin.'); }
  };

  const sub = (scale: number) => <div className="sub" style={{ textAlign: s.align as 'left', fontFamily: `'${s.font}', sans-serif`, fontWeight: s.weight, fontSize: `${s.size * scale * (tall ? 1.7 : 1) / 9}cqw`, color: s.color, paddingBottom: `${tall ? pos * 16 / 9 : pos / 2}%` }}>
    {!cleared && <>
      <p>{words.map((w, i) => <span key={`${run}-${line}-${i}-${anim}`} className={`w ${i <= word ? anim : 'wait'} ${i === word ? 'now' : ''}`}
        style={{ color: i === word ? s.hi : undefined, WebkitTextStroke: `${s.stroke * scale}px ${s.strokeColor}`, textShadow: s.shadow ? `0 ${s.shadow / 4}px ${s.shadow}px #000` : 'none' }}>{w}</span>)}</p>
      {translate && !mic && <small>{text === LINES[line][li] ? LINES[line][1 - li] : 'Terjemahan tersedia untuk kalimat contoh'}</small>}
    </>}
  </div>;

  const panels: Record<string, React.ReactNode> = {
    'Subtitle Editor': <section key="e"><h2>Subtitle</h2>
      <label className="f"><span>Teks preview</span><textarea rows={2} value={text} onChange={e => { setText(e.target.value); setWord(0); setCleared(false); }} /></label>
      <div className="two">
        <label className="f"><span>Font family</span><select value={s.font} onChange={e => set('font', e.target.value)}>{['Montserrat', 'Poppins', 'Sora', 'Anton', 'Bebas Neue'].map(f => <option key={f}>{f}</option>)}</select></label>
        <label className="f"><span>Font weight</span><select value={s.weight} onChange={e => set('weight', +e.target.value)}>{[400, 600, 700, 800, 900].map(f => <option key={f}>{f}</option>)}</select></label>
      </div>
      <Range label="Font size" value={s.size} min={24} max={80} unit="px" on={v => set('size', v)} />
      <div className="three">{([['color', 'Text color'], ['hi', 'Highlight'], ['strokeColor', 'Stroke color']] as const).map(([k, l]) =>
        <label className="f" key={k}><span>{l}</span><input type="color" value={s[k]} onChange={e => set(k, e.target.value)} /></label>)}</div>
      <div className="f"><span>Text alignment</span><div className="seg">{[['left', 'Kiri'], ['center', 'Tengah'], ['right', 'Kanan']].map(([v, l]) => <button key={v} aria-pressed={s.align === v} onClick={() => set('align', v)}>{l}</button>)}</div></div>
      <Range label="Stroke" value={s.stroke} min={0} max={6} step={0.5} unit="px" on={v => set('stroke', v)} />
      <Range label="Shadow" value={s.shadow} min={0} max={30} unit="px" on={v => set('shadow', v)} />
    </section>,
    'Animation': <section key="a"><h2>Animation</h2>
      <div className="two">{ANIMS.map(([v, l]) => <button key={v} className="an" aria-pressed={anim === v} onClick={() => { setAnim(v); play(); }}><em key={`${anim}-${run}`} className={v}>Aa</em>{l}</button>)}</div>
      <Range label="Durasi per kata" value={s.speed} min={180} max={900} step={20} unit="ms" on={v => set('speed', v)} />
    </section>,
    'Microphone': <section key="m"><h2>Microphone</h2>
      <div className={`status ${mic ? 'on' : ''}`} role="status"><div className="vu">{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ animationDelay: `${(i * 137) % 600}ms` }} />)}</div>
        {mic ? 'Mendengarkan, silakan bicara' : 'Mikrofon berhenti'}</div>
      <div className="two"><button className="btn pri" disabled={mic} onClick={() => startMic()}>Start Microphone</button>
        <button className="btn" disabled={!mic} onClick={stopMic}>Stop Microphone</button></div>
      <label className="f"><span>Bahasa</span><select value={lang} onChange={e => { const l = e.target.value as Lang; setLang(l); if (mic) { stopMic(); startMic(l); } else load(line, l === 'id' ? 0 : 1); }}><option value="id">Bahasa Indonesia</option><option value="en">English</option></select></label>
      <Toggle label="Auto Translate" on={translate} set={setTranslate} />
      <Toggle label="Auto Clear" on={clear} set={v => { setClear(v); if (!v) setCleared(false); }} />
      {err && <p className="err" role="alert">{err}</p>}<p className="note">Pengenalan suara memakai layanan browser dan butuh internet. Auto Translate masih terbatas pada kalimat contoh.</p>
    </section>,
    'Overlay & OBS': <section key="o"><h2>Overlay & OBS</h2>
      <div className={`mini ${transparent ? 'checker' : ''}`} aria-label="Overlay preview">{sub(0.8)}</div>
      <Toggle label="Transparent Overlay" on={transparent} set={setTransparent} />
      <div className="f"><span>OBS Browser Source (link overlay)</span><code>{ready ? URL_OVERLAY : 'Link muncul setelah dipasang di Vercel'}</code></div><div className="f"><span>{link}</span></div>
      <button className="btn pri" onClick={copy}>Copy Overlay URL</button>
      <ol className="note"><li>Biarkan dashboard ini terbuka di Chrome.</li><li>Di TikTok LIVE Studio, tambahkan sumber Tautan.</li><li>Tempel link overlay.</li><li>Aktifkan Tetap selalu aktif dan atur resolusi sesuai format.</li></ol>
    </section>,
    'Settings': <section key="s"><h2>Settings</h2>
      <Toggle label="Tampilkan safe area" on={safe} set={setSafe} />
      <button className="btn" onClick={() => { setS(DEF); setAnim('pop'); setTranslate(false); setClear(false); setCleared(false); setTransparent(true); setSafe(true); setToast('Pengaturan dikembalikan ke awal.'); play(); }}>Reset semua pengaturan</button>
    </section>,
  };
  const visible = view === 'Dashboard' ? NAV.slice(1, 5) : [view];

  if (OV) return <div className="ov"><div className={`frame ${tall ? 'tall' : ''}`}>{sub(1)}</div></div>;

  return <div className="app">
    <header><div className="logo"><svg viewBox="0 0 28 28" width="28" height="28"><path d="M3 9h5M3 14h11M3 19h7" stroke="#1677FF" strokeWidth="3" /><path d="M16 6l10 8-10 8z" fill="#00B7FF" /></svg><h1>Kinetic Subtitle Studio</h1></div>
      <span className={`pill ${mic ? 'live' : ''}`}>{mic ? 'Mikrofon aktif' : 'Siap'}</span>
      <button className="btn" onClick={() => setView('Settings')}>Pengaturan</button></header>
    <nav>{NAV.map(n => <button key={n} aria-current={view === n} onClick={() => setView(n)}>{n}</button>)}</nav>
    <main className={view === 'Dashboard' ? 'dash' : 'focus'}>
      <div className="stage">
        <div className="bar"><div className="seg">{[true, false].map(v => <button key={String(v)} aria-pressed={tall === v} onClick={() => setTall(v)}>{v ? '9:16 TikTok' : '16:9'}</button>)}</div><button className="btn pri" onClick={() => setLive(true)}>Mode Tayang</button></div>
        <Range label="Posisi dari bawah" value={pos} min={5} max={60} unit="%" on={setPos} />
        <div className={`monitor ${tall ? 'tall' : ''} ${safe ? 'safe' : ''}`}>{sub(1)}</div>
        <div className="transport"><button className="btn pri" onClick={play}>Test Preview</button>
          <div className="words">{words.map((w, i) => <button key={i} aria-pressed={i === word} onClick={() => { setPlaying(false); setCleared(false); setWord(i); }}>{w}</button>)}</div></div>
      </div>
      <div className="panels">{visible.map(v => panels[v])}</div>
    </main>
    {live && <div className="tayang" onDoubleClick={() => setLive(false)}><div className={`frame ${tall ? 'tall' : ''}`}>{sub(1)}</div></div>}
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}
createRoot(document.getElementById('root')!).render(<App />);
if (OV) { document.body.style.background = 'transparent'; document.documentElement.style.colorScheme = 'normal'; }
