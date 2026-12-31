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
const fInt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const rsc = v => (v < -0.5 ? '-' : '') + 'R$ ' + fInt.format(Math.abs(Math.round(v)));
const curto = v => v < 1000 ? fInt.format(Math.round(v)) : (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'k';
const rs = v => v === null || v === undefined ? '' : fBRL.format(v).replace(/\u00a0/g, ' ');
const us = v => 'US$ ' + fUSD.format(v);
const dia = d => d.slice(8, 10) + '/' + d.slice(5, 7);
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const nomeMes = m => MESES[Number(m.slice(5, 7)) - 1] + ' de ' + m.slice(0, 4);
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const nomeDia = d => SEMANA[new Date(d + 'T12:00:00Z').getUTCDay()] + ', ' + dia(d);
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
function trava(...filhos) { const t = $('trava'); t.replaceChildren(el('div', { class: 'card' }, el('img', { class: 'mark', src: 'icon-192.png', alt: '' }), filhos)); t.classList.add('on'); }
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
  if (ocupado) return; ocupado = true; const diz = (t, ruim) => { $('estado').textContent = t; $('ponto').classList.toggle('old', !!ruim); }; diz('Atualizando');
  try {
    const r = await pedir({ acao: 'painel', chave });
    if (r.ok) { dados = r; desenhar(); diz('Atualizado ' + new Date(r.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })); }
    else if (r.erro === 'acesso') { localStorage.removeItem(G_CHAVE); dados = null; desenhar(); telaConectar('O acesso deste aparelho foi retirado.'); }
    else diz(r.erro === 'limite' ? 'Espere um minuto' : 'Sem resposta', true);
  } catch (e) { diz('Sem conexão', true); }
  ocupado = false;
}

// ---------- peças ----------
const NS = 'http://www.w3.org/2000/svg';
function sv(tag, attrs, ...filhos) {
  const e = document.createElementNS(NS, tag);
  for (const k in (attrs || {})) e.setAttribute(k, typeof attrs[k] === 'number' ? attrs[k].toFixed(1) : attrs[k]);
  for (const f of filhos.flat()) if (f !== null && f !== undefined && f !== false) e.append(f.nodeType ? f : document.createTextNode(String(f)));
  return e;
}
function titulo(t, pequeno) { return el('h2', { class: 'sec' }, t, pequeno ? el('small', null, pequeno) : null); }
// valor grande: R$ pequeno, reais grandes, centavos pequenos
function grana(v, classe) {
  const c = Math.round(Math.abs(v) * 100), neg = v < -0.004;
  return el('div', { class: 'big ' + (classe || '') }, el('small', { class: 'cur' }, 'R$'), (neg ? '-' : '') + fInt.format(Math.floor(c / 100)), el('small', null, ',' + String(c % 100).padStart(2, '0')));
}
function ladrilho(rotulo, valor, sub, cor) {
  return el('div', { class: 'card tile ' + (cor || '') }, el('h3', null, rotulo), valor.nodeType ? valor : el('div', { class: 'big' }, valor), el('div', { class: 'sub' }, sub || ''));
}
function medidor(p, cor) {
  const i = el('i', { class: cor || '' }); i.style.width = Math.max(0, Math.min(100, p * 100)).toFixed(1) + '%';
  return el('div', { class: 'meter' }, i);
}
function pilula(texto, cor) { return el('span', { class: 'pill ' + (cor || '') }, texto); }
function amostra(cor) { return el('span', { class: 'sw ' + cor }); }
function legenda(itens) { return el('div', { class: 'legend' }, itens.map(x => el('span', null, amostra(x[0]), x[1]))); }
function barra(rotulo, v, mx, cor, direita, dica) {
  const i = el('i', { class: cor }); i.style.width = (mx > 0 ? Math.max(v > 0 ? 2 : 0, Math.min(100, 100 * v / mx)) : 0).toFixed(1) + '%';
  return el('div', { class: 'bar-row', 'data-tip': dica || '' }, el('span', null, rotulo), el('span', { class: 'track' }, i), el('b', null, direita));
}
const estado = p => p > 1 ? ['bad', 'Acima do teto'] : p > 0.85 ? ['warn', 'Perto do teto'] : ['good', 'Dentro do teto'];
// barras verticais empilhadas, com linha de meta opcional
function barras(itens, opc) {
  const o = opc || {}, h = o.h || 170, w = 360, l = 6, r = 6, t = 20, b = 22, tot = it => it.partes.reduce((a, p) => a + Math.max(0, p.v), 0);
  const mx = Math.max(1, o.meta || 0, ...itens.map(tot)) * 1.14, passo = (w - l - r) / itens.length, bw = Math.min(34, passo - 6);
  const Y = v => t + (h - t - b) * (1 - v / mx), s = sv('svg', { viewBox: '0 0 ' + w + ' ' + h, role: 'img' });
  s.append(sv('line', { class: 'g', x1: l, x2: w - r, y1: Y(0), y2: Y(0) }));
  if (o.meta) s.append(sv('line', { class: 'meta', x1: l, x2: w - r, y1: Y(o.meta), y2: Y(o.meta) }), sv('text', { class: 'tm', x: l + 2, y: Y(o.meta) - 5 }, o.rotMeta || ''));
  itens.forEach((it, i) => {
    const x = l + i * passo + (passo - bw) / 2, total = tot(it); let ac = 0;
    it.partes.forEach(p => { if (p.v <= 0) return; const y1 = Y(ac + p.v), y0 = Y(ac);
      s.append(sv('rect', { x, y: y1, width: bw, height: Math.max(1, y0 - y1 - 1), rx: 3, class: p.cor, 'data-tip': it.dica + '\n' + p.nome + ': ' + rs(p.v) })); ac += p.v; });
    if (total > 0) s.append(sv('text', { class: 'v', x: x + bw / 2, y: Y(total) - 5, 'text-anchor': 'middle' }, curto(total)));
    s.append(sv('text', { x: x + bw / 2, y: h - 6, 'text-anchor': 'middle' }, it.rot));
  });
  return s;
}
const EH_IPHONE = /iPhone|iPad/.test(navigator.userAgent) || location.hash === '#atalho';
function rodape() {
  return el('div', { class: 'foot' }, el('span', null, dados ? 'Aparelho de ' + dados.quem + '. Somente consulta.' : ''),
    el('span', null, EH_IPHONE && dados ? [el('button', { type: 'button', on: { click: () => telaAtalho() } }, 'Conectar atalho'), ' · '] : null,
      el('button', { type: 'button', on: { click: sair } }, 'Desconectar')));
}
const COR = { Renan: 'c3', Aline: 'c5' }, FIL = { Renan: 'f3', Aline: 'f5' };
const maisDias = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

