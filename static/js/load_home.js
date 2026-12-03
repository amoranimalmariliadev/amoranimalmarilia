var BASE = window.API_BASE;

/* ==========================================================================
   Carrosséis horizontais das seções (Eventos, Procura-se, Mutirões, Pets,
   Voluntários e Parcerias).

   Os cards chegam pela API (posts do Instagram, banco) e são inseridos
   dinamicamente no DOM. No mobile o scroll lateral (x-overflow) precisa
   continuar ativo à medida que as postagens aparecem, então reaplicamos
   as propriedades de scroll depois de cada renderização e sempre que a
   viewport muda (resize / rotação de tela).
   ========================================================================== */
var SELETOR_CARROSSEL = '.events-grid, .procura-grid, .mutirao-carrossel, .pet-carousel, .voluntarios-carrossel, .parcerias-grid';
var QUERY_MOBILE = '(max-width: 768px)';

function garantirOverflowX(el) {
  if (!el) return;
  if (window.matchMedia && window.matchMedia(QUERY_MOBILE).matches) {
    el.style.overflowX = 'auto';
    el.style.webkitOverflowScrolling = 'touch';
  } else {
    // No desktop o CSS assume o controle (o carrossel de pets usa marquee).
    el.style.overflowX = '';
    el.style.webkitOverflowScrolling = '';
  }
}

function garantirOverflowXCarrossel() {
  var els = document.querySelectorAll(SELETOR_CARROSSEL);
  for (var i = 0; i < els.length; i++) garantirOverflowX(els[i]);
}

document.addEventListener('DOMContentLoaded', function () {
  garantirOverflowXCarrossel();
  var aguardandoResize;
  function aoRedimensionar() {
    clearTimeout(aguardandoResize);
    aguardandoResize = setTimeout(garantirOverflowXCarrossel, 150);
  }
  window.addEventListener('resize', aoRedimensionar);
  window.addEventListener('orientationchange', aoRedimensionar);
});

document.addEventListener('DOMContentLoaded', function () {
  // /castracao alimenta a tabela de castrações e a contagem de vagas dos
  // mutirões. Compartilhamos uma única promise global para evitar requisições
  // repetidas de ~230 KB a cada carregamento da home. (O card "Nosso Impacto"
  // usa GET /castracao/resumo, mas reaproveita esta mesma promise no fallback
  // quando a rota de resumo não está disponível no servidor.)
  var pCastracao = window._castracaoPromise || (window._castracaoPromise = apiFetch('/castracao')
    .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
    .catch(function () { return []; }));

  apiFetch('/eventos')
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (data) { if (data && Array.isArray(data)) renderEvents(data); })
    .catch(function () {});

  pCastracao.then(function (data) { renderCastracoes(mergeCastracoes(data || [])); });

  apiFetch('/calendario_mutirao')
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .catch(function () { return []; })
    .then(function (dados) {
      var eventos = Array.isArray(dados) ? dados : [];
      return pCastracao.then(function (inscricoes) {
        renderMutiroes(eventos, Array.isArray(inscricoes) ? inscricoes : []);
      });
    })
    .catch(function () {});

  var pAdocao = apiFetch('/adocao').then(function(r){ if(!r.ok) throw new Error(); return r.json(); }).catch(function(){ return []; });
  var pVoluntario = apiFetch('/voluntario').then(function(r){ if(!r.ok) throw new Error(); return r.json(); }).catch(function(){ return []; });
  var pParceria = apiFetch('/parceria').then(function(r){ if(!r.ok) throw new Error(); return r.json(); }).catch(function(){ return []; });
  var pProcura = apiFetch('/procura_se').then(function(r){ if(!r.ok) throw new Error(); return r.json(); }).catch(function(){ return []; });
  Promise.allSettled([pAdocao,pVoluntario,pParceria,pProcura]).then(function(res){
    if (res[0].status==='fulfilled' && Array.isArray(res[0].value)) renderAnimais(res[0].value);
    if (res[1].status==='fulfilled' && Array.isArray(res[1].value)) renderVoluntarios(res[1].value);
    if (res[2].status==='fulfilled' && Array.isArray(res[2].value)) renderParcerias(res[2].value);
    if (res[3].status==='fulfilled' && Array.isArray(res[3].value)) renderProcuraSe(res[3].value);
  });
});

