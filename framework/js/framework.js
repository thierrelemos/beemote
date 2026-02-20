/* beemöte · Framework de Criação de Conteúdo — framework.js
   Funções: toggleERL, toggleCB, toggleObj, openArquitetura, openMetodos, setMetodo, setView, setHook */


// SIDEBAR ACTIVE
const sections = document.querySelectorAll('section[id], .hero-section');
const navItems = document.querySelectorAll('.nav-item');
const observer = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      navItems.forEach(i => i.classList.remove('active'));
      const a = document.querySelector(`.nav-item[href="#${entry.target.id}"]`);
      if (a) a.classList.add('active');
    }
  });
}, {threshold: 0.25});
sections.forEach(s => observer.observe(s));

// ERL TOGGLE
function toggleERL(head) { head.parentElement.classList.toggle('open'); }

// CONTENT BASE TOGGLE
function toggleCB(head) { head.parentElement.classList.toggle('open'); }

// OBJEÇÕES TOGGLE
function toggleObj(head) { head.parentElement.classList.toggle('open'); }

// CHECKLIST
function toggleCheck(item) { item.classList.toggle('done'); }

// ARQUITETURA IFRAME MODAL
function openArquitetura() {
  const overlay = document.getElementById('arquitetura-overlay');
  const frame = document.getElementById('arquitetura-frame');
  // Load iframe src only on first open for performance
  if (!frame.src || frame.src === window.location.href) {
    frame.src = 'arquitetura.html';
  }
  overlay.style.display = 'flex';
  document.body.style.overflow = 'hidden';
}
function closeArquitetura() {
  document.getElementById('arquitetura-overlay').style.display = 'none';
  document.body.style.overflow = '';
}
document.addEventListener('keydown', function(e) {
  if (e.key === 'Escape') {
    closeArquitetura();
    closeMetodos();
  }
});

// MÉTODOS MODAL
function openMetodos(metodo) {
  document.getElementById('metodos-overlay').style.display = 'flex';
  document.body.style.overflow = 'hidden';
  if (metodo) setMetodo(metodo);
}
function closeMetodos() {
  document.getElementById('metodos-overlay').style.display = 'none';
  document.body.style.overflow = '';
}
document.addEventListener('keydown', function(e) { if (e.key === 'Escape') closeMetodos(); });

const metodoColors = {
  dom: { bg: '#3B82F6', border: 'rgba(59,130,246,0.4)' },
  blueprint: { bg: 'var(--purple2)', border: 'rgba(107,63,240,0.4)' },
  ecosystem: { bg: '#4ADE80', border: 'rgba(74,222,128,0.35)' },
  soberano: { bg: 'var(--lime)', border: 'rgba(198,241,53,0.35)' }
};

function setMetodo(id) {
  ['dom','blueprint','ecosystem','soberano'].forEach(m => {
    document.getElementById('metodo-' + m).style.display = (m === id) ? 'block' : 'none';
    const tab = document.getElementById('tab-' + m);
    if (m === id) {
      tab.style.background = metodoColors[m].bg;
      tab.style.color = (m === 'soberano' || m === 'dom') ? '#000' : '#fff';
      tab.style.borderColor = metodoColors[m].border;
    } else {
      tab.style.background = 'transparent';
      tab.style.color = 'var(--muted2)';
      tab.style.borderColor = 'var(--border2)';
    }
  });
}

// ARQUITETURA VIEW TOGGLE
function setView(mode) {
  const interno = document.getElementById('view-interno');
  const cliente = document.getElementById('view-cliente');
  const btnI = document.getElementById('btn-interno');
  const btnC = document.getElementById('btn-cliente');
  if (mode === 'interno') {
    interno.style.display = 'block';
    cliente.style.display = 'none';
    btnI.style.background = 'var(--lime)';
    btnI.style.color = '#000';
    btnC.style.background = 'transparent';
    btnC.style.color = 'var(--muted2)';
  } else {
    interno.style.display = 'none';
    cliente.style.display = 'block';
    btnC.style.background = 'var(--lime)';
    btnC.style.color = '#000';
    btnI.style.background = 'transparent';
    btnI.style.color = 'var(--muted2)';
  }
}

// HOOK TEMPLATE
function setHook(el) {
  const ta = el.closest('.hb').querySelector('.hb-input');
  ta.value = el.textContent;
  ta.focus();
}