// ---------- telas ----------
function telaMes() {
  const d = dados, s = $('mes'), m = d.meses[d.mes] || { gasto: 0 };
  const plano = d.categorias.reduce((a, c) => a + (c.teto || 0), 0), gasto = d.categorias.reduce((a, c) => a + c.gasto, 0);
  const p = plano ? gasto / plano : 0, sobra = plano - gasto, e = estado(p);
  const noMes = new Date(Date.UTC(Number(d.mes.slice(0, 4)), Number(d.mes.slice(5, 7)), 0)).getUTCDate();
  const tempo = d.hoje && d.hoje.slice(0, 7) === d.mes ? Number(d.hoje.slice(8, 10)) / noMes : 1;
  const topo = el('div', { class: 'grid tiles' },
    ladrilho('Gasto no mês', grana(gasto), Math.round(p * 100) + '% do plano', e[0]),
    ladrilho('Disponível', grana(sobra, sobra < 0 ? 'neg' : ''), 'do plano de ' + rsc(plano), sobra < 0 ? 'bad' : 'c1'),
    ladrilho('Por dia', grana(d.dias > 0 ? sobra / d.dias : sobra, sobra < 0 ? 'neg' : ''), 'até o fim do mês', 'c2'),
    ladrilho('Dias restantes', String(d.dias === null ? '' : d.dias), 'em ' + nomeMes(d.mes), 'c3'));
  const ritmo = el('div', { class: 'card gap' }, el('div', { class: 'row' }, el('h3', null, 'Ritmo do mês'), pilula(e[1], e[0])),
    barra('Gasto', gasto, plano, e[0], Math.round(p * 100) + '%', 'Gasto ' + rs(gasto) + ' de ' + rs(plano)),
    barra('Tempo', tempo, 1, 'mute', Math.round(tempo * 100) + '%', 'Parte do mês que já passou'));
  const doDia = d.categorias.filter(c => c.msg).map(c => { const q = c.teto ? c.gasto / c.teto : (c.gasto > 0 ? 1.01 : 0), st = estado(q);
    return el('div', { class: 'card' }, el('div', { class: 'row' }, el('h3', null, c.rotulo || c.nome), pilula(st[1], st[0])),
      grana(c.disp, c.disp < 0 ? 'neg' : ''), el('div', { class: 'sub' }, c.disp < 0 ? 'acima do teto' : 'disponível no mês'), medidor(q, st[0]),
      el('div', { class: 'sub' }, 'Gasto ' + rs(c.gasto) + ' de ' + rs(c.teto) + (c.dia !== null && c.disp > 0 ? '. ' + rs(c.dia) + ' por dia.' : '.'))); });
  // gasto por dia, últimos 10 dias
  const cheio = d.gastos.length >= 120, maisAntigo = d.gastos.length ? d.gastos[d.gastos.length - 1].d : d.hoje, dias = [];
  for (let i = 9; i >= 0; i--) { const k = maisDias(d.hoje, -i); if (!cheio || k > maisAntigo) dias.push(k); }
  const porDia = dias.map(k => { const g = d.gastos.filter(x => x.d === k), de = n => g.filter(x => x.quem === n).reduce((a, x) => a + x.v, 0), r = de('Renan'), a = de('Aline');
    return { rot: k.slice(8, 10), dica: nomeDia(k), partes: [{ v: r, cor: FIL.Renan, nome: 'Renan' }, { v: a, cor: FIL.Aline, nome: 'Aline' }] }; });
  const outras = d.categorias.filter(c => !c.msg && (c.teto || c.gasto)).sort((a, b) => b.gasto - a.gasto);
  const linhas = outras.map(c => { const q = c.teto ? c.gasto / c.teto : (c.gasto > 0 ? 1.01 : 0), st = !c.teto ? 'mute' : q > 1.0001 ? 'bad' : 'good';
    return el('div', { class: 'cat' }, el('div', { class: 'row' }, el('b', null, c.nome), el('span', { class: c.teto && q > 1 ? 'neg' : '' }, c.teto ? rsc(c.gasto) + ' de ' + rsc(c.teto) : rsc(c.gasto))), medidor(c.teto ? q : 1, st)); });
  por(s, titulo(nomeMes(d.mes), d.dias === null ? '' : d.dias === 1 ? 'falta 1 dia' : 'faltam ' + d.dias + ' dias'), topo, ritmo,
    d.mes === '2026-12' ? el('p', { class: 'note' }, 'Dezembro de 2026 conta só os gastos desde 24/12, quando a captura começou.') : null,
    Math.abs(gasto - m.gasto) > 0.005 ? el('p', { class: 'note' }, 'A soma dos lançamentos do mês é ' + rs(m.gasto) + '.') : null,
    titulo('Dia a dia', 'categorias da mensagem diária'), el('div', { class: 'grid' }, doDia),
    titulo('Gasto por dia', 'últimos ' + porDia.length + ' dias'), el('div', { class: 'card' }, legenda([['c3', 'Renan'], ['c5', 'Aline']]), barras(porDia)),
    titulo('Outras categorias', outras.length + ' com gasto ou teto'), el('div', { class: 'card' }, linhas.length ? linhas : el('p', { class: 'empty' }, 'Nenhuma.')), rodape());
}

