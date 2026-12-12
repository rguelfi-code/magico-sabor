const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.resolve(__dirname, '..');
const htmlPath = path.join(root, 'magico_sabor_v11_corrigido.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
assert.strictEqual(scripts.length, 2, 'esperados 2 scripts inline');

class Storage {
  constructor(map = new Map()) { this.map = map; }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(String(k), String(v)); }
  removeItem(k) { this.map.delete(k); }
}

class ClassList {
  constructor(el) { this.el = el; this.set = new Set(); }
  add(...xs) { xs.forEach(x => this.set.add(x)); this.sync(); }
  remove(...xs) { xs.forEach(x => this.set.delete(x)); this.sync(); }
  toggle(x, force) {
    const on = force === undefined ? !this.set.has(x) : !!force;
    if (on) this.set.add(x); else this.set.delete(x);
    this.sync(); return on;
  }
  contains(x) { return this.set.has(x); }
  sync() { this.el._className = [...this.set].join(' '); }
}

class Element {
  constructor(tag = 'div', id = '') {
    this.tagName = tag.toUpperCase(); this.id = id; this.children = []; this.parentNode = null;
    this.style = {}; this.dataset = {}; this.attributes = {}; this.classList = new ClassList(this);
    this._className = ''; this._innerHTML = ''; this.textContent = ''; this.value = '';
    this.checked = false; this.selectedIndex = 0; this.options = []; this.onclick = null; this.onchange = null;
  }
  get className() { return this._className; }
  set className(v) { this._className = v; this.classList.set = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get innerHTML() { return this._innerHTML; }
  set innerHTML(v) {
    this._innerHTML = String(v);
    if (this.tagName === 'SELECT') {
      this.options = [...this._innerHTML.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)]
        .map(m => ({ value: m[1], text: m[2], textContent: m[2], selected: false }));
      this.selectedIndex = 0;
      this.value = this.options[0] ? this.options[0].value : '';
    }
  }
  setAttribute(k, v) { this.attributes[k] = String(v); if (k === 'id') this.id = v; }
  getAttribute(k) { return this.attributes[k] ?? null; }
  removeAttribute(k) { delete this.attributes[k]; }
  appendChild(child) {
    child.parentNode = this; this.children.push(child);
    if (this.tagName === 'SELECT' && child.tagName === 'OPTION') {
      this.options.push(child);
      if (child.selected) { this.selectedIndex = this.options.length - 1; this.value = child.value; }
    }
    return child;
  }
  prepend(child) { child.parentNode = this; this.children.unshift(child); return child; }
  insertAdjacentElement(_pos, child) { return (this.parentNode || this).appendChild(child); }
  insertAdjacentHTML(_pos, htmlText) { this._innerHTML += htmlText; }
  querySelector(sel) {
    if (sel === 'h3') { const h = new Element('h3'); h.parentNode = this; this.children.push(h); return h; }
    if (!this._queryCache) this._queryCache = {};
    if (!this._queryCache[sel]) this._queryCache[sel] = new Element('button');
    return this._queryCache[sel];
  }
  querySelectorAll() { return []; }
  closest() { return this.parentNode || this; }
  scrollIntoView() {}
  focus() { this._focused = true; }
  click() { if (typeof this.onclick === 'function') this.onclick(); }
}

function parseInitialElements() {
  const elements = new Map();
  const tagRe = /<([a-zA-Z][\w-]*)\b([^>]*\bid="([^"]+)"[^>]*)>/g;
  let m;
  while ((m = tagRe.exec(html))) {
    const [, tag, attrs, id] = m;
    if (elements.has(id)) continue;
    const el = new Element(tag, id);
    const value = attrs.match(/\bvalue="([^"]*)"/);
    if (value) el.value = value[1];
    if (/\bchecked\b/.test(attrs)) el.checked = true;
    const cls = attrs.match(/\bclass="([^"]*)"/);
    if (cls) el.className = cls[1];
    elements.set(id, el);
  }
  // Valores/opções dos selects a partir do HTML.
  const selectRe = /<select\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g;
  while ((m = selectRe.exec(html))) {
    const el = elements.get(m[1]); if (!el) continue;
    const opts = [...m[2].matchAll(/<option value="([^"]*)"([^>]*)>([^<]*)<\/option>/g)];
    el.options = opts.map(o => ({ value: o[1], text: o[3], textContent: o[3], selected: /\bselected\b/.test(o[2]) }));
    const idx = Math.max(0, el.options.findIndex(o => o.selected));
    el.selectedIndex = idx;
    el.value = el.options[idx] ? el.options[idx].value : '';
  }
  return elements;
}