function renderEvents(events) {
  var container = document.querySelector('.events-grid');
  if (!container) return;
  container.innerHTML = '';
  var INSTAGRAM_URL = 'https://www.instagram.com/grupoamoranimal/';
  if (!events.length) {
    container.innerHTML =
      '<div class="section-empty-cta" style="width:100%;">' +
        '<i class="bi bi-calendar-heart" style="font-size:2.5rem;color:var(--brand-purple);"></i>' +
        '<h3>Eventos em breve</h3>' +
        '<p>Damos a largada de novos eventos em breve: feiras de ado\u00e7\u00e3o, bazares e mutir\u00f5es de castra\u00e7\u00e3o. Enquanto isso, acompanhe nosso Instagram e fique por dentro!</p>' +
        '<div class="cta-botoes">' +
          '<a class="btn btn-primary" href="pages/eventos.html"><i class="bi bi-calendar-event me-1"></i> Ver agenda de eventos</a>' +
          '<a class="btn-evento-insta" href="' + INSTAGRAM_URL + '" target="_blank" rel="noopener noreferrer"><i class="bi bi-instagram"></i> Seguir no Instagram</a>' +
        '</div>' +
      '</div>';
    garantirOverflowX(container);
    return;
  }
  var criadoEm = function (ev) {
    var t = ev.origem ? new Date(ev.origem).getTime() : NaN;
    if (isNaN(t)) t = ev.created_at ? new Date(ev.created_at).getTime() : NaN;
    return isNaN(t) ? (parseInt(ev.id, 10) || 0) : t;
  };
  events.slice().sort(function (a, b) { return criadoEm(b) - criadoEm(a); }).forEach(function (ev) {
    var card = document.createElement('div');
    card.className = 'event-card-hover';
    var instaUrl = window.Safe
      ? (window.Safe.safeUrl(ev.link || ev.url_instagram || '') || INSTAGRAM_URL)
      : (ev.link || ev.url_instagram || INSTAGRAM_URL);
    card.innerHTML =
      '<button class="btn-delete-evento admin-only" data-id="' + esc(ev.id) + '" title="Excluir evento"><i class="bi bi-x-lg"></i></button>' +
      '<div class="event-info">' +
        '<h3 class="event-titulo" style="margin-bottom:10px;">' + esc(ev.titulo) + '</h3>' +
        '<div class="event-meta">' +
          '<span><i class="bi bi-calendar-event"></i> ' + esc(fmtDate(ev.data_evento)) + '</span>' +
          '<span><i class="bi bi-geo-alt"></i> ' + esc(ev.local || ev.endereco || '') + '</span>' +
        '</div>' +
        '<p class="event-descricao">' + esc(ev.descricao) + '</p>' +
        '<a class="btn-evento-insta" href="' + esc(instaUrl) + '" target="_blank" rel="noopener noreferrer" title="Ver no Instagram"><i class="bi bi-instagram"></i> Ver no Instagram</a>' +
      '</div>' +
      '<div class="event-fotos-area" style="display:flex;align-items:center;justify-content:center;background:var(--bg-alt);color:#94a3b8;font-size:3rem;overflow:hidden;">' +
        (ev.fotos || ev.arquivo ? '<img loading="lazy" decoding="async" src="' + esc(imgUrl(ev.fotos || ev.arquivo, 'eventos')) + '" alt="' + esc(ev.titulo) + '">' : '<i class="bi bi-calendar-event"></i>') +
      '</div>';
    container.appendChild(card);
  });
  garantirOverflowX(container);
}

function mergeCastracoes(castracoes) {
  var all = [];
  if (Array.isArray(castracoes)) castracoes.forEach(function (c) {
    var tipo = (c.tipo || '').toLowerCase();
    var data = (tipo === 'mutirao') ? (c.agenda || c.origem || c.created_at) : (c.origem || c.created_at);
    all.push({ _origem: 'castracao', _raw: c, id: c.id,
      ticket: c.ticket, pet_nome: c.nome_pet || c.pet_nome, tutor_nome: c.nome || c.tutor_nome,
      especie: c.especie || c.pet_especie, sexo: c.sexo || c.pet_sexo, porte: c.porte || c.pet_porte,
      idade: c.idade || c.pet_idade, clinica: c.clinica, data: data,
      status: c.status, contato: c.contato || c.tutor_telefone, tipo: c.tipo || '',
      cpf: c.tutor_cpf || c.cpf || '', endereco: c.tutor_endereco || c.endereco || '', numero: c.tutor_numero || c.numero || '',
      bairro: c.tutor_bairro || c.bairro || '', cidade: c.tutor_cidade || c.cidade || '', estado: c.tutor_estado || c.estado || '',
      cep: c.tutor_cep || c.cep || '', agenda: c.dia_semana || c.agenda || '' });
  });
  all.sort(function (a, b) { return (b.data || '') > (a.data || '') ? 1 : -1; });
  return all;
}