function itemGasto(g) {
  const cor = { 'a conferir': 'bad', pendente: 'mute' }[g.sit] || 'warn';
  const marca = ['provisório', 'estimado', 'pendente', 'a conferir'].includes(g.sit) ? pilula(g.sit, cor) : null;
  return el('li', null, el('div', { class: 't' }, el('b', null, g.desc), el('small', null, (g.h ? g.h + ' · ' : '') + g.conta), el('small', null, g.cat), marca),
    el('div', { class: 'v ' + (g.v < 0 ? 'pos' : '') }, rs(g.v), g.usd !== null ? el('small', null, us(g.usd)) : null));
}

function telaGastos() {
  const d = dados, s = $('gastos');
  const chips = el('div', { class: 'chips' }, ['Todos', 'Renan', 'Aline'].map(n => el('button', { type: 'button', 'aria-pressed': String(n === filtro), on: { click: () => { filtro = n; telaGastos(); ajustar(); } } }, n)));
  const lista = d.gastos.filter(g => filtro === 'Todos' || g.quem === filtro), blocos = [];
  const soma7 = lista.filter(g => g.d > maisDias(d.hoje, -7)).reduce((a, g) => a + g.v, 0), somaHoje = lista.filter(g => g.d === d.hoje).reduce((a, g) => a + g.v, 0);
  let atual = null, ul = null, soma = 0, cab = null;
  const fechar = () => { if (cab) cab.append(el('span', null, rs(soma))); };
  lista.forEach(g => {
    if (g.d !== atual) { fechar(); atual = g.d; soma = 0; cab = el('div', { class: 'day' }, el('span', null, nomeDia(g.d))); ul = el('ul', { class: 'list' }); blocos.push(cab, el('div', { class: 'card' }, ul)); }
    soma += g.v; ul.append(itemGasto(g));
  });
  fechar();
  por(s, titulo('Gastos recentes', lista.length + ' lançamentos'), chips,
    el('div', { class: 'grid tiles' }, ladrilho('Hoje', grana(somaHoje), nomeDia(d.hoje), 'c1'), ladrilho('Últimos 7 dias', grana(soma7), rsc(soma7 / 7) + ' por dia', 'c2')),
    blocos.length ? blocos : el('p', { class: 'note' }, 'Nenhum gasto neste filtro.'),
    d.futuro ? el('p', { class: 'note' }, 'Parcelas futuras de compras já feitas: ' + rs(d.futuro) + '.') : null, rodape());
}

