/* ═══════════════════════════════════════════════════════════
   beemöte · app.js — v2
   Lógica completa: CSV, auth, navegação, painéis, editor
   ═══════════════════════════════════════════════════════════ */

// ── ESTADO ───────────────────────────────────────────────
let DB = { usuarios:[], clientes:[], entregas:[], sessoes:[], tarefas:[], backlog:[] };
let currentUser     = null;
let currentPanel    = null;
let currentClientId = null;
let sheetsConnected = false;
let sheetsLastSync  = null;

const G = {
  usuarios:  ()   => DB.usuarios.length ? DB.usuarios : DEMO.usuarios,
  clientes:  ()   => DB.clientes.length ? DB.clientes : DEMO.clientes,
  entregas: (id)  => (DB.entregas.length ? DB.entregas : DEMO.entregas).filter(e => e.client_id === id),
  sessoes:  (id)  => (DB.sessoes.length  ? DB.sessoes  : DEMO.sessoes).filter(s  => s.client_id === id),
  tarefas:  (id)  => (DB.tarefas.length  ? DB.tarefas  : DEMO.tarefas).filter(t  => t.client_id === id),
  backlog:  (id)  => (DB.backlog.length  ? DB.backlog  : DEMO.backlog).filter(b  => b.client_id === id),
  cliente:  (id)  => G.clientes().find(c => c.id === id),
  myCliente:()    => G.cliente(currentUser?.clientId),
};

// ═══════════════════════════════════════════════════════════
// CSV
// ═══════════════════════════════════════════════════════════
function splitLine(line) {
  const res = []; let cur = '', inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { inQ = !inQ; }
    else if (c === ',' && !inQ) { res.push(cur.trim()); cur = ''; }
    else { cur += c; }
  }
  res.push(cur.trim()); return res;
}