function createApp(sharedLocalMap = new Map()) {
  const elements = parseInitialElements();
  const alerts = [];
  const confirmQueue = [];
  const localStorage = new Storage(sharedLocalMap);
  const sessionStorage = new Storage();
  const selectorCounts = {
    '.pagina': 6, 'nav button': 6, '#pg-cadastros .inner-tab': 4,
    '#pg-vendas .inner-tab': 3, '.medida-toggle button': 3, '.rel-tab': 5, '.rel-section': 5
  };
  const document = {
    body: new Element('body'),
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, new Element('div', id));
      return elements.get(id);
    },
    createElement(tag) { return new Element(tag); },
    querySelector(sel) { return new Element('div'); },
    querySelectorAll(sel) {
      const n = selectorCounts[sel] || 0;
      return Array.from({ length: n }, () => new Element('button'));
    }
  };
  const context = {
    console, document, localStorage, sessionStorage,
    navigator: {}, location: { reload() {}, href: 'http://localhost/magico_sabor_v11_corrigido.html' },
    alert: msg => alerts.push(String(msg)),
    confirm: msg => { alerts.push('CONFIRM: ' + String(msg)); return confirmQueue.length ? confirmQueue.shift() : true; },
    prompt: () => null,
    setTimeout: (fn, _ms) => { if (typeof fn === 'function') fn(); return 1; },
    clearTimeout: () => {},
    fetch: async () => { throw new Error('fetch desativado nos testes'); },
    Blob: class Blob {}, URL: { createObjectURL: () => 'blob:test', revokeObjectURL: () => {} },
    FileReader: class FileReader {},
    indexedDB: { open: () => ({}) },
    __alerts: alerts, __confirmQueue: confirmQueue, __elements: elements, __localMap: sharedLocalMap
  };
  context.window = context;
  context.globalThis = context;
  context.addEventListener = () => {};
  context.scrollTo = () => {};
  vm.createContext(context);
  context.__eval = code => vm.runInContext(code, context);
  for (const script of scripts) vm.runInContext(script, context, { filename: 'magico_sabor_v11_corrigido.html' });
  return context;
}

function el(app, id) { return app.document.getElementById(id); }
function approx(actual, expected, label) {
  assert.ok(Math.abs(actual - expected) < 0.005, `${label}: esperado ${expected}, obtido ${actual}`);
}
function money(text) { return Number(String(text).replace(/[^0-9,-]/g, '').replace(',', '.')); }
let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok -', name); }
  catch (e) { console.error('FALHOU -', name); throw e; }
}

// Helpers puros
{
  const app = createApp();
  const h = app.__MS_CORRECOES__;
  test('conversão 0,5 kg -> 500 g e custo/g', () => {
    assert.strictEqual(h.msConverterQuantidade(0.5, 'kg', 'g'), 500);
    assert.strictEqual(h.msConverterQuantidade(1.5, 'L', 'ml'), 1500);
    assert.strictEqual(h.msConverterQuantidade(1, 'kg', 'ml'), null);
    approx(10 / h.msConverterQuantidade(0.5, 'kg', 'g'), 0.02, 'custo/g');
  });
  test('precificação de referência', () => {
    const c = h.msCalcularPrecificacaoPure({ custoIngredientes: 5, custoComponentes: 5, custoEmbalagens: 2, perda: 10, maoObra: 40, operacional: 10, margem: 40, rendimento: 1 });
    approx(c.subtotal, 12, 'subtotal'); approx(c.custoComPerda, 13.33, 'custo com perda');
    approx(c.custoTotal, 20, 'custo total'); approx(c.precoSugerido, 33.33, 'preço sugerido');
  });
  test('validações puras de telefone e item sem preço', () => {
    assert.strictEqual(h.msValidarTelefone('(35) 99999 9999'), true);
    assert.strictEqual(h.msValidarTelefone('(35) 999'), false);
    assert.ok(h.msValidarItensEncomenda([{ prodId: 1, qtd: 2, preco: 0 }]).some(x => /sem preço/.test(x)));
  });
}