function renderCastracaoHead(tab) {
  var thead = document.getElementById('castracaoTableHead');
  if (!thead) return;
  var cols = '<th>Data</th><th>Ticket</th><th>Pet</th><th>Respons\u00e1vel</th>';
  if (tab === 'clinica') {
    cols += '<th>A\u00e7\u00f5es</th>';
  } else {
    cols += '<th>Status</th><th>A\u00e7\u00f5es</th>';
  }
  thead.innerHTML = '<tr>' + cols + '</tr>';
}

function renderCastracoes(castracoes) {
  window._castracoesCache = castracoes || [];
  var tbody = document.querySelector('.castracao-table table tbody');
  if (!tbody) return;
  var tab = window.currentCastracaoTab || 'publico';
  renderCastracaoHead(tab);
  tbody.innerHTML = '';
  var secCastracao = document.getElementById('section-castracao');
  if (secCastracao) secCastracao.style.display = 'block';
  var safe = window.Safe || {};
  var isAdmin = safe.isAdmin ? safe.isAdmin() : document.body.classList.contains('admin-mode');
  function masked(value, fn) {
    if (isAdmin) return value || '';
    if (safe[fn]) return safe[fn](value || '');
    // Falha fechada: se security.js não carregar, não expõe o dado bruto.
    return value ? '***' : '';
  }
  var colCount = (tab === 'clinica') ? 5 : 6;
  if (!castracoes.length) {
    tbody.innerHTML = '<tr><td colspan="' + colCount + '" class="text-center text-muted">' +
      '<i class="bi bi-info-circle me-1"></i>Nenhum agendamento no momento. ' +
      '<a href="pages/castracao.html" class="btn btn-primary btn-sm" style="margin-left:6px;"><i class="bi bi-plus-circle me-1"></i>Fazer agendamento</a></td></tr>';
    return;
  }
  castracoes.forEach(function (c) {
    var ticketNum = c.ticket || '';
    var isAtendido = (c.status || '').toLowerCase() === 'atendido';
    var tr = document.createElement('tr');
    if (isAtendido) { tr.className = 'status-atendido'; tr.style.display = window.showAtendidos ? 'table-row' : 'none'; }
    tr.setAttribute('data-ticket', ticketNum);
    tr.setAttribute('data-pet', c.pet_nome || '');
    tr.setAttribute('data-responsavel', masked(c.tutor_nome, 'maskName'));
    tr.setAttribute('data-especie', c.especie || '');
    tr.setAttribute('data-sexo', c.sexo || '');
    tr.setAttribute('data-porte', c.porte || '');
    tr.setAttribute('data-idade', c.idade || '');
    tr.setAttribute('data-clinica', c.clinica || '');
    tr.setAttribute('data-data', fmtDate(c.data));
    tr.setAttribute('data-status', c.status || 'Pendente');
    tr.setAttribute('data-contato', masked(c.contato, 'maskPhone'));
    tr.setAttribute('data-tipo', c.tipo || '');
    tr.setAttribute('data-dia', c.agenda || '');
    tr.setAttribute('data-cpf', masked(c.cpf, 'maskCpf'));
    tr.setAttribute('data-endereco', masked(c.endereco, 'maskAddress'));
    tr.setAttribute('data-numero', masked(c.numero, 'maskGeneric'));
    tr.setAttribute('data-bairro', masked(c.bairro, 'maskGeneric'));
    tr.setAttribute('data-cidade', masked(c.cidade, 'maskGeneric'));
    tr.setAttribute('data-estado', masked(c.estado, 'maskGeneric'));
    tr.setAttribute('data-cep', masked(c.cep, 'maskCep'));
    // Ticket sempre sem link (a a\u00e7\u00e3o de atender fica na coluna A\u00e7\u00f5es da aba Cl\u00ednica)
    var ticketHtml = '<strong>' + esc(ticketNum) + '</strong>';
    var tipoLabel = '';
    var tipoNorm = (c.tipo || '').toLowerCase();
    if (tipoNorm === 'mutirao') tipoLabel = '<span class="badge" style="background:#10b981;color:#fff;"><i class="bi bi-people me-1"></i>Mutir\u00e3o</span>';
    else if (tipoNorm === 'baixo_custo') tipoLabel = '<span class="badge" style="background:#0ea5e9;color:#fff;"><i class="bi bi-tag me-1"></i>Baixo Custo</span>';
    else if (tipoNorm === 'pets_rua') tipoLabel = '<span class="badge" style="background:#f59e0b;color:#fff;"><i class="bi bi-paw me-1"></i>Pet de Rua</span>';
    var statusHtml = isAtendido
      ? '<span class="btn-status-atendido"><i class="bi bi-check-circle-fill"></i> Atendido</span>'
      : '<span class="btn-status-atendido" style="background:#fef3c7;color:#92400e;opacity:1;"><i class="bi bi-hourglass-split"></i> Pendente</span>';
    var actionsHtml = '';
    if (tab === 'clinica') {
      // Aba Cl\u00ednica: apenas o bot\u00e3o Atender (altera Pendente -> Atendido)
      actionsHtml = isAtendido
        ? '<span class="btn-status-atendido"><i class="bi bi-check-circle-fill"></i> Atendido</span>'
        : '<button class="btn-atender" data-id="' + esc(c.id) + '" onclick="atenderTicket(this)"><i class="bi bi-check2"></i> Atender</button>';
    } else if (tab === 'admin') {
      // Aba Administrador (exige login): apenas excluir linha
      actionsHtml = '<button class="btn-excluir-castracao admin-only" onclick="excluirCastracao(this)" data-id="' + esc(c.id) + '" title="Excluir"><i class="bi bi-trash"></i> Excluir</button>';
    } else {
      // Aba P\u00fablico: download do comprovante em PDF
      actionsHtml = '<button class="btn-comprovante" onclick="gerarComprovante(this)"><i class="bi bi-file-earmark-text"></i> Comprovante</button>';
    }

    var responsavelExibicao = isAdmin
      ? (c.tutor_nome || '')
      : (safe.maskName ? safe.maskName(c.tutor_nome || '') : (c.tutor_nome ? '***' : ''));
    var cells =
      '<td data-label="Data">' + esc(fmtDate(c.data)) + '</td>' +
      '<td data-label="Ticket">' + ticketHtml + (tipoLabel ? '<br>' + tipoLabel : '') + '</td>' +
      '<td data-label="Pet">' + esc(c.pet_nome) + '</td>' +
      '<td data-label="Respons\u00e1vel">' + esc(responsavelExibicao) + '</td>';
    if (tab !== 'clinica') cells += '<td data-label="Status">' + statusHtml + '</td>';
    cells += '<td data-label="A\u00e7\u00f5es">' + actionsHtml + '</td>';
    tr.innerHTML = cells;
    tbody.appendChild(tr);
  });
}

