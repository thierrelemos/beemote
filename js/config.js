/* ═══════════════════════════════════════════════════════════
   beemöte · config.js
   Carrega site.json e expõe CFG globalmente.
   Para mudar qualquer coisa: edite site.json OU use o
   painel "Editor do Site" no menu admin — sem tocar em código.
   ═══════════════════════════════════════════════════════════ */

let CFG = {
  marca:   { nome:'beemöte', tagline:'Sistema de Acompanhamento · v2.0', admin_nome:'Thierre Lemos', admin_email:'admin@beemote.com', admin_senha:'admin123' },
  cores:   { bg:'#09090B', bg2:'#111114', bg3:'#18181C', border:'#27272A', white:'#FAFAF9', muted:'#52525B', muted2:'#A1A1AA', lime:'#C8F135', lime2:'#A8D120', bp:'#8B5CF6', eco:'#22C55E', sov:'#F59E0B', dom:'#3B82F6', danger:'#EF4444' },
  textos:  { login_titulo:'Acesse sua conta', login_sub:'Entre com suas credenciais para continuar.', login_erro:'E-mail ou senha incorretos.', btn_entrar:'Entrar', btn_sair:'↪ Sair', btn_sync:'↻ Sincronizar', nav_dashboard:'Dashboard', nav_clientes:'Clientes', nav_sheets:'Google Sheets', nav_editor:'Editor do Site', nav_visao:'Visão Geral', nav_entregas:'Entregas', nav_sessoes:'Sessões', nav_tarefas:'Tarefas & Backlog', welcome_greet:'Bem-vindo de volta', welcome_sub:'em andamento.', empty_projeto:'Carregando projeto...' },
  metodos: { blueprint:'BLUEPRINT', ecosystem:'ECOSYSTEM', soberano:'SOBERANO', dom:'DOM' },
  sheets:  { usuarios:'', clientes:'', entregas:'', sessoes:'', tarefas:'', backlog:'' },
};

async function loadConfig() {
  try {
    const r = await fetch('site.json?v=' + Date.now(), { cache:'no-store' });
    if (!r.ok) throw new Error('site.json nao encontrado');
    const data = await r.json();
    CFG = deepMerge(CFG, data);
    applyCores(CFG.cores);
  } catch(e) {
    console.warn('site.json nao carregado, usando defaults:', e.message);
    applyCores(CFG.cores);
  }
}

function applyCores(cores) {
  const root = document.documentElement.style;
  const map = { bg:'--bg', bg2:'--bg2', bg3:'--bg3', border:'--border', white:'--white', muted:'--muted', muted2:'--muted2', lime:'--lime', lime2:'--lime2', bp:'--bp', eco:'--eco', sov:'--sov', dom:'--dom', danger:'--danger' };
  Object.entries(map).forEach(([key, cssVar]) => { if (cores[key]) root.setProperty(cssVar, cores[key]); });
}

function deepMerge(target, source) {
  const out = { ...target };
  for (const key in source) {
    if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
      out[key] = deepMerge(target[key] || {}, source[key]);
    } else { out[key] = source[key]; }
  }
  return out;
}

const getSHEETS = () => CFG.sheets;
const getADMIN  = () => ({
  email:  CFG.marca.admin_email,
  pass:   CFG.marca.admin_senha,
  role:   'admin',
  name:   CFG.marca.admin_nome,
  avatar: (CFG.marca.admin_nome||'AD').split(' ').map(w=>w[0]).join('').substring(0,2).toUpperCase(),
  color:  'var(--lime)',
});