// Persistência + lista após salvar + recarregar
{
  const shared = new Map();
  let app = createApp(shared);
  test('produto vazio mostra erro inline/resumo e preserva formulário', () => {
    el(app, 'pNome').value = '';
    app.salvarProduto();
    assert.strictEqual(app.dados.produtos.length, 0);
    assert.ok(el(app, 'pNome').classList.contains('erro'));
    assert.ok(el(app, 'formProduto').children.some(c => String(c.className).includes('resumo-erros')));
  });
  test('salvar produto atualiza lista e persiste no namespace paralelo', () => {
    el(app, 'pNome').value = 'TESTE Bolo Persistente';
    el(app, 'pCategoria').value = 'bolo';
    el(app, 'pPeso').value = '500'; el(app, 'pPesoUn').value = 'g';
    app.salvarProduto();
    assert.strictEqual(app.dados.produtos.length, 1);
    assert.match(el(app, 'listaCardsCad').innerHTML, /TESTE Bolo Persistente/);
    assert.ok(shared.has('msV11Corrigido:dados'));
    assert.ok(!shared.has('msDadosBackup'));
    assert.match(el(app, 'statusSalvo').textContent, /salvo neste aparelho/i);
    assert.doesNotMatch(el(app, 'statusSalvo').textContent, /salvando no GitHub/i);
  });
  test('recarregar mantém produto salvo localmente', () => {
    app = createApp(shared);
    assert.strictEqual(app.dados.produtos.length, 1);
    assert.strictEqual(app.dados.produtos[0].nome, 'TESTE Bolo Persistente');
    assert.match(el(app, 'listaCardsCad').innerHTML, /TESTE Bolo Persistente/);
  });
}