function renderMutiroes(eventos, inscricoes) {
  var container = document.getElementById('mutiroesGrid');
  if (!container) return;
  container.innerHTML = '';

  var diasSemana = ['Domingo', 'Segunda-feira', 'Ter\u00e7a-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'S\u00e1bado'];

  var hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  var hojeISO = hoje.getFullYear() + '-' + String(hoje.getMonth() + 1).padStart(2, '0') + '-' + String(hoje.getDate()).padStart(2, '0');

  var ativos = eventos.filter(function (ev) {
    if (ev.arquivado) return false;
    var dataISO = (ev.data_evento || ev.data || '').split('T')[0];
    if (!dataISO) return false;
    return dataISO >= hojeISO;
  }).sort(function (a, b) {
    return (a.data_evento || a.data || '') > (b.data_evento || b.data || '') ? 1 : -1;
  });

  var sec = document.getElementById('section-castracao');
  if (ativos.length > 0 && sec) sec.style.display = 'block';

  if (ativos.length === 0) {
    container.innerHTML =
      '<div class="section-empty-cta" style="width:100%;">' +
        '<i class="bi bi-calendar-heart" style="font-size:2.5rem;color:var(--brand-green);"></i>' +
        '<h3>Novas datas em breve</h3>' +
        '<p>Nenhum mutir\u00e3o ativo no momento. Acompanhe nosso calend\u00e1rio \u2014 novas datas de castra\u00e7\u00e3o gratuita chegam em breve!</p>' +
        '<div class="cta-botoes">' +
          '<a class="btn btn-primary" href="pages/castracao_mutirao.html"><i class="bi bi-calendar-event me-1"></i> Ver calend\u00e1rio de mutir\u00f5es</a>' +
          '<a class="button button-highlight" href="pages/castracao.html"><i class="bi bi-plus-circle me-1"></i> Novo Agendamento</a>' +
        '</div>' +
      '</div>';
    garantirOverflowX(container);
    return;
  }

  ativos.forEach(function (ev) {
    var dataISO = (ev.data_evento || ev.data || '').split('T')[0];
    var dataBR = fmtDate(dataISO);
    var diaSem = '';
    var partes = dataISO.split('-');
    if (partes.length === 3) diaSem = diasSemana[new Date(+partes[0], +partes[1] - 1, +partes[2]).getDay()] || '+';
    var limiteBR = ev.data_limite ? fmtDate(ev.data_limite) : '';
    var local = ev.clinica || ev.local || '';
    var endereco = ev.endereco || '';
    var especie = (ev.especie_padrao || '');
    var sexo = (ev.sexo_padrao || 'Ambos');
    var periodo = (ev.periodo || '');

    var badgeHtml = '';
    if (especie.toLowerCase() === 'gato') badgeHtml += '<span class="badge" style="background:#a855f7;color:#fff;">Gatos</span>';
    else if (especie.toLowerCase() === 'cachorro') badgeHtml += '<span class="badge" style="background:#f59e0b;color:#fff;">Cachorros</span>';
    else badgeHtml += '<span class="badge" style="background:#10b981;color:#fff;">Gatos e Cachorros</span>';
    if (sexo.toLowerCase() === 'macho' || sexo.toLowerCase() === 'f\u00eamea') badgeHtml += '<span class="badge" style="background:#0ea5e9;color:#fff;">' + esc(sexo) + '</span>';
    if (periodo) badgeHtml += '<span class="badge" style="background:#f43f5e;color:#fff;">' + esc(periodo.charAt(0).toUpperCase() + periodo.slice(1).toLowerCase()) + '</span>';

    var usadas = 0;
    if (inscricoes && inscricoes.length) {
      inscricoes.forEach(function (ins) {
        if ((ins.tipo || '').toLowerCase() !== 'mutirao') return;
        var mesmoEvento =
          (ev.id != null && ev.id !== '' && ins.calendario_mutirao_id != null && ins.calendario_mutirao_id !== '' &&
            Number(ins.calendario_mutirao_id) === Number(ev.id)) ||
          ((ins.calendario_mutirao_id == null || ins.calendario_mutirao_id === '') && ins.agenda === dataBR);
        if (mesmoEvento) usadas++;
      });
    }
    var totalVagas = ev.vagas || 30;
    var restantes = Math.max(0, totalVagas - usadas);
    var esgotado = restantes <= 0;

    var diasRestantes = Math.ceil((new Date(dataISO + 'T12:00:00').getTime() - hoje.getTime()) / 86400000);
    var diasHtml = '';
    if (diasRestantes <= 0) {
      diasHtml = '<div class="mutirao-countdown urgente" title="Dia do mutir\u00e3o"><i class="bi bi-fire me-1"></i>Termina hoje</div>';
    } else if (diasRestantes === 1) {
      diasHtml = '<div class="mutirao-countdown urgente"><i class="bi bi-alarm me-1"></i>Falta 1 dia</div>';
    } else {
      diasHtml = '<div class="mutirao-countdown"><i class="bi bi-alarm me-1"></i>Faltam ' + diasRestantes + ' dias</div>';
    }
    var pctVagas = totalVagas > 0 ? Math.min(100, Math.round(usadas / totalVagas * 100)) : 0;

    var eventoData = {
      id: ev.id || '',
      data: dataBR,
      local: local,
      endereco: endereco,
      vagas: ev.vagas || 0,
      dataLimite: limiteBR,
      especiePadrao: especie,
      sexoPadrao: sexo,
      periodo: periodo || 'Manh\u00e3'
    };

    var d = document.createElement('div');
    d.className = 'mutirao-card';
    d.innerHTML =
      '<div class="mutirao-card-header">' +
        '<div class="mutirao-data"><i class="bi bi-calendar-event"></i> ' + esc(dataBR) + '</div>' +
        (diaSem ? '<div class="mutirao-dia-semana">' + esc(diaSem) + '</div>' : '') +
        diasHtml +
      '</div>' +
      '<div class="mutirao-card-body">' +
        '<div class="mutirao-local"><i class="bi bi-geo-alt"></i> ' + esc(local) + '</div>' +
        (endereco ? '<div class="mutirao-meta">' + esc(endereco) + '</div>' : '') +
        '<div class="mutirao-meta"><i class="bi bi-people"></i> ' +
          (esgotado
            ? '<span style="color:#dc2626;font-weight:700;"><i class="bi bi-x-circle-fill me-1"></i>Vagas esgotadas</span>'
            : restantes + ' vaga' + (restantes === 1 ? '' : 's') + ' restante' + (restantes === 1 ? '' : 's')) +
          '</div>' +
        (limiteBR
          ? '<div class="mutirao-meta"><i class="bi bi-clock"></i> Inscri\u00e7\u00f5es at\u00e9: <strong>' + esc(limiteBR) + '</strong></div>'
          : '<div class="mutirao-meta"><i class="bi bi-info-circle"></i> Aguardando confirma\u00e7\u00e3o</div>') +
        '<div class="mutirao-card-badges">' + (esgotado ? '<span class="badge badge-danger"><i class="bi bi-x-circle-fill me-1"></i>Esgotado</span>' : '') + badgeHtml + '</div>' +
        '<div class="mutirao-vagas">' +
          '<div class="mutirao-vagas-track"><div class="mutirao-vagas-fill' + (esgotado ? ' esgotado' : '') + '" style="width:' + pctVagas + '%"></div></div>' +
          '<div class="mutirao-vagas-info"><span>' + usadas + '/' + totalVagas + ' vagas ocupadas</span><span>' + pctVagas + '% preenchidas</span></div>' +
        '</div>' +
      '</div>';

    var footer = document.createElement('div');
    footer.className = 'mutirao-card-footer';
    if (esgotado) {
      footer.innerHTML = '<button type="button" class="btn btn-disabled" disabled><i class="bi bi-x-circle me-1"></i> Vagas esgotadas</button>';
    } else {
      var link = document.createElement('a');
      link.className = 'btn btn-primary';
      link.href = 'pages/castracao_mutirao_form.html';
      link.innerHTML = '<i class="bi bi-pencil-square"></i> Inscrever-se';
      link.addEventListener('click', function (e) {
        e.preventDefault();
        sessionStorage.setItem('mutirao_evento', JSON.stringify(eventoData));
        location.href = 'pages/castracao_mutirao_form.html';
      });
      footer.appendChild(link);
    }
    d.appendChild(footer);
    container.appendChild(d);
  });
  garantirOverflowX(container);
}

function renderAnimais(animais) {
  var container = document.getElementById('petsGrid');
  if (!container) return;
  container.innerHTML = '';
  if (!animais.length) {
    var cta = document.createElement('div');
    cta.className = 'section-empty-cta';
    cta.style.width = '100%';
    cta.innerHTML =
      '<i class="bi bi-paw" style="font-size:2.5rem;color:#dc2626;"></i>' +
      '<h3>Nossos peludos te esperam</h3>' +
      '<p>Nenhum pet dispon\u00edvel para ado\u00e7\u00e3o no momento. Se voc\u00ea tem um pet para doar, cadastre-o; e se quer adotar, fique de olho aqui!</p>';
    var wrapper = container.parentNode;
    if (wrapper && wrapper.parentNode) {
      wrapper.parentNode.replaceChild(cta, wrapper);
    } else {
      container.appendChild(cta);
    }
    return;
  }
  function item(pet) {
    var d = document.createElement('div');
    d.className = 'pet-carousel-item';
    var sp = ({'canino':'Cachorro','felino':'Gato'})[pet.especie] || pet.especie;
    var nm = pet.nome || (pet.caracteristicas ? pet.caracteristicas.split(',')[0].replace(/^Atende pelo nome\s*/i,'').trim() : '');
    d.setAttribute('data-nome', nm);
    d.setAttribute('data-especie', sp);
    d.setAttribute('data-porte', pet.porte || '');
    d.setAttribute('data-idade', pet.idade || '');
    d.setAttribute('data-caracteristicas', pet.caracteristicas || '');
    d.setAttribute('onclick', 'abrirTermo(this)');
    d.innerHTML =
      '<div class="carousel-img-wrap" style="position:relative;width:100%;height:220px;overflow:hidden;">' +
        '<button class="btn-delete-pet admin-only" data-id="' + esc(pet.id) + '" title="Excluir pet"><i class="bi bi-x-lg"></i></button>' +
        '<img loading="lazy" decoding="async" src="' + esc(imgUrl(pet.foto_url || pet.arquivo, 'adocao')) + '" alt="' + esc(nm) + '" style="width:100%;height:100%;object-fit:cover;">' +
        '<span class="carousel-badge badge badge-success" style="position:absolute;top:10px;left:10px;border-radius:20px;">' + esc(pet.status || 'Dispon\u00edvel') + '</span>' +
      '</div>' +
      '<div class="carousel-info" style="padding:1rem;">' +
        '<div class="carousel-name" style="font-size:1.1rem;font-weight:700;color:var(--heading-color);margin-bottom:0.5rem;">' + esc(nm) + '</div>' +
        '<div class="carousel-detail" style="font-size:0.85rem;color:var(--text-color);margin-bottom:0.25rem;"><span style="font-weight:600;">Idade:</span> ' + esc(pet.idade) + '</div>' +
        '<div class="carousel-detail" style="font-size:0.85rem;color:var(--text-color);margin-bottom:0.25rem;"><span style="font-weight:600;">Porte:</span> ' + esc(pet.porte) + '</div>' +
        '<div class="carousel-detail" style="font-size:0.85rem;color:var(--text-color);"><span style="font-weight:600;">Caracter\u00edsticas:</span> ' + esc(pet.caracteristicas) + '</div>' +
      '</div>';
    var delBtn = d.querySelector('.btn-delete-pet');
    if (delBtn) {
      delBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        e.preventDefault();
        var id = delBtn.dataset.id;
        if (!confirm('Tem certeza que deseja excluir este pet?')) return;
        delBtn.disabled = true;
        delBtn.innerHTML = '<span class="spinner-border spinner-border-sm" role="status"></span>';
        apiFetch('/adocao/' + encodeURIComponent(id), { method: 'DELETE' })
          .then(function(r) {
            if (!r.ok) throw new Error('Erro ao excluir');
            d.remove();
          })
          .catch(function(err) {
            alert('Erro ao excluir pet: ' + err.message);
            delBtn.disabled = false;
            delBtn.innerHTML = '<i class="bi bi-x-lg"></i>';
          });
      });
    }
    return d;
  }
  animais.forEach(function (p) { container.appendChild(item(p)); });
  garantirOverflowX(container);
}

