'use strict';
// Aplicativo de consulta. Só lê. Os números vêm da planilha a cada abertura e não ficam guardados no aparelho.
const ENDERECO = 'https://script.google.com/macros/s/AKfycbw7A3_ofN3A9orz5cFcCsFHTiQxgpvhhuDVNsBB4FIadhIwrZ6fdWJVKDAVusxmVpme/exec';
const G_CHAVE = 'of_chave', G_PENDENTE = 'of_pendente', G_QUEM = 'of_quem';
const $ = id => document.getElementById(id);
let dados = null, filtro = 'Todos', ocupado = false;

// ---------- utilidades ----------
function el(tag, attrs, ...filhos) {
  const e = document.createElement(tag);
  for (const k in (attrs || {})) {
    if (k === 'class') e.className = attrs[k];
    else if (k === 'on') for (const ev in attrs.on) e.addEventListener(ev, attrs.on[ev]);
    else e.setAttribute(k, attrs[k]);
  }
  for (const f of filhos.flat()) if (f !== null && f !== undefined && f !== false) e.append(f.nodeType ? f : document.createTextNode(String(f)));
  return e;
}
function por(alvo, ...itens) { alvo.replaceChildren(...itens.flat(3).filter(x => x !== null && x !== undefined && x !== false)); }
const fBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const fUSD = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rs = v => v === null || v === undefined ? '' : fBRL.format(v).replace(/\u00a0/g, ' ');
const us = v => 'US$ ' + fUSD.format(v);
const dia = d => d.slice(8, 10) + '/' + d.slice(5, 7);
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const nomeMes = m => MESES[Number(m.slice(5, 7)) - 1] + ' de ' + m.slice(0, 4);
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const nomeDia = d => SEMANA[new Date(d + 'T12:00:00Z').getUTCDay()] + ', ' + dia(d);
const larg = p => 'w' + Math.max(0, Math.min(100, Math.round(p * 20) * 5));
const tom = p => p > 1 ? 'bad' : p > 0.85 ? 'warn' : '';
function medidor(gasto, teto) {
  const p = teto > 0 ? gasto / teto : (gasto > 0 ? 1.01 : 0);
  return el('div', { class: 'meter' }, el('i', { class: larg(p) + ' ' + tom(p) }));
}
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
async function sha(s) { return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))); }
function aparelho() {
  const u = navigator.userAgent;
  return (/iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : 'Navegador') + ' (consulta)';
}
async function pedir(corpo) {
  const r = await fetch(ENDERECO, { method: 'POST', body: JSON.stringify(corpo), redirect: 'follow', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!r.ok) throw new Error('rede');
  return r.json();
}

// ---------- acesso ----------
function trava(...filhos) { const t = $('trava'); t.replaceChildren(el('div', { class: 'card' }, filhos)); t.classList.add('on'); }
function soltar() { $('trava').classList.remove('on'); $('trava').replaceChildren(); }

function telaConectar(msg) {
  let quem = localStorage.getItem(G_QUEM) || 'Renan';
  const erro = el('p', { class: 'err' }, msg || '');
  const botoes = ['Renan', 'Aline'].map(n => el('button', { type: 'button', 'aria-pressed': String(n === quem), on: { click: () => { quem = n; botoes.forEach(b => b.setAttribute('aria-pressed', String(b.textContent === n))); } } }, n));
  const ir = el('button', { type: 'button', class: 'btn', on: { click: async () => {
    ir.disabled = true; erro.textContent = 'Conectando.';
    try {
      const chave = hex(crypto.getRandomValues(new Uint8Array(32))), resumo = await sha(chave);
      const r = await pedir({ acao: 'parear', resumo, papel: 'painel', conta: quem, aparelho: aparelho() });
      if (r.ok) { localStorage.setItem(G_PENDENTE, chave); localStorage.setItem(G_QUEM, quem); telaCodigo(); return; }
      erro.textContent = r.erro === 'fechado' ? 'Abra a planilha no computador e clique em Orçamento, 1. Permitir aparelho novo. Depois toque em Conectar de novo.'
        : r.erro === 'limite' ? 'Muitas tentativas. Espere um minuto.' : 'A planilha recusou o pedido.';
    } catch (e) { erro.textContent = 'Sem conexão com a planilha.'; }
    ir.disabled = false;
  } } }, 'Conectar');
  trava(el('h2', null, 'Conectar este aparelho'),
    el('p', null, 'Na planilha, no computador, clique em Orçamento e depois em 1. Permitir aparelho novo.'),
    el('p', null, 'Quem usa este aparelho?'), el('div', { class: 'chips' }, botoes), ir, erro);
}

async function telaCodigo(msg) {
  const chave = localStorage.getItem(G_PENDENTE);
  if (!chave) return telaConectar();
  const codigo = (await sha(chave)).slice(0, 6).toUpperCase(), erro = el('p', { class: 'err' }, msg || '');
  const ja = el('button', { type: 'button', class: 'btn', on: { click: async () => {
    ja.disabled = true; erro.textContent = 'Conferindo.';
    try {
      const r = await pedir({ acao: 'teste', chave });
      if (r.ok) { localStorage.setItem(G_CHAVE, chave); localStorage.removeItem(G_PENDENTE); soltar(); carregar(); return; }
      erro.textContent = 'Ainda não foi aprovado na planilha.';
    } catch (e) { erro.textContent = 'Sem conexão com a planilha.'; }
    ja.disabled = false;
  } } }, 'Já aprovei na planilha');
  const outro = el('button', { type: 'button', class: 'btn sec2', on: { click: () => { localStorage.removeItem(G_PENDENTE); telaConectar(); } } }, 'Começar de novo');
  trava(el('h2', null, 'Aprove na planilha'),
    el('p', null, 'Na planilha, clique em Orçamento e depois em 2. Aprovar aparelho. Aprove só se o código for este.'),
    el('div', { class: 'code' }, codigo), ja, outro, erro);
}

// ---------- atalho do iPhone: cria a chave que o atalho usa para lançar compras da Nomad ----------
let chaveAtalho = null;
function fechar() { return el('button', { type: 'button', class: 'btn sec2', on: { click: () => { chaveAtalho = null; soltar(); } } }, 'Fechar'); }
function copiar(texto, rotulo) {
  const b = el('button', { type: 'button', class: 'btn', on: { click: async () => {
    try { await navigator.clipboard.writeText(texto); b.textContent = 'Copiado'; } catch (e) { b.textContent = 'Toque e segure o texto para copiar'; }
  } } }, rotulo);
  return b;
}
function telaAtalho(msg) {
  const erro = el('p', { class: 'err' }, msg || '');
  const ir = el('button', { type: 'button', class: 'btn', on: { click: async () => {
    ir.disabled = true; erro.textContent = 'Conectando.';
    try {
      const chave = hex(crypto.getRandomValues(new Uint8Array(32))), resumo = await sha(chave);
      const r = await pedir({ acao: 'parear', resumo, papel: 'celular', conta: 'Aline Nomad', aparelho: 'iPhone (atalho)' });
      if (r.ok) { chaveAtalho = chave; telaAtalhoCodigo(resumo.slice(0, 6).toUpperCase()); return; }
      erro.textContent = r.erro === 'fechado' ? 'Peça ao Renan para clicar, na planilha, em Orçamento, 1. Permitir aparelho novo. Depois toque em Criar chave de novo.'
        : r.erro === 'limite' ? 'Muitas tentativas. Espere um minuto.' : 'A planilha recusou o pedido.';
    } catch (e) { erro.textContent = 'Sem conexão com a planilha.'; }
    ir.disabled = false;
  } } }, 'Criar chave');
  trava(el('h2', null, 'Conectar atalho'),
    el('p', null, 'Cria a chave que o atalho do iPhone usa para lançar as compras da Nomad feitas com Apple Pay.'),
    el('p', null, 'Antes, o Renan clica na planilha em Orçamento e depois em 1. Permitir aparelho novo.'), ir, fechar(), erro);
}
function telaAtalhoCodigo(codigo) {
  const erro = el('p', { class: 'err' });
  const ja = el('button', { type: 'button', class: 'btn', on: { click: async () => {
    ja.disabled = true; erro.textContent = 'Conferindo.';
    try {
      const r = await pedir({ acao: 'teste', chave: chaveAtalho });
      if (r.ok) { telaAtalhoChave(); return; }
      erro.textContent = 'Ainda não foi aprovado na planilha.';
    } catch (e) { erro.textContent = 'Sem conexão com a planilha.'; }
    ja.disabled = false;
  } } }, 'Já foi aprovado');
  trava(el('h2', null, 'Aprove na planilha'),
    el('p', null, 'O Renan clica em Orçamento e depois em 2. Aprovar aparelho. Ele aprova só se o código for este e a conta for Aline Nomad.'),
    el('div', { class: 'code' }, codigo), ja, fechar(), erro);
}
function telaAtalhoChave() {
  const chave = chaveAtalho;
  trava(el('h2', null, 'Chave do atalho'),
    el('p', null, 'Esta chave aparece só agora. Copie e cole no atalho, no campo chave. Não envie para ninguém.'),
    el('p', { class: 'key' }, chave), copiar(chave, 'Copiar chave'),
    el('p', null, 'Endereço para o atalho:'), el('p', { class: 'key' }, ENDERECO), copiar(ENDERECO, 'Copiar endereço'), fechar());
}

function sair() {
  if (!confirm('Desconectar este aparelho? Para voltar será preciso aprovar de novo na planilha.')) return;
  [G_CHAVE, G_PENDENTE].forEach(k => localStorage.removeItem(k)); dados = null; desenhar(); telaConectar();
}

// ---------- dados ----------
async function carregar() {
  const chave = localStorage.getItem(G_CHAVE);
  if (!chave) return localStorage.getItem(G_PENDENTE) ? telaCodigo() : telaConectar();
  if (ocupado) return; ocupado = true; $('estado').textContent = 'Atualizando.';
  try {
    const r = await pedir({ acao: 'painel', chave });
    if (r.ok) { dados = r; desenhar(); $('estado').textContent = 'Atualizado às ' + new Date(r.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }
    else if (r.erro === 'acesso') { localStorage.removeItem(G_CHAVE); dados = null; desenhar(); telaConectar('O acesso deste aparelho foi retirado.'); }
    else $('estado').textContent = r.erro === 'limite' ? 'Muitas consultas. Espere um minuto.' : 'A planilha não respondeu.';
  } catch (e) { $('estado').textContent = dados ? 'Sem conexão. Números da última consulta.' : 'Sem conexão.'; }
  ocupado = false;
}

// ---------- telas ----------
function titulo(t, pequeno) { return el('h2', { class: 'sec' }, t, pequeno ? el('small', null, pequeno) : null); }
function ladrilho(rotulo, valor, sub, classe) { return el('div', { class: 'card tile ' + (classe || '') }, el('h3', null, rotulo), el('div', { class: 'big' }, valor), sub ? el('div', { class: 'sub' }, sub) : null); }
const EH_IPHONE = /iPhone|iPad/.test(navigator.userAgent) || location.hash === '#atalho';
function rodape() {
  return el('div', { class: 'foot' }, el('span', null, dados ? 'Aparelho de ' + dados.quem + '. Somente consulta.' : ''),
    el('span', null, EH_IPHONE && dados ? [el('button', { type: 'button', on: { click: () => telaAtalho() } }, 'Conectar atalho'), ' · '] : null,
      el('button', { type: 'button', on: { click: sair } }, 'Desconectar')));
}

function telaMes() {
  const d = dados, s = $('mes'), m = d.meses[d.mes] || { gasto: 0 };
  const plano = d.categorias.reduce((a, c) => a + (c.teto || 0), 0), gasto = d.categorias.reduce((a, c) => a + c.gasto, 0);
  const p = plano ? gasto / plano : 0, sobra = plano - gasto;
  const topo = el('div', { class: 'grid tiles' },
    ladrilho('Gasto no mês', rs(gasto), 'de ' + rs(plano) + ' planejados', tom(p)),
    ladrilho('Ainda disponível', el('span', { class: sobra < 0 ? 'neg' : 'pos' }, rs(sobra)), d.dias > 0 ? rs(sobra / d.dias) + ' por dia' : '', sobra < 0 ? 'bad' : ''),
    ladrilho('Dias restantes', String(d.dias === null ? '' : d.dias), nomeMes(d.mes)));
  const doDia = d.categorias.filter(c => c.msg).map(c => el('div', { class: 'card' },
    el('h3', null, c.rotulo || c.nome),
    el('div', { class: 'big ' + (c.disp < 0 ? 'neg' : 'pos') }, rs(c.disp)),
    el('div', { class: 'sub' }, c.disp < 0 ? 'acima do teto' : 'disponível no mês'),
    medidor(c.gasto, c.teto),
    el('div', { class: 'sub' }, 'Gasto ' + rs(c.gasto) + ' de ' + rs(c.teto) + (c.dia !== null && c.disp > 0 ? '. ' + rs(c.dia) + ' por dia.' : '.'))));
  const outras = d.categorias.filter(c => !c.msg && (c.teto || c.gasto)).sort((a, b) => b.gasto - a.gasto);
  const tabela = el('table', null, el('thead', null, el('tr', null, el('th', null, 'Categoria'), el('th', { class: 'num' }, 'Gasto'), el('th', { class: 'num' }, 'Teto'), el('th', { class: 'num' }, 'Disponível'))),
    el('tbody', null, outras.map(c => el('tr', null, el('td', null, c.nome), el('td', { class: 'num' }, rs(c.gasto)), el('td', { class: 'num' }, c.teto ? rs(c.teto) : ''),
      el('td', { class: 'num ' + (c.disp !== null && c.disp < 0 ? 'neg' : '') }, c.disp === null ? '' : rs(c.disp))))));
  por(s, titulo(nomeMes(d.mes)), topo, medidor(gasto, plano),
    d.mes === '2026-12' ? el('p', { class: 'note' }, 'Dezembro de 2026 conta só os gastos desde 24/12, quando a captura começou.') : null,
    Math.abs(gasto - m.gasto) > 0.005 ? el('p', { class: 'note' }, 'A soma dos lançamentos do mês é ' + rs(m.gasto) + '.') : null,
    titulo('Dia a dia', 'as categorias da mensagem diária'), el('div', { class: 'grid' }, doDia),
    titulo('Outras categorias'), el('div', { class: 'card scroll' }, tabela), rodape());
}

function itemGasto(g) {
  const marca = ['provisório', 'estimado', 'pendente', 'a conferir'].includes(g.sit) ? el('span', { class: 'pill' }, g.sit) : null;
  return el('li', null, el('div', { class: 't' }, el('b', null, g.desc, marca), el('small', null, g.conta + ' · ' + g.cat)),
    el('div', { class: 'v ' + (g.v < 0 ? 'pos' : '') }, rs(g.v), g.usd !== null ? el('small', null, us(g.usd)) : null));
}

function telaGastos() {
  const d = dados, s = $('gastos');
  const chips = el('div', { class: 'chips' }, ['Todos', 'Renan', 'Aline'].map(n => el('button', { type: 'button', 'aria-pressed': String(n === filtro), on: { click: () => { filtro = n; telaGastos(); } } }, n)));
  const lista = d.gastos.filter(g => filtro === 'Todos' || g.quem === filtro), blocos = [];
  let atual = null, ul = null, soma = 0, cab = null;
  const fechar = () => { if (cab) cab.append(el('span', null, rs(soma))); };
  lista.forEach(g => {
    if (g.d !== atual) { fechar(); atual = g.d; soma = 0; cab = el('div', { class: 'day' }, el('span', null, nomeDia(g.d))); ul = el('ul', { class: 'list' }); blocos.push(cab, el('div', { class: 'card' }, ul)); }
    soma += g.v; ul.append(itemGasto(g));
  });
  fechar();
  por(s, titulo('Gastos recentes', lista.length + ' lançamentos'), chips,
    blocos.length ? blocos : el('p', { class: 'note' }, 'Nenhum gasto neste filtro.'),
    d.futuro ? el('p', { class: 'note' }, 'Parcelas futuras de compras já feitas: ' + rs(d.futuro) + '.') : null, rodape());
}

function telaContas() {
  const d = dados, s = $('contas'), m = d.meses[d.mes] || { paraAline: 0, gastoAline: 0, entrada: 0 };
  const saldos = el('ul', { class: 'list' }, d.saldos.map(x => el('li', null,
    el('div', { class: 't' }, el('b', null, x.conta, x.sit === 'atrasada' ? el('span', { class: 'pill' }, 'atrasada') : null),
      el('small', null, x.quando ? 'atualizado em ' + new Date(x.quando).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'sem dados ainda')),
    el('div', { class: 'v' }, x.valor === null ? '' : x.moeda === 'USD' ? us(x.valor) : rs(x.valor)))));
  const dif = m.paraAline - m.gastoAline;
  const aline = el('div', { class: 'grid tiles' },
    ladrilho('Enviado para Aline', rs(m.paraAline), 'das contas do Renan'),
    ladrilho('Gasto pela Aline', rs(m.gastoAline), 'Neon e Nomad'),
    ladrilho('Diferença', el('span', { class: dif < 0 ? 'neg' : 'pos' }, rs(dif)), dif < 0 ? 'gastou mais que recebeu' : 'ainda com ela', dif < 0 ? 'bad' : ''));
  const entradas = el('ul', { class: 'list' }, d.entradas.slice(0, 15).map(x => el('li', null,
    el('div', { class: 't' }, el('b', null, x.desc, x.sit === 'pendente' ? el('span', { class: 'pill' }, 'pendente') : null), el('small', null, dia(x.d) + ' · ' + x.conta + ' · ' + x.tipo)),
    el('div', { class: 'v' }, rs(x.v), x.usd !== null ? el('small', null, us(x.usd)) : null))));
  const transf = el('ul', { class: 'list' }, d.transferencias.slice(0, 15).map(x => el('li', null,
    el('div', { class: 't' }, el('b', null, x.de + ' para ' + x.para), el('small', null, dia(x.d) + ' · ' + x.desc)), el('div', { class: 'v' }, rs(x.v)))));
  por(s, titulo('Saldos'), el('div', { class: 'card' }, saldos),
    titulo('Aline no mês', nomeMes(d.mes)), aline,
    titulo('Dinheiro recebido', rs(m.entrada) + ' no mês'), el('div', { class: 'card' }, d.entradas.length ? entradas : el('p', { class: 'note' }, 'Nada recebido ainda.')),
    titulo('Transferências entre contas'), el('div', { class: 'card' }, d.transferencias.length ? transf : el('p', { class: 'note' }, 'Nenhuma transferência.')), rodape());
}

function telaAno() {
  const d = dados, s = $('ano'), plano = d.categorias.reduce((a, c) => a + (c.teto || 0), 0);
  const ks = Object.keys(d.meses).sort();
  const linhas = ks.map(k => { const m = d.meses[k], saldo = m.entrada - m.gasto;
    return el('tr', null, el('td', null, nomeMes(k), k > d.mes ? el('span', { class: 'pill' }, 'parcelas') : null), el('td', { class: 'num' }, rs(m.gasto)), el('td', { class: 'num' }, rs(plano)),
      el('td', { class: 'num ' + (m.gasto > plano ? 'neg' : '') }, rs(plano - m.gasto)), el('td', { class: 'num' }, rs(m.entrada)), el('td', { class: 'num ' + (saldo < 0 ? 'neg' : '') }, k > d.mes ? '' : rs(saldo))); });
  const barras = ks.map(k => el('div', { class: 'card' }, el('h3', null, nomeMes(k)), el('div', { class: 'big' }, rs(d.meses[k].gasto)), medidor(d.meses[k].gasto, plano), el('div', { class: 'sub' }, 'de ' + rs(plano) + ' planejados')));
  por(s, titulo('Mês a mês', 'gasto contra o plano'), el('div', { class: 'grid' }, barras),
    titulo('Tabela'), el('div', { class: 'card scroll' }, el('table', null,
      el('thead', null, el('tr', null, el('th', null, 'Mês'), el('th', { class: 'num' }, 'Gasto'), el('th', { class: 'num' }, 'Plano'), el('th', { class: 'num' }, 'Sobra do plano'), el('th', { class: 'num' }, 'Recebido'), el('th', { class: 'num' }, 'Recebido menos gasto'))),
      el('tbody', null, linhas))),
    el('p', { class: 'note' }, 'Os meses começam em dezembro de 2026, quando a captura começou. Meses futuros mostram só parcelas de compras já feitas.'), rodape());
}

function desenhar() {
  if (!dados) { ['mes', 'gastos', 'contas', 'ano'].forEach(i => $(i).replaceChildren()); return; }
  telaMes(); telaGastos(); telaContas(); telaAno();
}

// ---------- início ----------
document.querySelectorAll('nav button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('nav button').forEach(x => x.setAttribute('aria-selected', String(x === b)));
  document.querySelectorAll('main section').forEach(x => x.classList.toggle('on', x.id === b.dataset.aba));
  window.scrollTo(0, 0);
}));
$('atualizar').addEventListener('click', carregar);
document.addEventListener('visibilitychange', () => { if (!document.hidden && dados && Date.now() - new Date(dados.em).getTime() > 60000) carregar(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
carregar();