// Componente, precificação, rendimento, peso e preço abaixo do custo
{
  const app = createApp();
  app.dados.produtos.push({ id: 1, nome: 'TESTE Bolo', categoria: 'bolo', medida: 'peso', peso: 500, pesoUn: 'g' });
  app.dados.ingredientes.push({ id: 10, nome: 'TESTE Farinha', unidade: 'kg', custo: 20, estoque: 10, minimo: 0 });
  app.dados.embalagens.push({ id: 30, nome: 'TESTE Caixa', unidade: 'un', custo: 2, estoque: 10, minimo: 0 });

  test('componente converte 0,5 kg para rendimento de 500 g', () => {
    app.addIngComp();
    const rowId = Number(el(app, 'compIngLista').innerHTML.match(/setCompIng\((\d+),/)[1]);
    app.setCompIng(rowId, 'ingId', '10');
    app.setCompIng(rowId, 'qtd', '0.5');
    assert.strictEqual(Number(el(app, 'compRendimento').value), 500);
    assert.match(el(app, 'compCustoUnit').textContent, /0,02\/g/);
    el(app, 'compNome').value = 'TESTE Massa';
    app.salvarComponente();
    assert.strictEqual(app.dados.componentes.length, 1);
    approx(app.dados.componentes[0].custoUnit, 0.02, 'custo unitário componente');
  });

  function montarReceita(rendimento, escala) {
    app.atualizarSelProduto();
    el(app, 'selProduto').value = '1'; el(app, 'selProduto').selectedIndex = 1;
    app.onProdutoChange();
    el(app, 'rendimento').value = String(rendimento);
    el(app, 'rendimentoUn').value = 'unidades';
    el(app, 'qtdEmbalada').value = '1';
    app.addItemPrec('ing');
    let id = Number(el(app, 'ingLista').innerHTML.match(/setPF\('ing',(\d+),/)[1]);
    app.setPF('ing', id, 'ingId', '10'); app.setPF('ing', id, 'qtd', String(0.25 * escala));
    app.addItemPrec('comp');
    id = Number(el(app, 'compLista').innerHTML.match(/setCompPrec\((\d+),/)[1]);
    app.setCompPrec(id, 'compId', String(app.dados.componentes[0].id));
    app.setCompPrec(id, 'qtd', String(250 * escala));
    app.addItemPrec('emb');
    id = Number(el(app, 'embLista').innerHTML.match(/setPF\('emb',(\d+),/)[1]);
    app.setPF('emb', id, 'ingId', '30'); app.setPF('emb', id, 'qtd', String(1 * escala));
    return app.calcular();
  }

  test('cenário de referência e peso total 0,25 kg + 250 g = 500 g', () => {
    const c = montarReceita(1, 1);
    approx(c.subtotal, 12, 'subtotal'); approx(c.custoComPerda, 13.33, 'custo com perda inclui embalagem');
    approx(c.custoTotal, 20, 'custo total'); approx(c.precoSugerido, 33.33, 'sugerido');
    assert.match(el(app, 'ingTotalQtd').textContent, /500 g/);
    approx(money(el(app, 'ingTotalCusto').textContent), 13.33, 'total com perda');
    assert.match(el(app, 'ingPrecoPorGrama').textContent, /0,0267\/g/);
  });

  test('rendimento 1/10/100 sem dupla contagem', () => {
    for (const rend of [1, 10, 100]) {
      const c = montarReceita(rend, rend); // receita escalada: custo/un deve permanecer igual
      approx(c.subtotal, 12 * rend, 'subtotal rend ' + rend);
      approx(c.custoUnit, 20, 'custo/un rend ' + rend);
      approx(c.precoSugerido, 33.33, 'preço rend ' + rend);
    }
    // Mesmas quantidades totais, só muda o divisor:
    const c10 = montarReceita(10, 1);
    approx(c10.subtotal, 12, 'subtotal não multiplica pelo rendimento');
    approx(c10.custoUnit, 2, 'custo/un dividido por 10');
  });

  test('preço manual abaixo do custo avisa e exige confirmação', () => {
    montarReceita(1, 1);
    app.__eval('precoFinalEditadoManual = true');
    el(app, 'precoFinal').value = '13.89';
    app.calcularLucroManual();
    assert.match(el(app, 'precoRealAviso').textContent, /abaixo do custo/i);
    app.__confirmQueue.push(false);
    app.salvarPrecificacao();
    assert.strictEqual(app.dados.precificados.length, 0, 'não salvou sem confirmação');
    app.__confirmQueue.push(true);
    app.salvarPrecificacao();
    assert.strictEqual(app.dados.precificados.length, 1, 'salvou após confirmação explícita');
    assert.strictEqual(app.dados.precificados[0].modeloRendimento, 'receita-total-v2');
  });
}

// Cliente e encomenda
{
  const app = createApp();
  test('cliente com telefone/CPF incompletos não salva e mostra erros', () => {
    el(app, 'cNome').value = 'TESTE Cliente';
    el(app, 'cTel').value = '(35) 999';
    el(app, 'cDoc').value = '123';
    el(app, 'cEmail').value = '';
    app.salvarCliente();
    assert.strictEqual(app.dados.clientes.length, 0);
    assert.ok(el(app, 'cTel').classList.contains('erro'));
    assert.ok(el(app, 'cDoc').classList.contains('erro'));
    assert.strictEqual(el(app, 'cNome').value, 'TESTE Cliente', 'digitados preservados');
  });
  test('encomenda vazia e produto sem preço são bloqueados; preço manual permite salvar', () => {
    app.dados.clientes.push({ id: 1, nome: 'TESTE Cliente', tel: '(35) 99999 9999' });
    app.dados.produtos.push({ id: 2, nome: 'TESTE Sem Preço' });
    app.atualizarSelCliente();
    el(app, 'eCliente').value = '1';
    el(app, 'eData').value = '2026-12-20'; el(app, 'eVencimento').value = '2026-12-21';
    el(app, 'eTipoEntrega').value = 'entrega'; el(app, 'eFrete').value = '10';
    app.salvarEncomenda();
    assert.strictEqual(app.dados.encomendas.length, 0);
    app.addItemEnc();
    const itemId = Number(el(app, 'itensLista').innerHTML.match(/setIF\((\d+),/)[1]);
    app.setIF(itemId, 'prodId', '2');
    app.setIF(itemId, 'qtd', '2');
    assert.match(el(app, 'itensLista').innerHTML, /sem preço/i);
    app.salvarEncomenda();
    assert.strictEqual(app.dados.encomendas.length, 0, 'não salvou a R$ 0');
    app.setIF(itemId, 'preco', '25');
    app.salvarEncomenda();
    assert.strictEqual(app.dados.encomendas.length, 1);
    approx(app.dados.encomendas[0].subtotal, 50, 'subtotal manual');
    approx(app.dados.encomendas[0].total, 60, 'total com frete');
    assert.strictEqual(app.dados.encomendas[0].itens[0].precoManual, true);
  });
}

// Duplicados e migração do modelo antigo de rendimento
{
  const app = createApp();
  test('duplicado pode ser cancelado e localiza o existente', () => {
    el(app, 'pNome').value = 'TESTE Duplicado'; el(app, 'pCategoria').value = 'bolo';
    el(app, 'pPeso').value = '500'; el(app, 'pPesoUn').value = 'g'; app.salvarProduto();
    el(app, 'pNome').value = 'teste duplicado'; el(app, 'pCategoria').value = 'bolo';
    el(app, 'pPeso').value = '500'; el(app, 'pPesoUn').value = 'g';
    app.__confirmQueue.push(false); app.salvarProduto();
    assert.strictEqual(app.dados.produtos.length, 1);
    assert.match(el(app, 'listaCardsCad').innerHTML, /TESTE Duplicado/);
  });
  test('precificação antiga converte componente/embalagem ao editar', () => {
    app.dados.produtos.push({ id: 99, nome: 'TESTE Antigo' });
    app.dados.precificados.push({
      prodId: '99', nome: 'TESTE Antigo', preco: 50, rendimento: 10, rendimentoUn: 'unidades', qtdEmbalada: 5,
      ingsPrec: [], compsPrec: [{ id: 1, compId: 7, qtd: 250 }], embsPrec: [{ id: 2, ingId: 8, qtd: 1 }]
    });
    app.editarPrec('99');
    const comps = app.__eval('compsPrec'); const embs = app.__eval('embsPrec');
    assert.strictEqual(comps[0].qtd, 2500);
    assert.strictEqual(embs[0].qtd, 2);
    assert.match(el(app, 'modeloRendimentoAviso').textContent, /convertida/i);
  });
}

// Garantias estáticas de isolamento
test('namespace e arquivo GitHub paralelos; sem chaves oficiais', () => {
  assert.match(html, /msV11Corrigido:/);
  assert.match(html, /magico_sabor_dados_v11_corrigido\.json/);
  assert.doesNotMatch(html, /localStorage\.(?:getItem|setItem)\('ms(?:DadosBackup|GhToken|BackupDia|AutoSaveFile)'/);
  assert.doesNotMatch(html, /GH_FILE\s*=\s*'magico_sabor_dados\.json'/);
  assert.doesNotMatch(html, /salvando no GitHub automaticamente em 3 segundos/);
});

console.log(`\n${passed} testes passaram.`);