function renderVoluntarios(voluntarios) {
  var container = document.querySelector('.voluntarios-carrossel');
  if (!container) return;
  container.innerHTML = '';
  if (!voluntarios.length) {
    container.innerHTML =
      '<div class="section-empty-cta" style="width:100%;">' +
        '<i class="bi bi-people" style="font-size:2.5rem;color:var(--brand-teal);"></i>' +
        '<h3>Fa\u00e7a parte do nosso time</h3>' +
        '<p>Nosso time de volunt\u00e1rios est\u00e1 crescendo! Junte-se a n\u00f3s resgatando, cuidando e dando visibilidade aos animais \u2014 ou seja um parceiro da causa.</p>' +
        '<div class="cta-botoes">' +
          '<a class="btn btn-primary" href="pages/voluntario.html"><i class="bi bi-people-fill me-1"></i> Seja Volunt\u00e1rio</a>' +
          '<a class="button btn" style="background:var(--brand-coral);" href="pages/parceria.html"><i class="bi bi-hand-thumbs-up me-1"></i> Seja um Parceiro</a>' +
        '</div>' +
      '</div>';
    garantirOverflowX(container);
    return;
  }
  var cores = ['var(--brand-teal)', 'var(--brand-coral)', 'var(--brand-purple)', 'var(--brand-blue)', 'var(--brand-green)', 'var(--brand-yellow)'];
  voluntarios.forEach(function (v, i) {
    var card = document.createElement('div');
    card.className = 'voluntario-card';
    card.style.cssText = 'flex:0 0 280px;width:280px;';
    var inicial = (v.nome || '?').charAt(0).toUpperCase();
    card.innerHTML =
      '<button class="btn-delete-voluntario admin-only" data-id="' + esc(v.id) + '" title="Excluir volunt\u00e1rio"><i class="bi bi-x-lg"></i></button>' +
      '<div style="padding:1.25rem;text-align:center;">' +
        '<div style="width:60px;height:60px;border-radius:50%;background:' + cores[i % cores.length] + ';color:white;display:flex;align-items:center;justify-content:center;font-size:1.5rem;font-weight:bold;margin:0 auto 10px;">' + esc(inicial) + '</div>' +
        '<div style="font-weight:bold;">' + esc(v.nome) + '</div>' +
        '<div style="font-size:0.85rem;color:var(--muted-color);">' + esc(v.localidade || v.habilidade || '') + '</div>' +
        '<div style="font-size:0.8rem;font-style:italic;margin-top:8px;">"' + esc(v.mensagem) + '"</div>' +
      '</div>';
    container.appendChild(card);
  });
  garantirOverflowX(container);
}