function parseCSV(text) {
  const lines = text.trim().split('\n').filter(l => l.trim());
  if (lines.length < 2) return [];
  let headerIdx = 0;
  for (let i = 0; i < Math.min(5, lines.length); i++) {
    const cells = splitLine(lines[i]).map(c => c.replace(/"/g,'').trim());
    const first = cells[0].toLowerCase().replace(/[^a-z0-9_]/g,'');
    if (cells.filter(c=>c).length >= 3 && first.length >= 1 && first.length <= 25 && !cells[0].toLowerCase().includes('beemote')) {
      headerIdx = i; break;
    }
  }
  const headers = splitLine(lines[headerIdx]).map(h => h.replace(/"/g,'').toLowerCase().trim().replace(/[\s\-]+/g,'_'));
  return lines.slice(headerIdx + 1).map(row => {
    const cells = splitLine(row); const obj = {};
    headers.forEach((h, i) => { obj[h] = (cells[i]||'').replace(/^"|"$/g,'').trim(); });
    return obj;
  }).filter(o => Object.values(o).some(v => v));
}

async function fetchCSV(url) {
  const r = await fetch(url + '&nc=' + Date.now(), { cache:'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const buf  = await r.arrayBuffer();
  const utf8 = new TextDecoder('utf-8').decode(buf);
  const garbled = utf8.indexOf('\u00c3') >= 0 && (utf8.indexOf('\u00ba') >= 0 || utf8.indexOf('\u00a7') >= 0 || utf8.indexOf('\u00b5') >= 0 || utf8.indexOf('\u00a3') >= 0);
  return parseCSV(garbled ? new TextDecoder('iso-8859-1').decode(buf) : utf8);
}

// ═══════════════════════════════════════════════════════════
// SYNC
// ═══════════════════════════════════════════════════════════
async function syncFromSheets(silent) {
  setSheetsUI('syncing');
  if (!silent) showToast('Sincronizando...', 'var(--sov)');
  const SHEETS = getSHEETS();
  const keys = ['usuarios','clientes','entregas','sessoes','tarefas','backlog'];
  const debug = {};
  const results = await Promise.all(keys.map(async k => {
    if (!SHEETS[k]) { debug[k] = { status:'SEM URL', rows:0, chars:0 }; return []; }
    try {
      const r = await fetch(SHEETS[k] + '&nc=' + Date.now(), { cache:'no-store' });
      const buf = await r.arrayBuffer();
      const utf8 = new TextDecoder('utf-8').decode(buf);
      const garbled = utf8.indexOf('\u00c3') >= 0 && (utf8.indexOf('\u00ba') >= 0 || utf8.indexOf('\u00a7') >= 0 || utf8.indexOf('\u00b5') >= 0);
      const text = garbled ? new TextDecoder('iso-8859-1').decode(buf) : utf8;
      const rows = parseCSV(text);
      debug[k] = { status: r.status, chars: text.length, rows: rows.length, preview: text.substring(0,100) };
      return rows;
    } catch(e) { debug[k] = { status:'ERRO', error: e.message, rows:0 }; return []; }
  }));
  window._sheetsDebug = debug;
  keys.forEach((k, i) => { if (results[i].length) DB[k] = results[i]; });
  sheetsConnected = !!(DB.clientes.length || DB.usuarios.length);
  sheetsLastSync  = new Date();
  setSheetsUI(sheetsConnected ? 'ok' : 'err');
  if (!silent) {
    const t = sheetsLastSync.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
    showToast(sheetsConnected ? `✓ Dados atualizados às ${t}` : 'Sheets sem dados — veja diagnóstico', sheetsConnected ? 'var(--eco)' : 'var(--danger)');
  }
  if (currentPanel) showPanel(currentPanel);
  return debug;
}

function setSheetsUI(state) {
  const dot = document.getElementById('sheets-dot');
  const lbl = document.getElementById('sheets-label');
  if (!dot) return;
  const m = { ok:['var(--eco)','● Sheets'], syncing:['var(--sov)','Sincronizando...'], err:['var(--danger)','○ Sheets'] };
  const [col, txt] = m[state] || m.err;
  dot.style.background = col; lbl.textContent = txt;
}

// ═══════════════════════════════════════════════════════════
// AUTH
// ═══════════════════════════════════════════════════════════
function doLogin() {
  const email = document.getElementById('login-email').value.trim().toLowerCase();
  const pass  = document.getElementById('login-pass').value;
  document.getElementById('login-err').style.display = 'none';
  const ADMIN = getADMIN();
  if (email === ADMIN.email && pass === ADMIN.pass) { currentUser = { ...ADMIN }; bootApp(); return; }
  const u = G.usuarios().find(u => (u.email||'').toLowerCase() === email && (u.senha||u.password||u.pass||'') === pass);
  if (u) {
    currentUser = { email:u.email, role:'cliente', name:u.nome||u.name||u.email, avatar:(u.nome||u.email).substring(0,2).toUpperCase(), color:'var(--bp)', clientId:u.client_id };
    bootApp(); return;
  }
  document.getElementById('login-err').style.display = 'block';
}

function doLogout() {
  currentUser = null; currentPanel = null; currentClientId = null;
  document.getElementById('login-screen').classList.add('active');
  document.getElementById('app-screen').classList.remove('active');
  document.getElementById('login-email').value = '';
  document.getElementById('login-pass').value  = '';
}

function bootApp() {
  document.getElementById('login-screen').classList.remove('active');
  document.getElementById('app-screen').classList.add('active');
  const av = document.getElementById('s-avatar');
  av.textContent = currentUser.avatar;
  av.style.background = `rgba(${rgb(currentUser.color)},0.15)`;
  av.style.color  = currentUser.color;
  av.style.border = `1px solid rgba(${rgb(currentUser.color)},0.3)`;
  document.getElementById('s-name').textContent = currentUser.name;
  document.getElementById('s-role').textContent = currentUser.role === 'admin' ? 'Administrador' : 'Cliente';
  if (currentUser.role === 'admin') { buildAdminNav(); showPanel('dashboard'); }
  else { buildClientNav(); showPanel('client-home'); }
  syncFromSheets(true);
}

function rgb(v) {
  const m = {'var(--lime)':'200,241,53','var(--bp)':'139,92,246','var(--eco)':'34,197,94','var(--dom)':'59,130,246','var(--sov)':'245,158,11'};
  return m[v] || '200,241,53';
}

// ═══════════════════════════════════════════════════════════
// NAV
// ═══════════════════════════════════════════════════════════
function buildAdminNav() {
  const T = CFG.textos;
  renderNav([
    { label:'Geral', items:[
      { id:'dashboard',   icon:'◈', text: T.nav_dashboard },
      { id:'clients',     icon:'◎', text: T.nav_clientes  },
    ]},
    { label:'Config', items:[
      { id:'sheets-setup', icon:'⬡', text: T.nav_sheets  },
      { id:'editor',       icon:'✎', text: T.nav_editor  },
    ]},
  ]);
}
function buildClientNav() {
  const T = CFG.textos;
  renderNav([{ label:'Meu Projeto', items:[
    { id:'client-home',         icon:'◈', text: T.nav_visao    },
    { id:'client-deliverables', icon:'◎', text: T.nav_entregas },
    { id:'client-sessions',     icon:'◷', text: T.nav_sessoes  },
    { id:'client-tasks',        icon:'✓', text: T.nav_tarefas  },
  ]}]);
}
function renderNav(groups) {
  document.getElementById('sidebar-nav').innerHTML = groups.map(g =>
    `<div class="nav-label">${g.label}</div>` +
    g.items.map(i => `<div class="nav-item" id="nav-${i.id}" onclick="showPanel('${i.id}')"><span class="ni">${i.icon}</span>${i.text}</div>`).join('')
  ).join('');
}
function setActiveNav(id) {
  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
  const el = document.getElementById('nav-'+id); if(el) el.classList.add('active');
}

// ═══════════════════════════════════════════════════════════
// ROUTER
// ═══════════════════════════════════════════════════════════
function showPanel(id) {
  currentPanel = id; setActiveNav(id);
  const titles = { dashboard:'Dashboard', clients:'Clientes', 'sheets-setup':'Google Sheets', editor:'Editor do Site', 'client-home':'Visão Geral', 'client-deliverables':'Entregas', 'client-sessions':'Sessões', 'client-tasks':'Tarefas & Backlog', 'client-detail':'Cliente' };
  document.getElementById('tb-title').textContent = titles[id] || id;
  document.getElementById('tb-badge').textContent = currentUser.role === 'admin' ? 'Admin' : 'Cliente';
  const renders = { dashboard:renderDashboard, clients:renderClientsList, 'sheets-setup':renderSheetsSetup, editor:renderEditor, 'client-home':renderClientHome, 'client-deliverables':renderClientDeliverables, 'client-sessions':renderClientSessions, 'client-tasks':renderClientTasks, 'client-detail':renderClientDetail };
  document.getElementById('page-body').innerHTML = (renders[id] || (()=>''))();
  setTimeout(() => document.querySelectorAll('.prog-anim').forEach(el => { el.style.width = el.dataset.pct+'%'; }), 60);
}
function openDetail(id) { currentClientId = id; showPanel('client-detail'); }

// ═══════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════
function sBadge(s) {
  if (s==='done')     return '<span class="badge badge-done">✓ Concluído</span>';
  if (s==='progress') return '<span class="badge badge-sov">● Andamento</span>';
  return '<span class="badge badge-paused">⏳ Pendente</span>';
}
function pBadge(p) {
  const m = { alta:'<span class="badge" style="background:rgba(239,68,68,0.12);color:#FCA5A5;border:1px solid rgba(239,68,68,0.3)">↑ Alta</span>', media:'<span class="badge badge-sov">→ Média</span>', baixa:'<span class="badge badge-paused">↓ Baixa</span>' };
  return m[(p||'').toLowerCase()] || `<span class="badge badge-paused">${p||'—'}</span>`;
}
function mCls(m)   { return {blueprint:'badge-bp',ecosystem:'badge-eco',soberano:'badge-sov',dom:'badge-dom'}[(m||'').toLowerCase()]||'badge-bp'; }
function mLabel(m) { return CFG.metodos[(m||'').toLowerCase()] || (m||'—').toUpperCase(); }
function progBar(pct) {
  const p = parseInt(pct)||0, c = p>=80?'var(--eco)':p>=40?'var(--lime)':'var(--bp)';
  return `<div class="prog-wrap"><div class="prog-bar"><div class="prog-fill prog-anim" data-pct="${p}" style="width:0%;background:${c}"></div></div><div class="prog-pct">${p}%</div></div>`;
}
function calcProg(cid) {
  const ents = G.entregas(cid);
  if (!ents.length) return parseInt(G.cliente(cid)?.progresso||'0')||0;
  return Math.round(ents.reduce((s,e)=>s+(e.status==='done'?1:e.status==='progress'?0.5:0),0)/ents.length*100);
}

// ═══════════════════════════════════════════════════════════
// COMPONENTES
// ═══════════════════════════════════════════════════════════
function renderEntregasGrid(ents) {
  if (!ents.length) return `<div class="empty-state"><div class="es-text">Sem entregas — adicione na aba "entregas" do Sheets.</div></div>`;
  return `<div class="deliv-grid">${ents.map((e,i)=>`
    <div class="deliv-card">
      <div class="deliv-head" onclick="this.parentElement.classList.toggle('open')">
        <div class="deliv-num">${String(i+1).padStart(2,'0')}</div>
        <div class="deliv-name">${e.nome||e.entrega_id}</div>
        <div class="deliv-status">${sBadge(e.status||'pending')}</div>
        <div class="deliv-chev">▼</div>
      </div>
      <div class="deliv-body">
        <div class="deliv-desc">${e.descricao||'—'}</div>
        <div class="deliv-result"><strong>Resultado esperado</strong>${e.resultado||'—'}</div>
      </div>
    </div>`).join('')}</div>`;
}
function renderSessoesList(sess) {
  if (!sess.length) return `<div class="empty-state"><div class="es-text">Sem sessões — adicione na aba "sessoes" do Sheets.</div></div>`;
  return `<div class="session-list">${sess.map(s=>`
    <div class="session-card">
      <div class="session-num">${s.numero}</div>
      <div class="session-info"><div class="session-name">${s.nome}</div><div class="session-meta">${s.duracao||'90 min'}</div></div>
      <div class="session-right"><div class="session-date">${s.data}</div>${sBadge(s.status)}</div>
    </div>`).join('')}</div>`;
}
function renderTasksAndBacklog(tasks, back) {
  return `<div class="g2" style="align-items:start">
    <div>
      <div class="section-head"><h3>Tarefas</h3><p>Ações com responsável, prazo e prioridade.</p></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Tarefa</th><th>Responsável</th><th>Prazo</th><th>Prioridade</th><th>Status</th></tr></thead>
        <tbody>${tasks.length ? tasks.map(t=>`<tr><td>${t.titulo||''}</td><td style="color:var(--muted2)">${t.responsavel||''}</td><td style="font-family:var(--font-mono);font-size:0.68rem">${t.prazo||''}</td><td>${pBadge(t.prioridade)}</td><td>${sBadge(t.status||'pending')}</td></tr>`).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:20px;font-size:0.78rem">Sem tarefas — adicione na aba "tarefas" do Sheets</td></tr>'}</tbody>
      </table></div>
    </div>
    <div>
      <div class="section-head"><h3>Backlog</h3><p>Ideias e próximos passos sem prazo definido.</p></div>
      ${back.length ? `<div class="deliv-grid">${back.map(b=>`
        <div class="deliv-card">
          <div class="deliv-head" onclick="this.parentElement.classList.toggle('open')">
            <div style="flex-shrink:0">${pBadge(b.prioridade)}</div>
            <div class="deliv-name" style="margin-left:8px">${b.titulo||''}</div>
            <div class="deliv-chev">▼</div>
          </div>
          <div class="deliv-body">
            <div style="margin-bottom:8px"><span class="badge badge-paused">${b.categoria||'Geral'}</span></div>
            <div class="deliv-desc">${b.observacao||'—'}</div>
          </div>
        </div>`).join('')}</div>` : `<div class="empty-state"><div class="es-text">Sem itens — adicione na aba "backlog" do Sheets.</div></div>`}
    </div>
  </div>`;
}

// ═══════════════════════════════════════════════════════════
// PAINÉIS — ADMIN
// ═══════════════════════════════════════════════════════════
function renderDashboard() {
  const cls=G.clientes(), active=cls.filter(c=>(c.status||'active')==='active').length;
  const avgP=cls.length?Math.round(cls.reduce((s,c)=>s+calcProg(c.id),0)/cls.length):0;
  const allT=DB.tarefas.length?DB.tarefas:DEMO.tarefas, openT=allT.filter(t=>t.status!=='done').length;
  const t=sheetsLastSync?sheetsLastSync.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):null;
  return `
  <div class="stats-row">
    <div class="stat-card"><div class="stat-label">Clientes Ativos</div><div class="stat-value" style="color:var(--lime)">${active}</div><div class="stat-sub">${cls.length} total</div></div>
    <div class="stat-card"><div class="stat-label">Progresso Médio</div><div class="stat-value" style="color:var(--lime)">${avgP}%</div><div class="stat-sub">entregas concluídas</div></div>
    <div class="stat-card"><div class="stat-label">Tarefas Abertas</div><div class="stat-value" style="color:var(--sov)">${openT}</div><div class="stat-sub">pendentes + andamento</div></div>
    <div class="stat-card"><div class="stat-label">Google Sheets</div><div class="stat-value" style="font-size:0.82rem;padding-top:6px;color:${sheetsConnected?'var(--eco)':'var(--muted2)'}">${sheetsConnected?'● Ativo':'○ Demo'}</div><div class="stat-sub">${t?'sync '+t:'—'}</div></div>
  </div>
  <div class="table-wrap">
    <div class="table-header"><div class="table-title">Clientes</div><button class="sbtn" onclick="syncFromSheets(false)">↻ Sincronizar</button></div>
    <table><thead><tr><th>Cliente</th><th>Método</th><th>Status</th><th>Progresso</th><th>Tarefas</th><th>Próx. Sessão</th></tr></thead>
    <tbody>${cls.map(c=>{
      const p=calcProg(c.id), tf=(DB.tarefas.length?DB.tarefas:DEMO.tarefas).filter(t=>t.client_id===c.id&&t.status!=='done').length;
      return `<tr class="clickable-row" onclick="openDetail('${c.id}')">
        <td>${c.nome||c.name}<div style="font-size:0.7rem;color:var(--muted);margin-top:1px">${c.contato||''}</div></td>
        <td><span class="badge ${mCls(c.metodo||c.method)}">${mLabel(c.metodo||c.method)}</span></td>
        <td><span class="badge ${(c.status||'active')==='active'?'badge-active':'badge-paused'}">${(c.status||'active')==='active'?'● Ativo':'⏸ Pausado'}</span></td>
        <td>${progBar(p)}</td>
        <td><span style="font-family:var(--font-mono);font-size:0.7rem;color:${tf>0?'var(--sov)':'var(--muted)'}">${tf} abertas</span></td>
        <td style="font-family:var(--font-mono);font-size:0.7rem">${c.proxima_sessao||'—'}</td>
      </tr>`;
    }).join('')}</tbody></table>
  </div>`;
}

function renderClientsList() {
  return `<div class="table-wrap">
    <div class="table-header"><div class="table-title">Clientes</div><button class="sbtn" onclick="syncFromSheets(false)">↻ Sincronizar</button></div>
    <table><thead><tr><th>Empresa</th><th>Contato</th><th>Método</th><th>Status</th><th>Progresso</th><th>Investimento</th><th></th></tr></thead>
    <tbody>${G.clientes().map(c=>`<tr>
      <td>${c.nome||c.name}</td><td style="color:var(--muted2)">${c.contato||''}</td>
      <td><span class="badge ${mCls(c.metodo||c.method)}">${mLabel(c.metodo||c.method)}</span></td>
      <td><span class="badge ${(c.status||'active')==='active'?'badge-active':'badge-paused'}">${(c.status||'active')==='active'?'● Ativo':'⏸ Pausado'}</span></td>
      <td>${progBar(calcProg(c.id))}</td>
      <td style="font-family:var(--font-mono);font-size:0.72rem;color:var(--lime)">${c.investimento||''}</td>
      <td><button class="sbtn" onclick="openDetail('${c.id}')">Ver →</button></td>
    </tr>`).join('')}</tbody></table>
  </div>`;
}

function renderClientDetail() {
  const c=G.cliente(currentClientId);
  if (!c) return `<div class="empty-state"><div class="es-icon">⚠</div><div class="es-text">Cliente não encontrado.</div></div>`;
  const ents=G.entregas(c.id), sess=G.sessoes(c.id), tasks=G.tarefas(c.id), back=G.backlog(c.id);
  const prog=calcProg(c.id), done=ents.filter(e=>e.status==='done').length, m=c.metodo||c.method||'blueprint';
  return `
  <button class="btn-back mb16" onclick="showPanel('clients')">← Voltar</button>
  <div class="client-hero">
    <div>
      <div class="client-name">${c.nome||c.name}</div>
      <div class="client-meta">
        <span class="client-meta-item">Contato: <span>${c.contato||''}</span></span>
        <span class="client-meta-item">E-mail: <span>${c.email||''}</span></span>
        <span class="client-meta-item">Início: <span>${c.inicio||''}</span></span>
        <span class="client-meta-item">Investimento: <span style="color:var(--lime)">${c.investimento||''}</span></span>
      </div>
    </div>
    <div style="text-align:right">
      <span class="badge ${mCls(m)}" style="font-size:0.7rem;padding:5px 14px">${mLabel(m)}</span>
      <div style="margin-top:8px"><span class="badge ${(c.status||'active')==='active'?'badge-active':'badge-paused'}">${(c.status||'active')==='active'?'● Ativo':'⏸ Pausado'}</span></div>
    </div>
  </div>
  <div class="g2 mb16">
    <div class="overall-prog">
      <div class="op-header"><div class="op-title">Progresso Geral</div><div class="op-pct">${prog}%</div></div>
      <div class="op-bar"><div class="op-fill prog-anim" data-pct="${prog}" style="width:0%;background:linear-gradient(90deg,var(--lime2),var(--lime))"></div></div>
      <div class="op-labels"><span>Início · ${c.inicio||''}</span><span>${done}/${ents.length} entregas</span></div>
    </div>
    <div class="overall-prog">
      <div class="op-header"><div class="op-title">Próxima Sessão</div></div>
      <div style="font-family:var(--font-mono);font-size:1rem;color:var(--lime);margin-bottom:6px">${c.proxima_sessao||'—'}</div>
      <div style="font-size:0.78rem;color:var(--muted2)">Sessões concluídas: <strong style="color:var(--white)">${sess.filter(s=>s.status==='done').length}/${sess.length}</strong></div>
    </div>
  </div>
  <div class="g2 mb16" style="align-items:start">
    <div><div class="section-head"><h3>Entregas</h3></div>${renderEntregasGrid(ents)}</div>
    <div>
      <div class="section-head"><h3>Sessões</h3></div>${renderSessoesList(sess)}
      ${c.notas?`<div class="divider"></div><div class="section-head"><h3>Notas Internas</h3></div><div class="hl-box" style="line-height:1.7">${c.notas}</div>`:''}
    </div>
  </div>
  ${renderTasksAndBacklog(tasks, back)}`;
}

function renderSheetsSetup() {
  const t=sheetsLastSync?sheetsLastSync.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):null;
  const dbg=window._sheetsDebug||{};
  const keys=['usuarios','clientes','entregas','sessoes','tarefas','backlog'];
  const abas=[
    {cor:'var(--lime)',nome:'usuarios', cols:'email, senha, role, client_id, nome'},
    {cor:'var(--bp)',  nome:'clientes', cols:'id, nome, contato, email, metodo, status, inicio, investimento, progresso, proxima_sessao, notas'},
    {cor:'var(--eco)', nome:'entregas', cols:'client_id, entrega_id, nome, descricao, resultado, status'},
    {cor:'var(--sov)', nome:'sessoes',  cols:'client_id, numero, nome, data, duracao, status'},
    {cor:'var(--dom)', nome:'tarefas',  cols:'client_id, id, titulo, responsavel, prazo, prioridade, status'},
    {cor:'#60A5FA',    nome:'backlog',  cols:'client_id, id, titulo, categoria, prioridade, observacao'},
  ];
  return `<div class="setup-box" style="max-width:760px">
    <div class="setup-title">Google Sheets — Diagnóstico</div>
    <div class="setup-sub">Clique em Sincronizar para testar a conexão. URLs editáveis no painel Editor do Site.</div>
    <div style="display:flex;align-items:center;gap:12px;padding:16px;background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius);margin-bottom:20px;flex-wrap:wrap">
      <div style="flex:1">
        <div style="font-family:var(--font-mono);font-size:0.56rem;letter-spacing:0.1em;text-transform:uppercase;color:var(--muted);margin-bottom:4px">Status</div>
        <div style="display:flex;align-items:center;gap:7px">
          <div style="width:8px;height:8px;border-radius:50%;background:${sheetsConnected?'var(--eco)':'var(--muted)'}"></div>
          <span style="font-size:0.82rem;font-weight:500">${sheetsConnected?'Conectado':'Usando dados demo'}</span>
        </div>
        ${t?`<div style="font-family:var(--font-mono);font-size:0.6rem;color:var(--muted);margin-top:4px">Último sync às ${t}</div>`:'<div style="font-family:var(--font-mono);font-size:0.6rem;color:var(--muted);margin-top:4px">Nunca sincronizado</div>'}
      </div>
      <button class="btn-save" onclick="syncFromSheets(false).then(()=>showPanel('sheets-setup'))" style="margin-top:0;padding:10px 20px">↻ Sincronizar agora</button>
    </div>
    <div class="section-head"><h3>Resultado por aba</h3></div>
    <div class="table-wrap mb24"><table>
      <thead><tr><th>Aba</th><th>HTTP</th><th>Chars</th><th>Linhas</th><th>Prévia</th></tr></thead>
      <tbody>${keys.map(k=>{
        const d=dbg[k];
        if (!d) return `<tr><td style="font-family:var(--font-mono);font-size:0.7rem;color:var(--lime)">${k}</td><td colspan="4" style="color:var(--muted);font-size:0.75rem">Ainda não sincronizado</td></tr>`;
        const ok=d.rows>0;
        return `<tr><td style="font-family:var(--font-mono);font-size:0.7rem;color:var(--lime)">${k}</td><td style="font-family:var(--font-mono);font-size:0.68rem;color:${ok?'var(--eco)':'var(--danger)'}">${d.status}</td><td style="font-family:var(--font-mono);font-size:0.68rem;color:var(--muted2)">${d.chars||0}</td><td style="font-family:var(--font-mono);font-size:0.68rem;color:${ok?'var(--eco)':'var(--danger)'}"><strong>${d.rows}</strong></td><td style="font-family:var(--font-mono);font-size:0.6rem;color:var(--muted);max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${(d.preview||d.error||'—').substring(0,60)}</td></tr>`;
      }).join('')}</tbody>
    </table></div>
    <div class="divider"></div>
    <div class="section-head"><h3>Cabeçalhos esperados</h3></div>
    ${abas.map(a=>`<div style="margin-bottom:12px"><div style="font-family:var(--font-mono);font-size:0.6rem;color:${a.cor};text-transform:uppercase;letter-spacing:0.1em;margin-bottom:5px">${a.nome}</div><div class="sheets-template">${a.cols}</div></div>`).join('')}
  </div>`;
}

// ═══════════════════════════════════════════════════════════
// PAINEL EDITOR DO SITE
// ═══════════════════════════════════════════════════════════
function renderEditor() {
  const c = CFG;
  const field = (label, key, val, type='text', hint='') =>
    `<div class="ed-field">
      <label class="ed-label">${label}</label>
      ${hint ? `<div class="ed-hint">${hint}</div>` : ''}
      <input class="ed-input" type="${type}" data-key="${key}" value="${val||''}"
             oninput="edUpdate(this)">
    </div>`;

  const colorField = (label, key, val) =>
    `<div class="ed-field ed-color-row">
      <label class="ed-label">${label}</label>
      <div class="ed-color-wrap">
        <input class="ed-color-swatch" type="color" data-key="${key}" value="${val||'#000000'}"
               oninput="edUpdate(this)">
        <input class="ed-input ed-color-text" type="text" data-key="${key}" value="${val||''}"
               oninput="edUpdate(this)">
      </div>
    </div>`;

  const urlField = (label, key, val) =>
    `<div class="ed-field">
      <label class="ed-label">${label}</label>
      <input class="ed-input" type="url" data-key="${key}" value="${val||''}"
             placeholder="https://docs.google.com/..." oninput="edUpdate(this)">
    </div>`;

  return `
  <div class="editor-wrap">

    <!-- CABEÇALHO -->
    <div class="ed-topbar">
      <div>
        <div class="ed-page-title">✎ Editor do Site</div>
        <div class="ed-page-sub">Edite aqui e clique em Exportar para baixar o site.json atualizado.</div>
      </div>
      <div style="display:flex;gap:8px;flex-shrink:0">
        <button class="sbtn" onclick="edPreview()">👁 Pré-visualizar</button>
        <button class="btn-save" style="margin:0" onclick="edExport()">⬇ Exportar site.json</button>
      </div>
    </div>

    <div class="ed-grid">

      <!-- MARCA -->
      <div class="ed-section">
        <div class="ed-section-title">🏷 Marca</div>
        ${field('Nome do sistema', 'marca.nome', c.marca.nome, 'text', 'Aparece no logo e no título da aba')}
        ${field('Tagline', 'marca.tagline', c.marca.tagline, 'text', 'Subtítulo abaixo do logo na tela de login')}
      </div>

      <!-- ADMIN -->
      <div class="ed-section">
        <div class="ed-section-title">👤 Administrador</div>
        ${field('Nome do admin', 'marca.admin_nome', c.marca.admin_nome)}
        ${field('E-mail de login', 'marca.admin_email', c.marca.admin_email, 'email')}
        ${field('Senha do admin', 'marca.admin_senha', c.marca.admin_senha, 'text', 'Visível apenas para você aqui')}
      </div>

      <!-- CORES -->
      <div class="ed-section ed-section-full">
        <div class="ed-section-title">🎨 Cores</div>
        <div class="ed-cols3">
          ${colorField('Fundo principal',    'cores.bg',     c.cores.bg)}
          ${colorField('Fundo secundário',   'cores.bg2',    c.cores.bg2)}
          ${colorField('Cards',              'cores.bg3',    c.cores.bg3)}
          ${colorField('Cor primária (lime)','cores.lime',   c.cores.lime)}
          ${colorField('Lime escuro',        'cores.lime2',  c.cores.lime2)}
          ${colorField('Blueprint',          'cores.bp',     c.cores.bp)}
          ${colorField('Ecosystem',          'cores.eco',    c.cores.eco)}
          ${colorField('Soberano',           'cores.sov',    c.cores.sov)}
          ${colorField('DOM',                'cores.dom',    c.cores.dom)}
          ${colorField('Texto branco',       'cores.white',  c.cores.white)}
          ${colorField('Texto muted',        'cores.muted2', c.cores.muted2)}
          ${colorField('Perigo/erro',        'cores.danger', c.cores.danger)}
        </div>
      </div>

      <!-- TEXTOS -->
      <div class="ed-section ed-section-full">
        <div class="ed-section-title">✏️ Textos da Interface</div>
        <div class="ed-cols2">
          ${field('Título do login',     'textos.login_titulo', c.textos.login_titulo)}
          ${field('Subtítulo do login',  'textos.login_sub',    c.textos.login_sub)}
          ${field('Mensagem de erro',    'textos.login_erro',   c.textos.login_erro)}
          ${field('Botão entrar',        'textos.btn_entrar',   c.textos.btn_entrar)}
          ${field('Botão sair',          'textos.btn_sair',     c.textos.btn_sair)}
          ${field('Saudação (cliente)',  'textos.welcome_greet',c.textos.welcome_greet)}
          ${field('Nav — Dashboard',     'textos.nav_dashboard',c.textos.nav_dashboard)}
          ${field('Nav — Clientes',      'textos.nav_clientes', c.textos.nav_clientes)}
          ${field('Nav — Sheets',        'textos.nav_sheets',   c.textos.nav_sheets)}
          ${field('Nav — Visão Geral',   'textos.nav_visao',    c.textos.nav_visao)}
          ${field('Nav — Entregas',      'textos.nav_entregas', c.textos.nav_entregas)}
          ${field('Nav — Sessões',       'textos.nav_sessoes',  c.textos.nav_sessoes)}
        </div>
      </div>

      <!-- GOOGLE SHEETS URLs -->
      <div class="ed-section ed-section-full">
        <div class="ed-section-title">🔗 URLs do Google Sheets</div>
        <div class="ed-hint" style="margin-bottom:12px">Cole aqui os links CSV de cada aba. Formato: <code>...pub?gid=NÚMERO&single=true&output=csv</code></div>
        ${urlField('Aba usuarios',  'sheets.usuarios', c.sheets.usuarios)}
        ${urlField('Aba clientes',  'sheets.clientes', c.sheets.clientes)}
        ${urlField('Aba entregas',  'sheets.entregas', c.sheets.entregas)}
        ${urlField('Aba sessoes',   'sheets.sessoes',  c.sheets.sessoes)}
        ${urlField('Aba tarefas',   'sheets.tarefas',  c.sheets.tarefas)}
        ${urlField('Aba backlog',   'sheets.backlog',  c.sheets.backlog)}
      </div>

    </div><!-- /ed-grid -->

    <div class="ed-instructions">
      <div class="ed-inst-title">Como aplicar as mudanças</div>
      <div class="ed-inst-steps">
        <div class="ed-step"><div class="ed-step-num">1</div><div>Edite os campos acima — as cores já aparecem no site em tempo real</div></div>
        <div class="ed-step"><div class="ed-step-num">2</div><div>Clique em <strong>Exportar site.json</strong> para baixar o arquivo atualizado</div></div>
        <div class="ed-step"><div class="ed-step-num">3</div><div>No Netlify, vá em <strong>Deploys → Drag and drop</strong> e arraste só o <code>site.json</code></div></div>
        <div class="ed-step"><div class="ed-step-num">4</div><div>Pronto — o site atualiza em ~30 segundos sem mexer em mais nada</div></div>
      </div>
    </div>

  </div>`;
}

// Atualiza CFG em tempo real ao editar um campo
function edUpdate(input) {
  const key = input.dataset.key;
  const val  = input.value;

  // Sincroniza os dois inputs de cor (swatch + text) que têm o mesmo data-key
  document.querySelectorAll(`[data-key="${key}"]`).forEach(el => {
    if (el !== input) el.value = val;
  });

  // Aplica no CFG via path (ex: "cores.lime" → CFG.cores.lime)
  const parts = key.split('.');
  let ref = CFG;
  for (let i = 0; i < parts.length - 1; i++) ref = ref[parts[i]];
  ref[parts[parts.length - 1]] = val;

  // Se for cor, aplica imediatamente como CSS variable
  if (key.startsWith('cores.')) {
    const varName = '--' + key.split('.')[1];
    document.documentElement.style.setProperty(varName, val);
  }
}

// Pré-visualiza a cor primária em tempo real
function edPreview() {
  showToast('As cores já estão sendo aplicadas em tempo real!', 'var(--lime)');
}

// Exporta o CFG atual como site.json para download
function edExport() {
  const json = JSON.stringify(CFG, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = 'site.json';
  a.click();
  URL.revokeObjectURL(url);
  showToast('site.json exportado! Agora arraste no Netlify.', 'var(--eco)');
}

// ═══════════════════════════════════════════════════════════
// PAINÉIS — CLIENTE
// ═══════════════════════════════════════════════════════════
function renderClientHome() {
  const c=G.myCliente();
  if (!c) return `<div class="empty-state"><div class="es-icon">⏳</div><div class="es-text">${CFG.textos.empty_projeto}</div></div>`;
  const ents=G.entregas(c.id), sess=G.sessoes(c.id), tasks=G.tarefas(c.id);
  const prog=calcProg(c.id), done=ents.filter(e=>e.status==='done').length;
  const next=sess.find(s=>s.status!=='done'), openT=tasks.filter(t=>t.status!=='done').length;
  return `
  <div class="client-welcome">
    <div class="cw-greet">${CFG.textos.welcome_greet}</div>
    <div class="cw-title">${c.nome||c.name}</div>
    <div class="cw-sub">Projeto <strong style="color:var(--white)">${mLabel(c.metodo||c.method)}</strong> ${CFG.textos.welcome_sub}</div>
  </div>
  <div class="g3 mb16">
    <div class="stat-card"><div class="stat-label">Progresso</div><div class="stat-value" style="color:var(--lime)">${prog}%</div></div>
    <div class="stat-card"><div class="stat-label">Entregas</div><div class="stat-value">${done}<span style="font-size:1rem;color:var(--muted2)">/${ents.length}</span></div></div>
    <div class="stat-card"><div class="stat-label">Tarefas Abertas</div><div class="stat-value" style="color:${openT>0?'var(--sov)':'var(--eco)'}">${openT}</div></div>
  </div>
  <div class="overall-prog mb16">
    <div class="op-header"><div class="op-title">Progresso do Projeto</div><div class="op-pct">${prog}%</div></div>
    <div class="op-bar"><div class="op-fill prog-anim" data-pct="${prog}" style="width:0%;background:linear-gradient(90deg,var(--lime2),var(--lime))"></div></div>
    <div class="op-labels"><span>Início · ${c.inicio||''}</span><span>${done}/${ents.length} entregas</span><span>Próx: ${next?next.data:'—'}</span></div>
  </div>
  <div class="g2" style="align-items:start">
    <div>
      <div class="section-head"><h3>Entregas Recentes</h3></div>
      ${renderEntregasGrid(ents.slice(0,3))}
      ${ents.length>3?`<button class="sbtn" style="margin-top:10px;width:100%;padding:9px" onclick="showPanel('client-deliverables')">Ver todas →</button>`:''}
    </div>
    <div>
      <div class="section-head"><h3>Próximas Sessões</h3></div>
      ${renderSessoesList(sess.filter(s=>s.status!=='done').slice(0,3))}
    </div>
  </div>`;
}
function renderClientDeliverables() {
  const c=G.myCliente(); if(!c) return '';
  return `<div class="section-head mb16"><h3>Suas Entregas</h3><p>Status atualizado pela equipe.</p></div>${renderEntregasGrid(G.entregas(c.id))}`;
}
function renderClientSessions() {
  const c=G.myCliente(); if(!c) return '';
  return `<div class="section-head mb16"><h3>Sessões</h3></div>${renderSessoesList(G.sessoes(c.id))}`;
}
function renderClientTasks() {
  const c=G.myCliente(); if(!c) return '';
  return renderTasksAndBacklog(G.tarefas(c.id), G.backlog(c.id));
}

// ═══════════════════════════════════════════════════════════
// TOAST
// ═══════════════════════════════════════════════════════════
function showToast(msg, color) {
  const t=document.getElementById('toast');
  document.getElementById('toast-msg').textContent=msg;
  document.getElementById('toast-dot').style.background=color||'var(--lime)';
  t.classList.add('show');
  setTimeout(()=>t.classList.remove('show'),3400);
}