const DEMO = {
  usuarios: [
    { email:'cliente@metaltech.com',    senha:'metaltech123', role:'cliente', client_id:'c1', nome:'Marcos Ferreira' },
    { email:'cliente@automacaosul.com', senha:'auto456',      role:'cliente', client_id:'c2', nome:'Ricardo Zanetti' },
  ],
  clientes: [
    { id:'c1', nome:'MetalTech Indústria', contato:'Marcos Ferreira', email:'marcos@metaltech.com', metodo:'blueprint', status:'active', inicio:'2025-01-08', investimento:'R$ 14.000', progresso:'60', proxima_sessao:'2025-02-26', notas:'Excelente engajamento. Principal desafio: quebrar crença de que preço é único diferencial.' },
    { id:'c2', nome:'Automação Sul',       contato:'Ricardo Zanetti',  email:'ricardo@automacaosul.com', metodo:'ecosystem', status:'active', inicio:'2025-02-03', investimento:'R$ 18.000', progresso:'25', proxima_sessao:'2025-02-24', notas:'12 anos de mercado em Joinville. Presença em feiras é ativo subutilizado.' },
  ],
  entregas: [
    { client_id:'c1', entrega_id:'bp1', nome:'Clareza Estratégica',      descricao:'Diagnóstico: situação atual, 3 gargalos prioritários e destino estratégico.', resultado:'Ponto de partida e destino alinhados e documentados', status:'done' },
    { client_id:'c1', entrega_id:'bp2', nome:'Canvas de Posicionamento', descricao:'Segmento-alvo, diferencial técnico e posicionamento em 1 frase.', resultado:'Sair da guerra de preço em até 90 dias', status:'done' },
    { client_id:'c1', entrega_id:'bp3', nome:'Reestruturação de Oferta', descricao:'Mapa em 3 camadas (entrada, core, premium).', resultado:'+15% a +30% de margem em até 6 meses', status:'progress' },
    { client_id:'c1', entrega_id:'bp4', nome:'Narrativa Comercial',      descricao:'Argumentário de preço e textos-base de proposta.', resultado:'Time sustenta preço sem depender do sócio', status:'pending' },
    { client_id:'c1', entrega_id:'bp5', nome:'Template de Proposta',     descricao:'Proposta padronizada que qualquer pessoa do time envia.', resultado:'Proposta enviada em até 24h com qualidade', status:'pending' },
    { client_id:'c2', entrega_id:'ec1', nome:'Plano de Autoridade',      descricao:'3 pilares de conteúdo técnico + cadência de execução.', resultado:'Reconhecimento antes da proposta', status:'done' },
    { client_id:'c2', entrega_id:'ec2', nome:'Mapa de Canais B2B',       descricao:'Canais atuais + 2 a 3 canais novos para desenvolver.', resultado:'Redução de dependência de indicação em 120 dias', status:'progress' },
    { client_id:'c2', entrega_id:'ec3', nome:'Processo de Prospecção',   descricao:'Roteiro de 5 passos + lista de prospects qualificados.', resultado:'Pipeline ativo sem depender do sócio', status:'pending' },
    { client_id:'c2', entrega_id:'ec4', nome:'Pipeline e Métricas',      descricao:'4 estágios com métricas de conversão e metas mensais.', resultado:'Faturamento previsível com 90 dias de antecedência', status:'pending' },
    { client_id:'c2', entrega_id:'ec5', nome:'Ecossistema de Produtos',  descricao:'Mapa em 3 camadas + jornada do cliente + recorrências.', resultado:'2x a 3x mais valor por cliente em 24 meses', status:'pending' },
  ],
  sessoes: [
    { client_id:'c1', numero:'S1', nome:'Diagnóstico Estratégico',  data:'2025-01-15', duracao:'90 min', status:'done' },
    { client_id:'c1', numero:'S2', nome:'Canvas de Posicionamento', data:'2025-01-29', duracao:'90 min', status:'done' },
    { client_id:'c1', numero:'S3', nome:'Reestruturação de Oferta', data:'2025-02-12', duracao:'90 min', status:'progress' },
    { client_id:'c1', numero:'S4', nome:'Narrativa Comercial',      data:'2025-02-26', duracao:'90 min', status:'pending' },
    { client_id:'c1', numero:'S5', nome:'Template de Proposta',     data:'2025-03-12', duracao:'90 min', status:'pending' },
    { client_id:'c2', numero:'S1', nome:'Onboarding + Verificação', data:'2025-02-10', duracao:'90 min', status:'done' },
    { client_id:'c2', numero:'S2', nome:'Plano de Autoridade',      data:'2025-02-24', duracao:'90 min', status:'progress' },
    { client_id:'c2', numero:'S3', nome:'Mapa de Canais B2B',       data:'2025-03-10', duracao:'90 min', status:'pending' },
  ],
  tarefas: [
    { client_id:'c1', id:'t1', titulo:'Enviar briefing de posicionamento',     responsavel:'Thierre', prazo:'2025-02-15', prioridade:'alta',  status:'done' },
    { client_id:'c1', id:'t2', titulo:'Revisar proposta comercial atualizada', responsavel:'Marcos',  prazo:'2025-02-20', prioridade:'alta',  status:'progress' },
    { client_id:'c1', id:'t3', titulo:'Validar mapa de oferta em 3 camadas',   responsavel:'Thierre', prazo:'2025-02-28', prioridade:'media', status:'pending' },
    { client_id:'c2', id:'t4', titulo:'Mapear % de dependência de indicação',  responsavel:'Thierre', prazo:'2025-02-28', prioridade:'alta',  status:'progress' },
    { client_id:'c2', id:'t5', titulo:'Montar lista de 50 prospects LinkedIn', responsavel:'Ricardo', prazo:'2025-03-01', prioridade:'alta',  status:'pending' },
  ],
  backlog: [
    { client_id:'c1', id:'b1', titulo:'Criar página de vendas premium',       categoria:'Marketing',   prioridade:'media', observacao:'Aguardando narrativa final' },
    { client_id:'c1', id:'b2', titulo:'Treinamento do time — nova narrativa', categoria:'Capacitação', prioridade:'alta',  observacao:'Agendar para março' },
    { client_id:'c2', id:'b3', titulo:'Newsletter mensal para prospects',      categoria:'Conteúdo',    prioridade:'baixa', observacao:'Depende do Plano de Autoridade' },
    { client_id:'c2', id:'b4', titulo:'Participar da FEIMEC 2025',            categoria:'Eventos',     prioridade:'alta',  observacao:'Evento em maio/2025' },
  ],
};