function renderParcerias(parcerias) {
  var container = document.getElementById('parceriasGrid');
  if (!container) return;
  container.innerHTML = '';
  if (!parcerias.length) {
    container.innerHTML =
      '<div class="section-empty-cta" style="flex:1 0 100%;width:100%;">' +
        '<i class="bi bi-handshake" style="font-size:2.5rem;color:var(--brand-teal);"></i>' +
        '<h3>Fa\u00e7a parte das nossas parcerias</h3>' +
        '<p>Sua empresa pode transformar vidas! Apoie resgates, castra\u00e7\u00f5es e ado\u00e7\u00f5es da ONG e ganhe visibilidade com uma causa que valoriza seu neg\u00f3cio.</p>' +
      '</div>';
    return;
  }
  parcerias.forEach(function (p) {
    var card = document.createElement('div');
    card.className = 'parceria-card';
    card.innerHTML =
      '<div class="parceria-card-icon"><i class="bi bi-handshake"></i></div>' +
      '<div class="parceria-card-nome">' + esc(p.empresa) + '</div>' +
      (p.localidade ? '<div class="parceria-card-local"><i class="bi bi-geo-alt"></i> ' + esc(p.localidade) + '</div>' : '') +
      (p.proposta ? '<div class="parceria-card-proposta">' + esc(p.proposta) + '</div>' : '');
    container.appendChild(card);
  });
  garantirOverflowX(container);
}