function telaContas() {
  const d = dados, s = $('contas'), m = d.meses[d.mes] || { paraAline: 0, gastoAline: 0, gastoRenan: 0, entrada: 0, gasto: 0 };
  const saldos = el('ul', { class: 'list' }, d.saldos.map(x => el('li', null,
    el('div', { class: 't' }, el('b', null, x.conta),
      el('small', null, x.quando ? 'atualizado em ' + new Date(x.quando).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'sem dados ainda'),
      x.sit === 'atrasada' ? pilula('atrasada', 'warn') : null),
    el('div', { class: 'v' }, x.valor === null ? '' : x.moeda === 'USD' ? us(x.valor) : rs(x.valor)))));
  const dif = m.paraAline - m.gastoAline, mx = Math.max(m.gastoRenan || 0, m.gastoAline || 0);
  const quem = el('div', { class: 'card' }, el('h3', null, 'Quem gastou no mês'),
    barra([amostra('c3'), 'Renan'], m.gastoRenan || 0, mx, 'c3', rsc(m.gastoRenan || 0), 'Renan: ' + rs(m.gastoRenan || 0)),
    barra([amostra('c5'), 'Aline'], m.gastoAline || 0, mx, 'c5', rsc(m.gastoAline || 0), 'Aline: ' + rs(m.gastoAline || 0)));
  const aline = el('div', { class: 'grid tiles' },
    ladrilho('Para Aline', grana(m.paraAline), 'enviado pelo Renan', 'c3'),
    ladrilho('Gasto da Aline', grana(m.gastoAline), 'Neon e Nomad', 'c5'),
    ladrilho('Diferença', grana(dif, dif < 0 ? 'neg' : ''), dif < 0 ? 'gastou mais que recebeu' : 'ainda com ela', dif < 0 ? 'bad' : 'good'),
    ladrilho('Recebido no mês', grana(m.entrada), 'todas as contas', 'c2'));
  const entradas = el('ul', { class: 'list' }, d.entradas.slice(0, 15).map(x => el('li', null,
    el('div', { class: 't' }, el('b', null, x.desc), el('small', null, dia(x.d) + ' · ' + x.conta), el('small', null, x.tipo), ['pendente', 'estimado', 'provisório'].includes(x.sit) ? pilula(x.sit, 'warn') : null),
    el('div', { class: 'v' }, rs(x.v), x.usd !== null ? el('small', null, us(x.usd)) : null))));
  const transf = el('ul', { class: 'list' }, d.transferencias.slice(0, 15).map(x => el('li', null,
    el('div', { class: 't' }, el('b', null, x.de + ' para ' + x.para), el('small', null, dia(x.d) + ' · ' + x.desc)), el('div', { class: 'v' }, rs(x.v)))));
  por(s, titulo('Saldos', d.saldos.length + ' contas'), el('div', { class: 'card' }, saldos),
    titulo('No mês', nomeMes(d.mes)), aline, el('div', { class: 'gap' }, quem),
    titulo('Dinheiro recebido', rs(m.entrada) + ' no mês'), el('div', { class: 'card' }, d.entradas.length ? entradas : el('p', { class: 'empty' }, 'Nada recebido ainda.')),
    titulo('Transferências entre contas'), el('div', { class: 'card' }, d.transferencias.length ? transf : el('p', { class: 'empty' }, 'Nenhuma transferência.')), rodape());
}

