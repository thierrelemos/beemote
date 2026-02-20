/* beemöte · Arquitetura de Domínio Industrial — arquitetura.js
   Funções: openOverlay, closeOverlay, switchTab, switchExec, toggleSession */


  // Overlay open/close
  function openOverlay() {
    const o = document.getElementById('methodsOverlay');
    o.style.display = 'flex';
    requestAnimationFrame(() => {
      requestAnimationFrame(() => { o.classList.add('visible'); });
    });
    document.body.style.overflow = 'hidden';
    // Default to first exec tab on first open
    if (!window.execInitialized) {
      switchExec('dom', document.querySelector('.exec-tab'));
      window.execInitialized = true;
    }
  }

  function closeOverlay() {
    const o = document.getElementById('methodsOverlay');
    o.classList.remove('visible');
    setTimeout(() => {
      o.style.display = 'none';
      document.body.style.overflow = '';
    }, 350);
  }

  // Main tabs (Architecture / Execution)
  function switchTab(name, btn) {
    document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.getElementById('tab-' + name).classList.add('active');
    btn.classList.add('active');
  }

  // Exec method tabs
  function switchExec(method, btn) {
    document.querySelectorAll('.exec-content').forEach(c => c.classList.remove('active'));
    document.querySelectorAll('.exec-tab').forEach(b => {
      b.className = 'exec-tab';
    });
    document.getElementById('exec-' + method).classList.add('active');
    btn.classList.add('active-' + method);
  }

  // Session accordion
  function toggleSession(el) {
    el.classList.toggle('open');
  }

  // Close on ESC
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeOverlay();
  });