function renderProcuraSe(animais) {
  var container = document.getElementById('procuraGrid');
  if (!container) return;
  container.innerHTML = '';
  if (!animais.length) {
    container.innerHTML =
      '<div class="section-empty-cta" style="flex:1 0 100%;width:100%;">' +
        '<i class="bi bi-search" style="font-size:2.5rem;color:#f97316;"></i>' +
        '<h3>Seu pet desapareceu?</h3>' +
        '<p>N\u00e3o perca tempo! Cadastre aqui e n\u00f3s ajudamos a divulgar a busca. Quanto mais pessoas viram, maiores as chances de encontr\u00e1-lo.</p>' +
      '</div>';
    return;
  }
  animais.forEach(function (p) {
    var card = document.createElement('div');
    card.className = 'procura-card';
    var meta = [p.pet_especie, p.pet_porte].filter(Boolean).join(' \u00b7 ');
    if (p.pet_idade) meta += (meta ? ' \u00b7 ' : '') + p.pet_idade + ' anos';
    card.innerHTML =
      '<div class="procura-card-foto">' +
        (p.foto_url || p.arquivo
          ? '<img loading="lazy" decoding="async" src="' + esc(imgUrl(p.foto_url || p.arquivo, 'procura_se')) + '" alt="' + esc(p.pet_nome || '') + '">'
          : '<i class="bi bi-question-circle"></i>') +
      '</div>' +
      '<div class="procura-card-body">' +
        '<div class="procura-card-nome">' + esc(p.pet_nome) + '</div>' +
        (meta ? '<div class="procura-card-meta">' + esc(meta) + '</div>' : '') +
        (p.local_desaparecimento ? '<div class="procura-card-meta"><i class="bi bi-geo-alt"></i> ' + esc(p.local_desaparecimento) + '</div>' : '') +
        (p.data_desaparecimento ? '<div class="procura-card-meta"><i class="bi bi-calendar-event"></i> ' + esc(p.data_desaparecimento) + '</div>' : '') +
        (p.pet_caracteristicas ? '<div class="procura-card-desc">' + esc(p.pet_caracteristicas) + '</div>' : '') +
      '</div>';
    container.appendChild(card);
  });
  garantirOverflowX(container);
}