function telaAno() {
  const d = dados, s = $('ano'), plano = d.categorias.reduce((a, c) => a + (c.teto || 0), 0);
  const ks = Object.keys(d.meses).sort(), m = d.meses[d.mes] || { gasto: 0, entrada: 0 }, saldoMes = m.entrada - m.gasto;
  const itens = ks.map(k => { const x = d.meses[k], r = x.gastoRenan || 0, a = x.gastoAline || 0, o = x.gasto - r - a;
    return { rot: MESES[Number(k.slice(5, 7)) - 1].slice(0, 3), dica: nomeMes(k), partes: [{ v: r, cor: FIL.Renan, nome: 'Renan' }, { v: a, cor: FIL.Aline, nome: 'Aline' }, { v: o > 0.5 ? o : 0, cor: 'f0', nome: 'Outros' }] }; });
  const linhas = ks.map(k => { const x = d.meses[k], saldo = x.entrada - x.gasto, fut = k > d.mes;
    return el('tr', null, el('td', null, MESES[Number(k.slice(5, 7)) - 1].slice(0, 3) + ' ' + k.slice(2, 4), fut ? ' *' : ''), el('td', { class: 'num ' + (x.gasto > plano ? 'neg' : '') }, rsc(x.gasto)),
      el('td', { class: 'num' }, fut ? '' : rsc(x.entrada)), el('td', { class: 'num ' + (saldo < 0 ? 'neg' : '') }, fut ? '' : rsc(saldo))); });
  por(s, titulo('Mês atual', nomeMes(d.mes)),
    el('div', { class: 'grid tiles' }, ladrilho('Gasto', grana(m.gasto), 'plano de ' + rsc(plano), m.gasto > plano ? 'bad' : 'c1'), ladrilho('Recebido', grana(m.entrada), 'todas as contas', 'c2'),
      ladrilho('Saldo do mês', grana(saldoMes, saldoMes < 0 ? 'neg' : ''), 'recebido menos gasto', saldoMes < 0 ? 'bad' : 'good'), ladrilho('Parcelas futuras', grana(d.futuro || 0), 'de compras já feitas', 'c4')),
    titulo('Mês a mês', 'gasto contra o plano'), el('div', { class: 'card' }, legenda([['c3', 'Renan'], ['c5', 'Aline']]), barras(itens, { meta: plano, rotMeta: 'plano ' + rsc(plano), h: 190 })),
    titulo('Tabela'), el('div', { class: 'card scroll' }, el('table', null,
      el('thead', null, el('tr', null, el('th', null, 'Mês'), el('th', { class: 'num' }, 'Gasto'), el('th', { class: 'num' }, 'Recebido'), el('th', { class: 'num' }, 'Saldo'))), el('tbody', null, linhas))),
    el('p', { class: 'note' }, 'Os meses começam em dezembro de 2026, quando a captura começou. Meses com * são futuros e mostram só parcelas de compras já feitas.'), rodape());
}

// rede de segurança: se um número grande ainda passar da borda, diminui a letra até caber
function ajustar() {
  document.querySelectorAll('section.on .big, #trava .big').forEach(b => {
    b.style.fontSize = ''; let t = parseFloat(getComputedStyle(b).fontSize);
    while (b.scrollWidth > b.clientWidth + 1 && t > 14) { t -= 1; b.style.fontSize = t + 'px'; }
  });
}
function desenhar() {
  if (!dados) { ['mes', 'gastos', 'contas', 'ano'].forEach(i => $(i).replaceChildren()); return; }
  telaMes(); telaGastos(); telaContas(); telaAno(); ajustar();
}

// ---------- dica ao tocar numa barra ----------
const tip = $('tip');
function mostrarDica(ev) {
  const a = ev.target.closest ? ev.target.closest('[data-tip]') : null;
  if (!a || !a.dataset.tip) { tip.style.display = 'none'; return; }
  tip.textContent = a.dataset.tip; tip.style.display = 'block';
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.max(6, Math.min(innerWidth - w - 6, ev.clientX - w / 2)) + 'px'; tip.style.top = Math.max(6, ev.clientY - h - 12) + 'px';
}
document.addEventListener('pointermove', mostrarDica); document.addEventListener('pointerdown', mostrarDica);
window.addEventListener('scroll', () => { tip.style.display = 'none'; }, { passive: true });
window.addEventListener('resize', ajustar);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(ajustar);

// ---------- início ----------
document.querySelectorAll('nav button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('nav button').forEach(x => x.setAttribute('aria-selected', String(x === b)));
  document.querySelectorAll('main section').forEach(x => x.classList.toggle('on', x.id === b.dataset.aba));
  window.scrollTo(0, 0); ajustar();
}));
$('atualizar').addEventListener('click', carregar);
document.addEventListener('visibilitychange', () => { if (!document.hidden && dados && Date.now() - new Date(dados.em).getTime() > 60000) carregar(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
carregar();
