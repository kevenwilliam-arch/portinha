/* Portinha · Sushi Bar & Omakasê — Interações, Reservas e Segurança (LGPD) */
(() => {
  'use strict';

  const CONFIG = Object.freeze({
    whatsapp: '5521999656524',
    portalOficial: 'https://portinhaomakase.manus.space',
    totalAssentos: 12,
    maxPorReserva: 6,
    cooldownMs: 15000,
    keys: Object.freeze({
      consent: 'portinha_lgpd_consent_v1',
      reservas: 'portinha_reservas_v1',
      prefs: 'portinha_prefs_v1',
      lastSubmit: 'portinha_last_submit_v1',
    }),
    turnos: Object.freeze({
      omakase: ['19:00', '21:30'],
      balcao: ['12:00', '13:30', '15:00'],
    }),
  });

  document.documentElement.classList.add('js');

  // ===== Utilitários seguros =====
  const cleanText = (val, maxLen = 120) =>
    String(val ?? '')
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .replace(/[<>]/g, '')
      .trim()
      .slice(0, maxLen);

  const safeJSONParse = (raw, fallback) => {
    try {
      const parsed = JSON.parse(raw);
      return parsed ?? fallback;
    } catch {
      return fallback;
    }
  };

  const storageGet = (key, fallback) => {
    try {
      const raw = window.localStorage.getItem(key);
      return raw === null ? fallback : safeJSONParse(raw, fallback);
    } catch {
      return fallback;
    }
  };

  const storageSet = (key, value) => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  };

  const storageRemove = (key) => {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignora em navegação privada restrita
    }
  };

  const setSecureCookie = (name, value, days = 180) => {
    const expires = new Date(Date.now() + days * 864e5).toUTCString();
    const secureFlag = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax${secureFlag}`;
  };

  const deleteCookie = (name) => {
    document.cookie = `${encodeURIComponent(name)}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax`;
  };

  const waUrl = (msg) =>
    `https://api.whatsapp.com/send/?phone=${CONFIG.whatsapp}&text=${encodeURIComponent(msg)}&type=phone_number&app_absent=0`;

  const formatarDataBR = (iso) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  };

  const getRioNow = () => {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        weekday: 'short',
        hour12: false,
      }).formatToParts(new Date());
      const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
      const wkMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      return {
        iso: `${map.year}-${map.month}-${map.day}`,
        weekday: wkMap[map.weekday] ?? new Date().getDay(),
        hour: Number(map.hour),
        minute: Number(map.minute),
      };
    } catch {
      const d = new Date();
      return {
        iso: d.toISOString().slice(0, 10),
        weekday: d.getDay(),
        hour: d.getHours(),
        minute: d.getMinutes(),
      };
    }
  };

  const isDiaAberto = (iso) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    const [y, m, d] = iso.split('-').map(Number);
    const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    return day >= 2 && day <= 6; // Terça (2) a Sábado (6)
  };

  const proximoDiaAberto = (startIso) => {
    const [y, m, d] = startIso.split('-').map(Number);
    const cursor = new Date(Date.UTC(y, m - 1, d));
    for (let i = 0; i < 8; i += 1) {
      const dow = cursor.getUTCDay();
      if (dow >= 2 && dow <= 6) return cursor.toISOString().slice(0, 10);
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return startIso;
  };

  const gerarCodigo = () => {
    const year = new Date().getFullYear();
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let suffix = '';
    if (window.crypto?.getRandomValues) {
      const bytes = new Uint8Array(4);
      window.crypto.getRandomValues(bytes);
      suffix = Array.from(bytes, (b) => chars[b % chars.length]).join('');
    } else {
      for (let i = 0; i < 4; i += 1) {
        suffix += chars[Math.floor(Math.random() * chars.length)];
      }
    }
    return `PRT-${year}-${suffix}`;
  };

  // ===== Entrada do hero e navegação =====
  requestAnimationFrame(() => {
    document.getElementById('inicio')?.classList.add('is-pronto');
  });

  const topo = document.getElementById('topo');
  const abrirMenu = document.getElementById('abrir');
  const aoRolar = () => topo?.classList.toggle('is-rolou', window.scrollY > 20);
  aoRolar();
  window.addEventListener('scroll', aoRolar, { passive: true });

  abrirMenu?.addEventListener('click', () => {
    const aberto = topo.classList.toggle('is-aberto');
    abrirMenu.setAttribute('aria-expanded', String(aberto));
  });
  document.querySelectorAll('#menu a').forEach((link) => {
    link.addEventListener('click', () => {
      topo?.classList.remove('is-aberto');
      abrirMenu?.setAttribute('aria-expanded', 'false');
    });
  });

  // ===== Status de funcionamento ao vivo (Rio / Brasília) =====
  const atualizarStatusHorario = () => {
    const rio = getRioNow();
    const abertoDia = rio.weekday >= 2 && rio.weekday <= 6;
    const minutos = rio.hour * 60 + rio.minute;
    const balcaoAbertoAgora = abertoDia && minutos >= 12 * 60 && minutos < 17 * 60;

    const pill = document.getElementById('agora');
    if (pill) {
      pill.classList.remove('tag--viva', 'tag--fechado');
      const dot = document.createElement('i');
      pill.textContent = '';
      pill.appendChild(dot);
      if (balcaoAbertoAgora) {
        pill.classList.add('tag--viva');
        pill.appendChild(document.createTextNode('Balcão livre aberto agora'));
      } else if (abertoDia) {
        pill.classList.add('tag--viva');
        pill.appendChild(document.createTextNode('Aberto hoje · 12h às 17h'));
      } else {
        pill.classList.add('tag--fechado');
        pill.appendChild(document.createTextNode('Fechado hoje · abre terça'));
      }
    }

    const heroStatus = document.getElementById('hero-status');
    if (heroStatus) {
      heroStatus.classList.remove('tag--viva', 'tag--fechado');
      const dot = document.createElement('i');
      heroStatus.textContent = '';
      heroStatus.appendChild(dot);
      if (balcaoAbertoAgora) {
        heroStatus.classList.add('tag--viva');
        heroStatus.appendChild(document.createTextNode('Balcão aberto agora · até 17h'));
      } else if (abertoDia) {
        heroStatus.classList.add('tag--viva');
        heroStatus.appendChild(document.createTextNode('Ter a sáb · 12h às 17h'));
      } else {
        heroStatus.classList.add('tag--fechado');
        heroStatus.appendChild(document.createTextNode('Reservas abertas · Ter a sáb'));
      }
    }

    document.querySelectorAll('.horario__lista li').forEach((li) => li.classList.remove('is-hoje'));
    if (abertoDia) {
      document.querySelector('.horario__lista li[data-dia="balcao"]')?.classList.add('is-hoje');
    } else if (rio.weekday === 0) {
      document.querySelector('.horario__lista li[data-dia="dom"]')?.classList.add('is-hoje');
    } else {
      document.querySelector('.horario__lista li[data-dia="seg"]')?.classList.add('is-hoje');
    }
  };
  atualizarStatusHorario();

  // ===== Abas do cardápio =====
  const abas = [...document.querySelectorAll('.aba')];
  const ativarAba = (aba, focar = false) => {
    abas.forEach((a) => {
      const ativa = a === aba;
      a.setAttribute('aria-selected', String(ativa));
      a.tabIndex = ativa ? 0 : -1;
      const painel = document.getElementById(a.getAttribute('aria-controls'));
      if (painel) {
        painel.hidden = !ativa;
        if (ativa) {
          painel.classList.remove('is-entra');
          void painel.offsetWidth;
          painel.classList.add('is-entra');
        }
      }
    });
    if (focar) aba.focus();
  };
  abas.forEach((aba, i) => {
    aba.addEventListener('click', () => ativarAba(aba));
    aba.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const prox = abas[(i + (e.key === 'ArrowRight' ? 1 : -1) + abas.length) % abas.length];
      ativarAba(prox, true);
    });
  });

  // ===== Modals & Lightbox =====
  let lastFocused = null;

  const closeModal = (modal) => {
    if (!modal) return;
    modal.hidden = true;
    document.body.style.overflow = '';
    if (lastFocused && typeof lastFocused.focus === 'function') {
      lastFocused.focus();
      lastFocused = null;
    }
  };

  const openModal = (id) => {
    const modal = document.getElementById(id);
    if (!modal) return;
    lastFocused = document.activeElement;
    document.querySelectorAll('.modal-backdrop').forEach((m) => {
      if (m !== modal) m.hidden = true;
    });
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    modal.querySelector('[data-close-modal]')?.focus();
  };

  document.querySelectorAll('[data-open-modal]').forEach((btn) => {
    btn.addEventListener('click', () => openModal(btn.dataset.openModal));
  });
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(backdrop);
    });
    backdrop.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(backdrop));
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const aberta = document.querySelector('.modal-backdrop:not([hidden])');
    if (aberta) closeModal(aberta);
  });

  // Lightbox
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxCaption = document.getElementById('lightbox-caption');
  document.querySelectorAll('[data-lightbox]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!lightboxImg || !lightboxCaption) return;
      const src = btn.dataset.lightbox || '';
      if (!/^img\//.test(src)) return; // permite apenas caminhos locais de imagem
      lightboxImg.src = src;
      lightboxImg.alt = btn.dataset.caption || 'Foto do Portinha Sushi Bar';
      lightboxCaption.textContent = btn.dataset.caption || '';
      openModal('modal-lightbox');
    });
  });

  // ===== Sistema de Consentimento de Cookies (LGPD) =====
  const cookieBanner = document.getElementById('cookie-banner');
  const optPref = document.getElementById('opt-preferencias');
  const optEst = document.getElementById('opt-estatisticas');

  const getConsent = () => {
    const saved = storageGet(CONFIG.keys.consent, null);
    if (!saved || saved.version !== 1) return null;
    return saved;
  };

  const applyConsent = (preferencias, estatisticas) => {
    const record = {
      version: 1,
      essenciais: true,
      preferencias: Boolean(preferencias),
      estatisticas: Boolean(estatisticas),
      updatedAt: new Date().toISOString(),
    };
    storageSet(CONFIG.keys.consent, record);
    setSecureCookie('portinha_consent', `p${record.preferencias ? 1 : 0}_s${record.estatisticas ? 1 : 0}`, 180);
    if (!record.preferencias) {
      storageRemove(CONFIG.keys.prefs);
    }
    if (optPref) optPref.checked = record.preferencias;
    if (optEst) optEst.checked = record.estatisticas;
    if (cookieBanner) cookieBanner.hidden = true;
  };

  const currentConsent = getConsent();
  if (!currentConsent && cookieBanner) {
    cookieBanner.hidden = false;
  } else if (currentConsent) {
    if (optPref) optPref.checked = Boolean(currentConsent.preferencias);
    if (optEst) optEst.checked = Boolean(currentConsent.estatisticas);
  }

  document.getElementById('cookie-aceitar')?.addEventListener('click', () => applyConsent(true, true));
  document.getElementById('cookie-essenciais')?.addEventListener('click', () => applyConsent(false, false));
  document.getElementById('cookie-modal-essenciais')?.addEventListener('click', () => {
    applyConsent(false, false);
    closeModal(document.getElementById('modal-cookies'));
  });
  document.getElementById('cookie-salvar')?.addEventListener('click', () => {
    applyConsent(Boolean(optPref?.checked), Boolean(optEst?.checked));
    closeModal(document.getElementById('modal-cookies'));
  });

  // ===== Sistema de Reservas Interativo (12 lugares no balcão) =====
  const inputData = document.getElementById('res-data');
  const turnosContainer = document.getElementById('res-turnos');
  const mapaAssentos = document.getElementById('mapa-assentos');
  const avisoFechado = document.getElementById('aviso-dia-fechado');
  const statusVagas = document.getElementById('status-vagas');
  const resumoTitulo = document.getElementById('resumo-titulo');
  const resumoDetalhe = document.getElementById('resumo-detalhe');
  const feedbackBox = document.getElementById('reserva-feedback');
  const formReserva = document.getElementById('form-reserva');
  const minhasBox = document.getElementById('minhas-reservas-box');
  const minhasLista = document.getElementById('minhas-reservas-lista');
  const qtdMinhas = document.getElementById('qtd-minhas-reservas');

  const rioNow = getRioNow();
  const initialDate = proximoDiaAberto(rioNow.iso);
  const prefs = getConsent()?.preferencias ? storageGet(CONFIG.keys.prefs, {}) : {};

  const state = {
    exp: prefs.exp === 'balcao' ? 'balcao' : 'omakase',
    data: initialDate,
    turno: prefs.exp === 'balcao' ? CONFIG.turnos.balcao[0] : CONFIG.turnos.omakase[0],
    selecionados: [],
    ultimaReserva: null,
  };

  if (inputData) {
    inputData.min = rioNow.iso;
    inputData.value = state.data;
  }

  const getReservas = () => {
    const list = storageGet(CONFIG.keys.reservas, []);
    return Array.isArray(list) ? list : [];
  };

  const salvarPrefsSePermitido = () => {
    if (getConsent()?.preferencias) {
      storageSet(CONFIG.keys.prefs, { exp: state.exp, turno: state.turno });
    }
  };

  // Gera ocupação demonstrativa determinística por data+experiência+turno
  const getOcupadosDemo = (data, exp, turno) => {
    const seedStr = `${data}|${exp}|${turno}`;
    let hash = 0;
    for (let i = 0; i < seedStr.length; i += 1) {
      hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
    }
    const demoSet = new Set();
    const qtd = exp === 'omakase' ? 2 + (hash % 4) : (hash % 3);
    for (let i = 0; i < qtd; i += 1) {
      const seat = ((hash + i * 5) % CONFIG.totalAssentos) + 1;
      demoSet.add(seat);
    }
    return demoSet;
  };

  const getAssentosOcupados = (data, exp, turno) => {
    const occ = getOcupadosDemo(data, exp, turno);
    getReservas().forEach((r) => {
      if (r.data === data && r.exp === exp && r.turno === turno && Array.isArray(r.assentos)) {
        r.assentos.forEach((s) => occ.add(Number(s)));
      }
    });
    return occ;
  };

  const showFeedback = (msg, ok = false) => {
    if (!feedbackBox) return;
    feedbackBox.textContent = msg;
    feedbackBox.classList.toggle('reserva-feedback--ok', ok);
    feedbackBox.hidden = false;
  };

  const hideFeedback = () => {
    if (feedbackBox) feedbackBox.hidden = true;
  };

  const setCampoErro = (id, msg) => {
    const el = document.getElementById(id);
    if (el) el.textContent = msg || '';
  };

  const expLabel = (exp) => (exp === 'omakase' ? 'Omakasê · Jantar' : 'Balcão Livre · Almoço');

  const atualizarResumo = () => {
    if (!resumoTitulo || !resumoDetalhe) return;
    const qtd = state.selecionados.length;
    const diaValido = isDiaAberto(state.data);
    resumoTitulo.textContent = `${expLabel(state.exp)} · ${formatarDataBR(state.data)} às ${state.turno}`;
    if (!diaValido) {
      resumoDetalhe.textContent = 'Data indisponível (fechado aos domingos e segundas). Escolha entre terça e sábado.';
    } else if (qtd === 0) {
      resumoDetalhe.textContent = 'Clique em 1 a 6 lugares no mapa do balcão ao lado.';
    } else {
      const ordenados = [...state.selecionados].sort((a, b) => a - b).map((n) => String(n).padStart(2, '0'));
      resumoDetalhe.textContent = `${qtd} ${qtd === 1 ? 'lugar selecionado' : 'lugares selecionados'}: assentos ${ordenados.join(', ')}.`;
    }
  };

  const renderTurnos = () => {
    if (!turnosContainer) return;
    turnosContainer.textContent = '';
    const lista = CONFIG.turnos[state.exp];
    if (!lista.includes(state.turno)) state.turno = lista[0];

    lista.forEach((h) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'turno-btn';
      btn.textContent = h;
      btn.setAttribute('aria-pressed', String(state.turno === h));
      btn.addEventListener('click', () => {
        state.turno = h;
        state.selecionados = [];
        hideFeedback();
        salvarPrefsSePermitido();
        renderTurnos();
        renderMapa();
        atualizarResumo();
      });
      turnosContainer.appendChild(btn);
    });
  };

  const renderMapa = () => {
    if (!mapaAssentos) return;
    mapaAssentos.textContent = '';
    const diaAberto = isDiaAberto(state.data);
    if (avisoFechado) avisoFechado.hidden = diaAberto;

    const ocupados = getAssentosOcupados(state.data, state.exp, state.turno);
    let livres = 0;

    for (let i = 1; i <= CONFIG.totalAssentos; i += 1) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'assento';
      const ocupado = !diaAberto || ocupados.has(i);
      const selecionado = state.selecionados.includes(i);

      if (!ocupado) livres += 1;
      if (selecionado) btn.classList.add('assento--selecionado');
      btn.disabled = ocupado;
      btn.setAttribute('aria-pressed', String(selecionado));
      btn.setAttribute(
        'aria-label',
        `Assento ${i}, ${ocupado ? 'ocupado ou indisponível' : selecionado ? 'selecionado' : 'disponível'}`
      );

      const num = document.createElement('strong');
      num.textContent = String(i).padStart(2, '0');
      const status = document.createElement('span');
      status.textContent = !diaAberto ? 'Fech.' : ocupados.has(i) ? 'Ocup.' : selecionado ? 'Selec.' : 'Livre';

      btn.appendChild(num);
      btn.appendChild(status);

      btn.addEventListener('click', () => {
        hideFeedback();
        if (state.selecionados.includes(i)) {
          state.selecionados = state.selecionados.filter((s) => s !== i);
        } else if (state.selecionados.length >= CONFIG.maxPorReserva) {
          showFeedback(`Você pode selecionar até ${CONFIG.maxPorReserva} lugares por pré-reserva online. Para grupos maiores, fale no WhatsApp.`);
          return;
        } else {
          state.selecionados.push(i);
        }
        renderMapa();
        atualizarResumo();
      });

      mapaAssentos.appendChild(btn);
    }

    if (statusVagas) {
      statusVagas.textContent = diaAberto
        ? `${livres} de ${CONFIG.totalAssentos} lugares livres`
        : 'Dia fechado';
    }
  };

  const renderMinhasReservas = () => {
    if (!minhasBox || !minhasLista || !qtdMinhas) return;
    const lista = getReservas();
    minhasLista.textContent = '';
    if (lista.length === 0) {
      minhasBox.hidden = true;
      return;
    }
    minhasBox.hidden = false;
    qtdMinhas.textContent = `${lista.length} ${lista.length === 1 ? 'registro' : 'registros'}`;

    lista.forEach((r) => {
      const card = document.createElement('div');
      card.className = 'res-item';

      const info = document.createElement('div');
      const code = document.createElement('strong');
      code.textContent = r.codigo;
      const det = document.createElement('span');
      const assentosFmt = (r.assentos || []).map((s) => String(s).padStart(2, '0')).join(', ');
      det.textContent = `${expLabel(r.exp)} · ${formatarDataBR(r.data)} às ${r.turno} · Assentos ${assentosFmt}`;
      info.appendChild(code);
      info.appendChild(det);

      const acoes = document.createElement('div');
      acoes.className = 'res-item__acoes';

      const zapBtn = document.createElement('a');
      zapBtn.className = 'botao botao--sutil';
      zapBtn.href = waUrl(montarMensagemWhatsApp(r));
      zapBtn.target = '_blank';
      zapBtn.rel = 'noopener noreferrer';
      zapBtn.textContent = 'WhatsApp';

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'botao botao--sutil';
      delBtn.textContent = 'Cancelar';
      delBtn.addEventListener('click', () => {
        const restantes = getReservas().filter((item) => item.codigo !== r.codigo);
        storageSet(CONFIG.keys.reservas, restantes);
        renderMinhasReservas();
        renderMapa();
      });

      acoes.appendChild(zapBtn);
      acoes.appendChild(delBtn);
      card.appendChild(info);
      card.appendChild(acoes);
      minhasLista.appendChild(card);
    });
  };

  const montarMensagemWhatsApp = (r) => {
    const assentosFmt = [...r.assentos].sort((a, b) => a - b).map((s) => String(s).padStart(2, '0')).join(', ');
    const linhas = [
      `Olá! Fiz uma pré-reserva no site do Portinha Sushi Bar:`,
      `Código: ${r.codigo}`,
      `Experiência: ${expLabel(r.exp)}`,
      `Data: ${formatarDataBR(r.data)} às ${r.turno}`,
      `Lugares (${r.assentos.length}): assentos ${assentosFmt}`,
      `Nome: ${r.nome}`,
      `Telefone: ${r.telefone}`,
    ];
    if (r.ocasiao) linhas.push(`Ocasião: ${r.ocasiao}`);
    if (r.restricoes) linhas.push(`Restrições/alergias: ${r.restricoes}`);
    linhas.push('Gostaria de confirmar a disponibilidade. Obrigado!');
    return linhas.join('\n');
  };

  const baixarICS = (r) => {
    const [y, m, d] = r.data.split('-');
    const [hh, mm] = r.turno.split(':');
    const startH = Number(hh);
    const startM = Number(mm);
    const endH = startH + 2;
    const pad = (n) => String(n).padStart(2, '0');
    const dtStart = `${y}${m}${d}T${pad(startH)}${pad(startM)}00`;
    const dtEnd = `${y}${m}${d}T${pad(endH)}${pad(startM)}00`;
    const assentosFmt = r.assentos.map((s) => pad(s)).join(', ');

    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Portinha Sushi Bar//Reserva//PT-BR',
      'BEGIN:VEVENT',
      `UID:${r.codigo}@portinha-leblon`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`,
      `DTSTART:${dtStart}`,
      `DTEND:${dtEnd}`,
      `SUMMARY:Portinha · ${expLabel(r.exp)} (${r.codigo})`,
      `LOCATION:Rua Juquiá, 61 - Leblon, Rio de Janeiro - RJ`,
      `DESCRIPTION:Pré-reserva ${r.codigo} · Assentos: ${assentosFmt}. Confirme pelo WhatsApp +55 (21) 99965-6524 ou ${CONFIG.portalOficial}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${r.codigo}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const abrirComprovante = (r) => {
    const box = document.getElementById('comprovante-detalhes');
    if (!box) return;
    box.textContent = '';

    const code = document.createElement('div');
    code.className = 'comprovante__codigo';
    code.textContent = r.codigo;
    box.appendChild(code);

    const dl = document.createElement('dl');
    const rows = [
      ['Experiência', expLabel(r.exp)],
      ['Data e horário', `${formatarDataBR(r.data)} às ${r.turno}`],
      ['Assentos no balcão', r.assentos.map((s) => String(s).padStart(2, '0')).join(', ')],
      ['Nome', r.nome],
      ['WhatsApp', r.telefone],
    ];
    if (r.restricoes) rows.push(['Restrições', r.restricoes]);

    rows.forEach(([label, value]) => {
      const row = document.createElement('div');
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      dd.textContent = value;
      row.appendChild(dt);
      row.appendChild(dd);
      dl.appendChild(row);
    });
    box.appendChild(dl);

    const zapLink = document.getElementById('btn-confirmar-zap');
    if (zapLink) zapLink.href = waUrl(montarMensagemWhatsApp(r));

    state.ultimaReserva = r;
    openModal('modal-confirmacao');
  };

  document.getElementById('btn-copiar-codigo')?.addEventListener('click', async (e) => {
    const code = state.ultimaReserva?.codigo;
    if (!code) return;
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(code);
      btn.textContent = 'Copiado!';
      setTimeout(() => { btn.textContent = 'Copiar código'; }, 1800);
    } catch {
      btn.textContent = code;
    }
  });

  document.getElementById('btn-baixar-ics')?.addEventListener('click', () => {
    if (state.ultimaReserva) baixarICS(state.ultimaReserva);
  });

  document.querySelectorAll('.exp-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextExp = btn.dataset.exp === 'balcao' ? 'balcao' : 'omakase';
      state.exp = nextExp;
      state.turno = CONFIG.turnos[nextExp][0];
      state.selecionados = [];
      document.querySelectorAll('.exp-btn').forEach((b) => {
        b.setAttribute('aria-pressed', String(b === btn));
      });
      hideFeedback();
      salvarPrefsSePermitido();
      renderTurnos();
      renderMapa();
      atualizarResumo();
    });
  });

  if (state.exp === 'balcao') {
    document.querySelectorAll('.exp-btn').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.exp === 'balcao'));
    });
  }

  inputData?.addEventListener('change', () => {
    const val = inputData.value;
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
      state.data = val;
      state.selecionados = [];
      hideFeedback();
      renderMapa();
      atualizarResumo();
    }
  });

  document.getElementById('btn-limpar-assentos')?.addEventListener('click', () => {
    state.selecionados = [];
    hideFeedback();
    renderMapa();
    atualizarResumo();
  });

  formReserva?.addEventListener('submit', (e) => {
    e.preventDefault();
    hideFeedback();
    setCampoErro('erro-nome', '');
    setCampoErro('erro-telefone', '');
    setCampoErro('erro-email', '');
    setCampoErro('erro-lgpd', '');

    // 1. Verificação anti-bot (honeypot)
    const hp = document.getElementById('website-check')?.value || '';
    if (hp.trim() !== '') return;

    // 2. Rate limiting simples no cliente
    const last = Number(storageGet(CONFIG.keys.lastSubmit, 0));
    if (Date.now() - last < CONFIG.cooldownMs) {
      const wait = Math.ceil((CONFIG.cooldownMs - (Date.now() - last)) / 1000);
      showFeedback(`Aguarde ${wait}s antes de enviar uma nova pré-reserva.`);
      return;
    }

    // 3. Validação da data e assentos
    if (!isDiaAberto(state.data) || state.data < rioNow.iso) {
      showFeedback('Escolha uma data futura válida entre terça e sábado.');
      return;
    }
    if (state.selecionados.length === 0) {
      showFeedback('Selecione ao menos 1 lugar disponível no mapa do balcão.');
      return;
    }

    // 4. Validação dos campos pessoais
    const nome = cleanText(document.getElementById('res-nome')?.value, 80);
    const telefone = cleanText(document.getElementById('res-telefone')?.value, 20);
    const email = cleanText(document.getElementById('res-email')?.value, 100);
    const ocasiao = cleanText(document.getElementById('res-ocasiao')?.value, 60);
    const restricoes = cleanText(document.getElementById('res-restricoes')?.value, 260);
    const lgpd = Boolean(document.getElementById('res-lgpd')?.checked);

    let hasError = false;
    if (nome.length < 3) {
      setCampoErro('erro-nome', 'Informe seu nome completo (mínimo 3 caracteres).');
      hasError = true;
    }
    const digits = telefone.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 13) {
      setCampoErro('erro-telefone', 'Informe um WhatsApp/telefone válido com DDD.');
      hasError = true;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      setCampoErro('erro-email', 'Formato de e-mail inválido.');
      hasError = true;
    }
    if (!lgpd) {
      setCampoErro('erro-lgpd', 'É necessário aceitar a Política de Privacidade (LGPD) para prosseguir.');
      hasError = true;
    }
    if (hasError) return;

    // 5. Confere conflito antes de salvar
    const ocupados = getAssentosOcupados(state.data, state.exp, state.turno);
    if (state.selecionados.some((s) => ocupados.has(s))) {
      showFeedback('Um dos assentos escolhidos acabou de ficar ocupado. Atualize sua seleção.');
      state.selecionados = [];
      renderMapa();
      atualizarResumo();
      return;
    }

    const novaReserva = {
      codigo: gerarCodigo(),
      exp: state.exp,
      data: state.data,
      turno: state.turno,
      assentos: [...state.selecionados].sort((a, b) => a - b),
      nome,
      telefone,
      email,
      ocasiao,
      restricoes,
      criadaEm: new Date().toISOString(),
    };

    const lista = getReservas();
    lista.unshift(novaReserva);
    storageSet(CONFIG.keys.reservas, lista.slice(0, 20));
    storageSet(CONFIG.keys.lastSubmit, Date.now());

    state.selecionados = [];
    formReserva.reset();
    renderMapa();
    renderMinhasReservas();
    atualizarResumo();
    showFeedback(`Pré-reserva ${novaReserva.codigo} salva neste navegador. Envie no WhatsApp ou confirme no portal oficial.`, true);
    abrirComprovante(novaReserva);
  });

  // Limpeza completa de dados locais (direito de exclusão LGPD)
  document.getElementById('btn-limpar-dados-locais')?.addEventListener('click', () => {
    Object.values(CONFIG.keys).forEach(storageRemove);
    deleteCookie('portinha_consent');
    state.selecionados = [];
    renderMapa();
    renderMinhasReservas();
    atualizarResumo();
    closeModal(document.getElementById('modal-privacidade'));
    if (cookieBanner) cookieBanner.hidden = false;
  });

  renderTurnos();
  renderMapa();
  renderMinhasReservas();
  atualizarResumo();

  // ===== Animação ao rolar e contadores =====
  const reduzir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const contar = (el) => {
    const ate = Number(el.dataset.ate || 0);
    if (reduzir) {
      el.textContent = String(ate);
      return;
    }
    const t0 = performance.now();
    const passo = (t) => {
      const p = Math.min(1, (t - t0) / 1300);
      el.textContent = String(Math.round(ate * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  };

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visivel');
        entry.target.querySelectorAll?.('.conta').forEach(contar);
        io.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.1 });

    document.querySelectorAll('.revela, .numeros').forEach((el, i) => {
      el.style.transitionDelay = `${(i % 3) * 0.06}s`;
      io.observe(el);
    });
  } else {
    document.querySelectorAll('.revela').forEach((el) => el.classList.add('is-visivel'));
    document.querySelectorAll('.conta').forEach(contar);
  }

  const anoEl = document.getElementById('ano');
  if (anoEl) anoEl.textContent = String(new Date().getFullYear());
})();