function imgUrl(f, pasta) {
  if (!f) return '/static/css/imagem/1.jpg';
  var raw = String(f);
  if (raw.indexOf('data:') === 0) {
    return window.Safe ? window.Safe.safeUrl(raw, { allowDataImage: true }) : '';
  }
  if (raw.indexOf('://') !== -1 || raw.indexOf('//') === 0) {
    return window.Safe ? window.Safe.safeUrl(raw) : raw;
  }
  return BASE + '/uploads/' + pasta + '/' + raw.split('/').map(encodeURIComponent).join('/');
}

function fmtDate(d) {
  if (!d) return '';
  if (d.match(/^\d{2}\/\d{2}\/\d{4}$/)) return d;
  var partes = d.split('T')[0].split('-');
  if (partes.length === 3 && partes[0].length === 4) return partes[2] + '/' + partes[1] + '/' + partes[0];
  var dt = new Date(d);
  if (!isNaN(dt.getTime())) {
    return String(dt.getUTCDate()).padStart(2,'0') + '/' + String(dt.getUTCMonth()+1).padStart(2,'0') + '/' + dt.getUTCFullYear();
  }
  return d;
}

function esc(s) {
  if (s === null || s === undefined) return '';
  if (window.Safe) return window.Safe.escapeHtml(s);
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
