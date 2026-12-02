export function createApp(React, html, api, rules) {
  const { useState, useEffect, useCallback } = React;
  const TB = ["profiles", "cards", "transactions", "pockets", "pocket_moves", "shopping_projects", "shopping_items"];
  const pad = n => String(n).padStart(2, "0");
  const brl = n => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(+n || 0);
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const addM = (s, k) => { const [y, m, d] = s.split("-").map(Number); const l = new Date(y, m + k, 0).getDate(), t = new Date(y, m - 1 + k, 1); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(Math.min(d, l))}`; };
  const ym = s => String(s || "").slice(0, 7);
  const sum = (a, f = x => x) => a.reduce((s, x) => s + (+f(x) || 0), 0);
  const addD = (s, k) => { const [y, m, d] = s.split("-").map(Number), t = new Date(y, m - 1, d + k); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; };
  const dt = s => s ? String(s).split("-").reverse().join("/") : "—";
  const bar = (v, mx) => html`<div class="p"><i style=${{ width: Math.min(100, mx ? 100 * v / mx : 0) + "%" }}></i></div>`;

  const PAL = ["#a58bfa", "#7cb4fb", "#d0c2ff", "#b5d4fd", "#c6c9ff"];
  const Donut = ({ parts, total, label }) => {
    const R = 54, C = 2 * Math.PI * R, sm = sum(parts, x => x[1]) || 1; let off = 0;
    return html`<div class="donut"><svg viewBox="0 0 140 140"><circle cx="70" cy="70" r=${R} fill="none" stroke="#eee9ff" strokeWidth="16"/>
      ${parts.map(([n, v, col]) => { const l = C * v / sm, el = html`<circle key=${n} cx="70" cy="70" r=${R} fill="none" stroke=${col} strokeWidth="16" strokeDasharray=${l + " " + (C - l)} strokeDashoffset=${-off} transform="rotate(-90 70 70)"/>`; off += l; return el; })}</svg>
      <div class="dc"><span class="m">${label}</span><b>${brl(total)}</b></div></div>`;
  };
  // ===== Impostos (estimativas, regras em rules.js) =====
  const inss = b => { let p = 0, t = 0; for (const [l, a] of rules.inss) { if (b > p) t += (Math.min(b, l) - p) * a; p = l; } return t; };
  const irrf = (b, dep) => {
    if (b <= rules.isento) return 0;
    const base = b - inss(b) - dep * rules.dep, [, a, dd] = rules.irrf.find(f => base <= f[0]);
    let ir = Math.max(0, base * a - dd);
    if (b <= rules.redutorAte) ir = Math.max(0, ir - Math.max(0, rules.redutorA - rules.redutorB * b));
    return ir;
  };
  const salario = p => {
    const b = +p.bruto || 0, dp = +p.dependentes || 0;
    if ((p.regime || "CLT") === "CLT") {
      const i = inss(b), r = irrf(b, dp), pc = x => b * (+x || 0) / 100, vt = pc(p.vt_pct), vr = pc(p.vr_pct), va = pc(p.va_pct), o = +p.descontos || 0;
      const liq = b - i - r - vt - vr - va - o, f = b * 4 / 3, fl = f - inss(f) - irrf(f, dp), ad = fl - (b - i - r), l13 = b - i - r;
      const split = p.pagamento_dividido === "sim", vale = split ? pc(p.vale_pct) : 0;
      return { b, liq, vale, sal: liq - vale, split, ad, l13, lines: [["INSS", i], ["IRRF", r], ["Desconto de VT", vt], ["Desconto de VR", vr], ["Desconto de VA", va], ["Outros descontos", o]],
        ex: [["Férias líquidas (est.)", fl], ["Adicional de 1/3 (líquido, est.)", ad], ["13º 1ª parcela", b / 2], ["13º 2ª parcela (est.)", l13 - b / 2]] };
    }
    const t = b * (+p.imposto_pct || 0) / 100, dsp = +p.despesas_prof || 0, rs = Math.max(0, b - t - dsp) * (+p.reserva_pct || 0) / 100, liq = b - t - dsp - rs;
    return { b, liq, vale: 0, sal: liq, split: false, ad: 0, l13: 0, lines: [["Impostos", t], ["Despesas profissionais", dsp], ["Reserva financeira", rs]], ex: [] };
  };
  // Previsões que entram no saldo livre do mês em que são recebidas: 1/3 das férias (até 2 dias antes) e 13º (30/11 e 20/12)
  const extras = (p, mo) => {
    if (!p || (p.regime || "CLT") !== "CLT" || !(+p.bruto)) return [];
    const s = salario(p), o = [], y = mo.slice(0, 4), m = mo.slice(5);
    if (p.ferias_inicio && p.somar_ferias !== "nao") { const dd = addD(p.ferias_inicio, -2); if (ym(dd) === mo) o.push(["Adicional de 1/3 das férias", s.ad, dd]); }
    if (m === "11" && p.somar_13 !== "nao") o.push(["13º salário (1ª parcela)", s.b / 2, y + "-11-30"]);
    if (m === "12" && p.somar_13 !== "nao") o.push(["13º salário (2ª parcela)", s.l13 - s.b / 2, y + "-12-20"]);
    return o;
  };
  // Regras de saldo: limite não é saldo; caixinha não é gasto; fatura paga é liquidação
  const calc = (d, mo) => {
    const isCur = mo === today().slice(0, 7), p = d.profiles[0], s = p ? salario(p) : null, ex = inMonth(d.transactions, mo).filter(t => t.tipo === "expense");
    const pend = ex.filter(t => ym(t.data) === mo);
    const gm = sum(pend, t => t.valor);
    const guard = sum(d.pocket_moves.filter(x => ym(x.data) === mo), x => x.valor), inc = sum(inMonth(d.transactions, mo).filter(t => t.tipo === "income"), t => t.valor), bank = p ? +p.saldo_geral || 0 : 0, res = sum(d.pockets, x => x.saldo), liq = s ? s.liq : 0, pv = extras(p, mo), prev = sum(pv, e => e[1]);
    return { isCur, liq, s, bank, res, pv, prev, pend, gm, bills: sum(pend.filter(t => !t.card_id), t => t.valor), fat: sum(pend.filter(t => t.card_id), t => t.valor),
      inc, guard, free: liq + inc + prev - gm - guard, spent: sum(ex.filter(t => ym(t.data) === mo), t => t.valor) };
  };
  const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
  const MesNav = ({ mk, setMk }) => { const m = ym(addM(today().slice(0, 7) + "-01", mk));
    return html`<div class="mes"><button class="b o s" onClick=${() => setMk(mk - 1)}>Mês anterior</button><div><b>${MESES[+m.slice(5) - 1]} de ${m.slice(0, 4)}</b><div class="m">${mk === 0 ? "Mês atual" : mk === 1 ? "Mês seguinte · planejamento" : mk > 1 ? "Planejamento" : "Mês passado"}</div></div><button class="b o s" onClick=${() => setMk(mk + 1)}>Próximo mês</button>${mk !== 0 && html`<button class="b s" onClick=${() => setMk(0)}>Voltar ao mês atual</button>`}</div>`; };
  // Gasto fixo: vale em todos os meses a partir do mês de início (usa o registro mais recente até o mês), sem precisar recadastrar.
  const inMonth = (tx, mo) => {
    const isFx = t => t.tipo === "expense" && t.natureza === "Fixo" && !t.group_id, grp = {};
    tx.filter(isFx).forEach(t => (grp[t.serie_id || t.id] = grp[t.serie_id || t.id] || []).push(t));
    const fx = Object.values(grp).map(l => { l.sort((x, y) => x.data < y.data ? -1 : 1); const r = l.find(t => ym(t.data) === mo); if (r) return r;
      const pv = l.filter(t => ym(t.data) < mo).pop(); if (!pv) return null;
      const [y, m] = mo.split("-").map(Number), dia = Math.min(+pv.data.slice(8), new Date(y, m, 0).getDate());
      return { ...pv, data: `${mo}-${pad(dia)}`, _v: true, _src: pv }; }).filter(Boolean);
    return tx.filter(t => !isFx(t) && ym(t.data) === mo).concat(fx);
  };
  const byCat = (tx, mo) => { const o = {}; inMonth(tx, mo).filter(t => t.tipo === "expense").forEach(t => { const c = t.categoria || "Sem categoria"; o[c] = (o[c] || 0) + +t.valor; }); return o; };

  function useData() {
    const [d, setD] = useState(null);
    const load = useCallback(async () => { try { const o = {}; for (const t of TB) o[t] = await api.list(t); setD(o); } catch (e) { setD({ err: e.message || String(e) }); } }, []);
    useEffect(() => { load(); }, []);
    return [d, load];
  }
  const opts = (d, o) => typeof o === "string" ? d[o.slice(1)].map(x => [x.id, x.nome]) : o.map(x => Array.isArray(x) ? x : [x, x]);
  const isSel = t => Array.isArray(t) || String(t)[0] === "@";
  function Field({ f: [k, l, t], v, set, d }) {
    return html`<label>${l}${isSel(t)
      ? html`<select value=${v[k] ?? ""} onChange=${e => set({ ...v, [k]: e.target.value })}><option value="">—</option>${opts(d, t).map(([a, b]) => html`<option key=${a} value=${a}>${b}</option>`)}</select>`
      : html`<input type=${t === "d" ? "date" : t === "m" || t === "n" ? "number" : "text"} step="any" value=${v[k] ?? ""} onChange=${e => set({ ...v, [k]: e.target.value })}/>`}</label>`;
  }
  const clean = (fields, v) => { const r = {}; fields.forEach(([k, , t]) => { const x = v[k]; r[k] = x === "" || x == null ? null : (t === "m" || t === "n") ? +x : x; }); return r; };

  function Crud({ table, f, rows, d, reload, defaults = {}, ins, after, onEdit, onDel, grp, ra }) {
    const [v, setV] = useState(defaults), [eid, setE] = useState(null), [cd, setCd] = useState(null);
    const show = (t, x) => t === "m" ? brl(x) : t === "d" ? dt(x) : isSel(t) ? (opts(d, t).find(o => o[0] === x) || [0, x ?? "—"])[1] : (x ?? "—");
    const save = async e => {
      e.preventDefault(); const r = clean(f, v);
      if (eid) { await api.update(table, eid, r); if (onEdit) await onEdit(rows.find(x => x.id === eid), r); } else { const [n] = await api.insert(table, ins ? { ...r, ...ins } : r); if (after) await after(n); }
      setV(defaults); setE(null); reload();
    };
    const del = async id => { if (cd !== id) return setCd(id); if (onDel) await onDel(rows.find(x => x.id === id)); await api.remove(table, id); setCd(null); reload(); };
    const th = html`<thead><tr>${f.map(([k, l]) => html`<th key=${k}>${l}</th>`)}<th></th></tr></thead>`;
    const body = list => list.map(r => html`<tr key=${r.id}>${f.map(([k, l, t]) => html`<td key=${k} data-l=${l}>${show(t, r[k])}</td>`)}<td class="ac">${ra && ra(r)}
        <button class="b o s" onClick=${() => { setV(r._src || r); setE(r.id); window.scrollTo(0, 0); }}>Editar</button>
        <button class="b o s" onClick=${() => del(r.id)}>${cd === r.id ? "Confirmar?" : "Excluir"}</button></td></tr>`);
    const tbl = list => html`<div class="sc"><table class="t rs">${th}<tbody>${body(list)}</tbody></table></div>`;
    return html`<div><form class=${"c form" + (eid ? " ed" : "")} onSubmit=${save}><h2 class="fh">${eid ? "Editando registro" : "Novo registro"}</h2>${f.map(x => html`<${Field} key=${x[0]} f=${x} v=${v} set=${setV} d=${d}/>`)}
      <button class="b">${eid ? "Salvar edição" : "Adicionar"}</button>${eid && html`<button type="button" class="b o" onClick=${() => { setV(defaults); setE(null); }}>Cancelar</button>`}</form>
      <div class="c"><h2>Registros salvos (${rows.length})</h2>${grp ? grp.map(([key, label, test, cls]) => { const list = rows.filter(test); return html`<div class=${"grp " + cls} key=${key}><div class="gh"><b>${label}</b><span class="m">${list.length} registro(s)</span></div>${list.length ? tbl(list) : html`<p class="m empty">Nenhum registro nesta seção.</p>`}</div>`; }) : tbl(rows)}
      ${!rows.length && html`<p class="m empty">Nenhum registro ainda. Use o formulário acima.</p>`}</div></div>`;
  }
  const Row = (l, v) => html`<div class="r"><span>${l}</span><b>${v}</b></div>`;

  // ===== Páginas =====
  const Chip = ({ on, onClick, children }) => html`<button type="button" class=${"chip" + (on ? " a" : "")} onClick=${onClick}>${children}</button>`;
  function Dash({ d, mk, setMk }) {
    const mo = ym(addM(today().slice(0, 7) + "-01", mk)), c = calc(d, mo), p = d.profiles[0], s = c.s, [fl, setFl] = useState({});
    const K = (l, v, h) => html`<div class="c"><div class="m">${l}</div><div class="k">${brl(v)}</div><div class="m">${h}</div></div>`;
    const by = f => sum(c.pend.filter(t => (t.fonte || "salario") === f), t => t.valor);
    const dia = x => "Dia " + (x || "—");
    const pd = !s ? [] : s.split ? [[dia(p.vale_dia) + " · Vale", s.vale, by("vale")], [dia(p.recebimento_dia) + " · Salário", s.sal, by("salario")]] : [[dia(p.recebimento_dia) + " · Salário", s.liq, by("salario") + by("vale")]];
    const pb = x => sum(c.pend.filter(t => x(t)), t => t.valor);
    const next = inMonth(d.transactions, mo).filter(t => t.tipo === "expense" && (mk !== 0 || t.data >= today())).sort((x, y) => x.data < y.data ? -1 : 1).slice(0, 6);
    const cats = [...new Set(d.transactions.filter(t => t.tipo === "expense" && t.categoria).map(t => t.categoria))];
    const G = [["nat", "Natureza", ["Fixo", "Variável"].map(x => [x, x])], ["fonte", "Pagar com", [["vale", "Vale"], ["salario", "Salário"]]],
      ["cat", "Categoria", cats.map(x => [x, x])], ["cd", "Cartão", d.cards.map(x => [x.id, x.nome])]];
    const K2 = { nat: "natureza", fonte: "fonte", cat: "categoria", cd: "card_id" };
    const tog = (g, v) => { const x = fl[g] || []; setFl({ ...fl, [g]: x.includes(v) ? x.filter(y => y !== v) : [...x, v] }); };
    const mf = mo, nome = (l, id) => (l.find(x => x.id === id) || {}).nome;
    const rows = inMonth(d.transactions, mf).filter(t => t.tipo === "expense" && G.every(([g]) => !(fl[g] || []).length || fl[g].includes(t[K2[g]] || (g === "fonte" ? "salario" : null)))).sort((x, y) => x.data < y.data ? -1 : 1);
    const cg = Object.entries(byCat(d.transactions, mo)).sort((x, y) => y[1] - x[1]), rest = sum(cg.slice(4), x => x[1]);
    const parts = [...cg.slice(0, 4), ...(rest > 0 ? [["Outros", rest]] : [])].map(([n, v], i) => [n, v, PAL[i]]);
    return html`<h1>Visão Geral</h1><p class="m">Renda, férias e 13º são estimativas</p><${MesNav} mk=${mk} setMk=${setMk}/>
      <div class="top2"><section class="c"><div class="m">Saldo livre do mês</div><div class=${"big" + (c.free < 0 ? " neg" : "")}>${brl(c.free)}</div><div class="m">Vale + salário (est.) + renda extra + previsto − todos os gastos do mês − dinheiro guardado nas caixinhas no mês. Só fica negativo se o que você recebe no mês não cobrir os gastos.</div>
        <div class="hrow"><div><span class="m">Renda extra</span><b>${brl(c.inc)}</b></div><div><span class="m">Previsto no mês</span><b>${brl(c.prev)}</b></div></div></section>
        <section class="c hero2"><div class="m">Renda líquida (est.)</div><div class="big2">${brl(c.liq)}</div><div class="m">${p ? "Calculada em Minha conta" : "Cadastre em Minha conta"}</div>${s && s.split && html`<div class="hsplit"><div><span class="m">Vale (dia ${p.vale_dia || "—"})</span><b>${brl(s.vale)}</b></div><div><span class="m">Salário (dia ${p.recebimento_dia || "—"})</span><b>${brl(s.sal)}</b></div></div>`}</section></div>
      <h2 class="sec">Resumo do mês</h2><div class="g g3">${K("Saldo geral", c.bank, "Informado em Minha conta")}${K("Guardado", c.res, "Total nas caixinhas")}${K("Guardado no mês", c.guard, "Depósitos − retiradas, descontado do saldo livre")}${K("Gastos do mês", c.spent, "Fixos, variáveis e parcelas (caixinhas não entram)")}${K("Gastos fora do cartão", c.bills, "Descontados do saldo livre")}${K("Gastos no cartão", c.fat, "Limite do cartão não é saldo")}</div>
      <h2 class="sec">Pagamentos e vencimentos</h2>
      <div class="g2"><div class="c"><h2>Gastos por categoria</h2>${parts.length ? html`<${Donut} parts=${parts} total=${c.spent} label="Gastos do mês"/><div>${parts.map(([n, v, col]) => html`<div class="r" key=${n}><span><i class="dot" style=${{ background: col }}></i>${n}</span><b>${brl(v)}</b></div>`)}</div>` : html`<p class="m empty">Sem gastos neste mês.</p>`}</div>
        <div class="c"><h2>Quanto pagar em cada dia de pagamento</h2>${!s ? html`<p class="m">Cadastre o vínculo em Minha conta.</p>` : pd.map(([l, rec, pag]) => html`<div class="pd" key=${l}><div class="r" style=${{ border: 0, padding: 0 }}><b>${l}</b><span>sobra <b class=${rec - pag < 0 ? "neg" : "pos"}>${brl(rec - pag)}</b></span></div>${bar(pag, rec)}<div class="m">Recebe ${brl(rec)} · a pagar ${brl(pag)}</div></div>`)}</div>
        <div class="c"><h2>Próximos vencimentos</h2>${next.map(t => html`<div class="tx" key=${t.id}><span class="ci">${(t.descricao || "?")[0].toUpperCase()}</span><div><b>${t.descricao}</b><div class="m">${dt(t.data)}</div></div><b>${brl(t.valor)}</b></div>`)}${!next.length && html`<p class="m">Nada pendente.</p>`}</div></div>
      <div class="g2"><div class="c"><h2>A pagar por cartão</h2>${d.cards.map(x => Row("Fatura " + x.nome, brl(pb(t => t.card_id === x.id))))}${Row("Contas fora do cartão", brl(c.bills))}${!d.cards.length && html`<p class="m">Cadastre seus cartões na aba Cartões.</p>`}</div>
        ${c.pv.length > 0 && html`<div class="c"><h2>Previsto a receber no mês</h2>${c.pv.map(e => Row(e[0] + " · " + dt(e[2]), brl(e[1])))}<p class="m">Já somado ao saldo livre.</p></div>`}</div>
      <div class="c"><h2>Filtrar gastos</h2><p class="m">Toque nos filtros para combinar vários; a soma dos resultados é automática.</p>
        ${G.filter(g => g[2].length).map(([g, l, o]) => html`<div key=${g}><div class="m">${l}</div><div class="chips">${o.map(([v, n]) => html`<${Chip} key=${v} on=${(fl[g] || []).includes(v)} onClick=${() => tog(g, v)}>${n}<//>`)}</div></div>`)}
        <div class="r" style=${{ borderTop: "1px solid var(--ln)" }}><span>${rows.length} gasto(s) · soma automática</span><span class="tot">${brl(sum(rows, t => t.valor))}</span></div>
        ${Object.values(fl).some(x => x.length) && html`<button class="b o s" onClick=${() => setFl({})}>Limpar filtros</button>`}
        <div class="sc"><table class="t rs"><thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Origem</th><th>Pagar com</th><th>Valor</th></tr></thead><tbody>${rows.map(t => html`<tr key=${t.id}><td data-l="Data">${dt(t.data)}</td><td data-l="Descrição">${t.descricao}</td><td data-l="Categoria">${t.categoria || "—"}</td><td data-l="Origem">${nome(d.cards, t.card_id) || "—"}</td><td data-l="Pagar com">${t.fonte === "vale" ? "Vale" : "Salário"}</td><td data-l="Valor">${brl(t.valor)}</td></tr>`)}</tbody></table>${!rows.length && html`<p class="m empty">Nenhum gasto com esses filtros.</p>`}</div></div>`;
  }
  function Rm({ table, id, reload, what }) {
    const [c, setC] = useState(false);
    return html`<button class=${"b s" + (c ? "" : " o")} onClick=${async () => { if (!c) return setC(true); await api.remove(table, id); reload(); }}>${c ? "Confirmar remoção" : "Remover " + what}</button>`;
  }
  const CF = [["nome", "Cartão"], ["limite", "Limite", "m"], ["fechamento", "Dia de fechamento", "n"], ["vencimento", "Dia de vencimento", "n"]];
  function Contas({ d, reload }) {
    const mo = today().slice(0, 7), fat = c => inMonth(d.transactions, mo).filter(t => t.card_id === c.id);
    return html`<h1>Cartões</h1><p class="m">Cadastrou algo errado? Use Remover (ou Editar na tabela). Lançamentos ligados ficam sem cartão.</p>
      <h2>Faturas</h2><div class="g">${d.cards.map(c => { const f = sum(fat(c), t => t.valor); return html`<div class="c" key=${c.id}><b>${c.nome}</b><div class="k">${brl(f)}</div>
        <div class="m">Fatura do mês · fecha dia ${c.fechamento || "—"} · vence dia ${c.vencimento || "—"}</div>${bar(f, c.limite)}<div class="m">Limite ${brl(c.limite)} (não é saldo)</div><${Rm} table="cards" id=${c.id} reload=${reload} what="cartão"/></div>`; })}</div>
      <h2>Cartões</h2><${Crud} table="cards" f=${CF} rows=${d.cards} d=${d} reload=${reload}/>`;
  }
  const FO = d => { const s = d.profiles[0] && (d.profiles[0].regime || "CLT") === "CLT" && d.profiles[0].pagamento_dividido === "sim"; return ["fonte", "Pagar com", s ? [["vale", "Vale (1º pagamento)"], ["salario", "Salário (2º pagamento)"]] : [["salario", "Salário"]]]; };
  const GF = d => [["descricao", "Descrição"], ["valor", "Valor", "m"], ["natureza", "Natureza", ["Fixo", "Variável"]], ["categoria", "Categoria"], ["data", "Data", "d"], ["card_id", "Cartão", "@cards"], FO(d)];
  const IF = [["descricao", "Descrição da renda extra"], ["valor", "Valor", "m"], ["data", "Data", "d"]];
  function Gastos({ d, reload, mk, setMk }) {
    const mo = ym(addM(today().slice(0, 7) + "-01", mk)), tx = d.transactions;
    const rows = inMonth(tx, mo).filter(t => t.tipo === "expense" && !t.group_id).sort((x, y) => x.data < y.data ? 1 : -1), parc = inMonth(tx, mo).filter(t => t.tipo === "expense" && t.group_id);
    const GRP = [["fixo", "Gastos fixos", t => t.natureza === "Fixo", "gfix"], ["var", "Gastos variáveis", t => t.natureza !== "Fixo", "gvar"]];
    return html`<h1>Gastos</h1><p class="m">Todo gasto registrado é descontado do saldo livre do mês dele, sem diferença entre conta paga e a pagar. Gastos fixos valem em todos os meses a partir do mês em que foram cadastrados, sem precisar lançar de novo: editar ou excluir um gasto fixo vale para todos os meses.</p>
      <${MesNav} mk=${mk} setMk=${setMk}/>
      <div class="c tot2"><div><div class="m">Total dos gastos do mês</div><div class="k">${brl(sum(rows, t => t.valor) + sum(parc, t => t.valor))}</div></div><div class="m">${rows.length} gasto(s) fixos e variáveis (${brl(sum(rows, t => t.valor))})${parc.length ? html` + ${parc.length} parcela(s) (${brl(sum(parc, t => t.valor))}), que ficam na aba Parcelas` : ""}</div></div>
      <${Crud} key=${mo} grp=${GRP} table="transactions" f=${GF(d)} rows=${rows} d=${d} reload=${reload} defaults=${{ natureza: "Variável", data: mk === 0 ? today() : mo + "-01", fonte: "salario" }} ins=${{ tipo: "expense", status: "pending", recorrencia: "none" }}
     />`;
  }
  const PP = d => [["descricao", "Compra"], ["total", "Valor total", "m"], ["n", "Parcelas", "n"], ["data", "1ª parcela", "d"], ["categoria", "Categoria"], ["card_id", "Cartão", "@cards"], FO(d)];
  function Parc({ d, reload }) {
    const [v, setV] = useState({ data: today(), n: 2, fonte: "salario" }), par = d.transactions.filter(t => t.group_id), gs = {};
    par.forEach(t => (gs[t.group_id] = gs[t.group_id] || []).push(t));
    const G = Object.values(gs).map(a => a.sort((x, y) => x.parcela_no - y.parcela_no));
    const add = async e => {
      e.preventDefault(); const n = Math.floor(+v.n), tot = +v.total; if (!n || !tot || !v.descricao) return;
      const gid = crypto.randomUUID(), pv = Math.round(tot / n * 100) / 100;
      await api.insert("transactions", [...Array(n)].map((_, i) => ({ descricao: `${v.descricao} (${i + 1}/${n})`, valor: pv, tipo: "expense", natureza: "Variável", categoria: v.categoria || null, data: addM(v.data, i), status: "pending", recorrencia: "none", card_id: v.card_id || null, fonte: v.fonte || "salario", group_id: gid, parcela_no: i + 1, parcela_total: n })));
      setV({ data: today(), n: 2, fonte: "salario" }); reload();
    };
    const delG = async a => { for (const t of a) await api.remove("transactions", t.id); reload(); };
    const mo = today().slice(0, 7), fut = [...Array(12)].map((_, i) => { const m = ym(addM(mo + "-01", i)); return [m, sum(par.filter(t => ym(t.data) === m), t => t.valor)]; }), mx = Math.max(1, ...fut.map(x => x[1]));
    return html`<h1>Compras parceladas</h1><p class="m">As parcelas são geradas automaticamente, uma por mês.</p>
      <form class="c form" onSubmit=${add}><h2 class="fh">Nova compra parcelada</h2>${PP(d).map(x => html`<${Field} key=${x[0]} f=${x} v=${v} set=${setV} d=${d}/>`)}<button class="b">Gerar parcelas</button></form>
      <div class="g"><div class="c"><div class="m">Total das parcelas a partir deste mês</div><div class="k">${brl(sum(par.filter(t => ym(t.data) >= today().slice(0, 7)), t => t.valor))}</div></div></div>
      ${G.map(a => { const passed = a.filter(t => ym(t.data) <= today().slice(0, 7)).length;
        return html`<div class="c" key=${a[0].group_id}><div class="r" style=${{ border: 0, padding: 0 }}><b>${a[0].descricao.replace(/ \(\d+\/\d+\)$/, "")}</b><span>${a.length}x de ${brl(a[0].valor)} · total ${brl(sum(a, t => t.valor))}</span></div>${bar(passed, a.length)}<div class="m">${passed}/${a.length} parcelas até este mês · cada parcela é descontada do saldo livre do mês dela</div>
        <div class="ac"><button class="b o s" onClick=${() => delG(a)}>Excluir compra</button></div></div>`; })}
      <div class="c"><h2>Comprometimento futuro</h2><div class="bars">${fut.map(([m, x]) => html`<div key=${m}><i style=${{ height: 150 * x / mx + "px", background: "#7cb4fb" }}></i><div class="m">${MESES[+m.slice(5) - 1].slice(0, 3)}<br/>${m.slice(2, 4)}</div><div>${Math.round(x)}</div></div>`)}</div></div>`;
  }
  const PK = [["nome", "Caixinha"], ["meta", "Meta", "m"], ["saldo", "Saldo", "m"], ["prazo", "Prazo", "d"]];
  function Cx({ d, reload }) {
    const [m, setM] = useState({});
    const mv = async s => {
      const p = d.pockets.find(x => x.id === m.pocket_id), val = +m.valor; if (!p || !val || (s < 0 && val > p.saldo)) return;
      await api.insert("pocket_moves", { pocket_id: p.id, valor: s * val, data: today() }); await api.update("pockets", p.id, { saldo: +p.saldo + s * val }); setM({}); reload();
    };
    return html`<h1>Caixinhas</h1><p class="m">Depósitos e retiradas não contam como gasto.</p>
      <div class="g">${d.pockets.map(p => html`<div class="c" key=${p.id}><b>${p.nome}</b><div class="k">${brl(p.saldo)}</div>${bar(p.saldo, p.meta)}<div class="m">Meta ${brl(p.meta)} · prazo ${dt(p.prazo)}</div></div>`)}</div>
      <div class="c form"><h2 class="fh">Depositar ou retirar</h2><${Field} f=${["pocket_id", "Caixinha", "@pockets"]} v=${m} set=${setM} d=${d}/><${Field} f=${["valor", "Valor", "m"]} v=${m} set=${setM} d=${d}/>
      <button class="b" onClick=${() => mv(1)}>Depositar</button><button class="b o" onClick=${() => mv(-1)}>Retirar</button></div>
      <${Crud} table="pockets" f=${PK} rows=${d.pockets} d=${d} reload=${reload}/>
      <div class="c"><h2>Movimentações</h2>${d.pocket_moves.slice(-8).reverse().map(x => Row(`${(d.pockets.find(p => p.id === x.pocket_id) || {}).nome || "—"} · ${dt(x.data)}`, (x.valor > 0 ? "+ " : "− ") + brl(Math.abs(x.valor))))}${!d.pocket_moves.length && html`<p class="m">Sem movimentações.</p>`}</div>`;
  }
  const LF = [["nome", "Item"], ["finalidade", "Para o que vai ser"], ["valor", "Valor", "m"]];
  const PJF = [["nome", "Nome do projeto"]];
  function Lista({ d, reload }) {
    const [pid, setPid] = useState(null), its = d.shopping_items, prj = d.shopping_projects;
    const of = id => its.filter(x => id === "__none" ? !x.projeto_id : x.projeto_id === id), loose = of("__none");
    const delP = async p => { if (p) for (const x of of(p.id)) await api.remove("shopping_items", x.id); };
    if (pid) {
      const p = prj.find(x => x.id === pid), rows = of(pid), g = {}, name = pid === "__none" ? "Itens sem projeto" : (p && p.nome) || "Projeto";
      rows.forEach(x => { const q = x.finalidade || "Sem finalidade"; g[q] = (g[q] || 0) + +x.valor; });
      return html`<button class="b o s" onClick=${() => setPid(null)}>← Voltar aos projetos</button><h1 style=${{ marginTop: 14 }}>${name}</h1><p class="m">Anote o item, para o que vai ser e o valor. O total deste projeto é somado automaticamente.</p>
        <div class="c"><div class="m">Total que vou gastar neste projeto</div><div class="k">${brl(sum(rows, x => x.valor))}</div><div class="m">${rows.length} item(ns)</div></div>
        <${Crud} key=${pid} table="shopping_items" f=${LF} rows=${rows} d=${d} reload=${reload} ins=${pid === "__none" ? undefined : { projeto_id: pid }}/>
        ${Object.keys(g).length > 1 && html`<div class="c"><h2>Total por finalidade</h2><${Donut} parts=${Object.entries(g).slice(0, 5).map(([n, v], i) => [n, v, PAL[i]])} total=${sum(rows, x => x.valor)} label="Total"/>${Object.entries(g).map(([q, v]) => Row(q, brl(v)))}</div>`}`;
    }
    const Pc = (id, nome, list) => html`<div class="c" key=${id}><div class="m">${list.length} item(ns)</div><b>${nome}</b><div class="k">${brl(sum(list, x => x.valor))}</div><div class="m">Total deste projeto</div><div style=${{ marginTop: 10 }}><button class="b s" onClick=${() => setPid(id)}>Abrir lista</button></div></div>`;
    return html`<h1>Lista de compras</h1><p class="m">Crie um projeto (por exemplo, Reforma ou Casamento) e coloque dentro dele a lista de compras. Cada projeto soma individualmente.</p>
      <h2 class="sec">Seus projetos</h2><div class="g">${prj.map(p => Pc(p.id, p.nome, of(p.id)))}${loose.length > 0 && Pc("__none", "Itens sem projeto", loose)}</div>
      ${!prj.length && !loose.length && html`<p class="m empty">Nenhum projeto ainda. Crie o primeiro abaixo.</p>`}
      <h2 class="sec">Criar e gerenciar projetos</h2><${Crud} table="shopping_projects" f=${PJF} rows=${prj} d=${d} reload=${reload} onDel=${delP}/>`;
  }
  // ===== Relatórios: análise do mês com foco em guardar dinheiro (somente leitura, não grava nada) =====
  const ESS = /alug|morad|condom|iptu|luz|energ|[áa]gua|g[áa]s\b|internet|telefon|celular|sa[úu]de|plano|farm|rem[ée]dio|escola|facul|mensalidade|financ|seguro|imposto|ipva|pens[ãa]o|combust|transporte|mercado|supermerc/i;
  function Rel({ d, mk, setMk }) {
    const [cut, setCut] = useState("20"), [meta, setMeta] = useState("");
    const mo = ym(addM(today().slice(0, 7) + "-01", mk)), pm = ym(addM(mo + "-01", -1)), nm = ym(addM(mo + "-01", 1)), nmes = m => MESES[+m.slice(5) - 1];
    const c = calc(d, mo), cp = calc(d, pm), cn = calc(d, nm), rec = c.liq + c.inc + c.prev, pct = (v, t) => t > 0 ? 100 * v / t : 0, f0 = x => Math.round(x) + "%";
    const ex = c.pend, fix = ex.filter(t => t.natureza === "Fixo" && !t.group_id), par = ex.filter(t => t.group_id), vr = ex.filter(t => t.natureza !== "Fixo" && !t.group_id);
    const sF = sum(fix, t => t.valor), sP = sum(par, t => t.valor), flex = vr.filter(t => !ESS.test(t.categoria || "")), sFlex = sum(flex, t => t.valor);
    const fc = {}; flex.forEach(t => { const k = t.categoria || "Sem categoria"; fc[k] = (fc[k] || 0) + (+t.valor || 0); });
    const flexCats = Object.entries(fc).sort((a, b) => b[1] - a[1]), topItems = [...flex].sort((a, b) => b.valor - a.valor).slice(0, 5), topFix = [...fix].sort((a, b) => b.valor - a.valor).slice(0, 3);
    const cNow = byCat(d.transactions, mo), cPrev = byCat(d.transactions, pm), semCat = cNow["Sem categoria"] || 0;
    const up = Object.entries(cNow).filter(([k, v]) => cPrev[k] > 0 && v > cPrev[k] * 1.2 && v - cPrev[k] >= 50).sort((a, b) => (b[1] - cPrev[b[0]]) - (a[1] - cPrev[a[0]])).slice(0, 3);
    const topCat = Object.entries(cNow).filter(([k]) => !ESS.test(k)).sort((a, b) => b[1] - a[1])[0], taxa = pct(c.guard, rec), cap = c.guard + Math.max(0, c.free), alvo = rec * 0.2, falta = Math.max(0, alvo - c.guard);
    const parNext = sum(cn.pend.filter(t => t.group_id), t => t.valor), freed = sP - parNext, meses = c.gm > 0 ? c.res / c.gm : 0;
    const cutV = sFlex * (+cut || 0) / 100, metaV = +meta || Math.round(alvo / 10) * 10;
    const N = (lv, t, x) => html`<div class=${"note" + (lv ? " n" + lv : "")} key=${t}><b>${t}</b><div class="m">${x}</div></div>`;
    const al = [];
    if (rec <= 0) al.push(N("y", "Cadastre sua renda", "Preencha seu vínculo e salário em Minha conta para a análise considerar quanto você recebe no mês."));
    if (c.free < 0) al.push(N("r", "O mês fecha no vermelho", "Os gastos superam o que você recebe em " + brl(-c.free) + ". Esse é o ponto mais urgente: reduza gastos flexíveis ou adie compras para o mês seguinte antes de pensar em guardar."));
    if (rec > 0 && pct(sF, rec) > 50) al.push(N("y", "Gastos fixos pesados", "Seus gastos fixos consomem " + f0(pct(sF, rec)) + " da renda do mês (" + brl(sF) + "). Acima de 50% sobra pouco espaço para guardar; vale renegociar contratos e rever assinaturas."));
    if (rec > 0 && pct(sP, rec) > 20) al.push(N(pct(sP, rec) > 30 ? "r" : "y", "Parcelas comprometem a renda", "As parcelas do mês somam " + brl(sP) + " (" + f0(pct(sP, rec)) + " da renda). Evite novas compras parceladas até esse peso cair."));
    if (rec > 0 && pct(c.fat, rec) > 30) al.push(N("y", "Fatura do cartão alta", "Os gastos no cartão somam " + brl(c.fat) + " (" + f0(pct(c.fat, rec)) + " da renda). Lembre que o limite do cartão não é dinheiro seu."));
    if (topCat && c.gm > 0 && pct(topCat[1], c.gm) > 35) al.push(N("y", "Uma categoria domina seus gastos", topCat[0] + " representa " + f0(pct(topCat[1], c.gm)) + " do total (" + brl(topCat[1]) + "). Vale olhar essa categoria com carinho."));
    if (cp.gm > 0 && c.gm > cp.gm * 1.1) al.push(N("y", "Gastos subiram em relação a " + nmes(pm), "Você gasta " + brl(c.gm - cp.gm) + " a mais que no mês anterior (" + f0(pct(c.gm - cp.gm, cp.gm)) + ")."));
    up.forEach(([k, v]) => al.push(N("y", k + " aumentou", "Foram " + brl(v) + " contra " + brl(cPrev[k]) + " em " + nmes(pm) + " (+" + brl(v - cPrev[k]) + ").")));
    if (cn.free < 0) al.push(N("r", "O próximo mês deve fechar negativo", "Em " + nmes(nm) + " a previsão de saldo livre é " + brl(cn.free) + ". Ajuste com antecedência."));
    if (c.prev > 0) al.push(N("y", "Receita extra prevista neste mês", "13º/férias (" + brl(c.prev) + ") entram só neste mês. Não conte com esse valor todos os meses; o ideal é guardar boa parte dele."));
    if (rec > 0 && c.guard <= 0) al.push(N("y", "Nada guardado neste mês", "Nenhum depósito foi feito nas caixinhas em " + nmes(mo) + "."));
    if (semCat > 0) al.push(N("", "Gastos sem categoria", brl(semCat) + " estão sem categoria. Categorizar ajuda a enxergar para onde o dinheiro vai."));
    if (rec > 0 && taxa >= 20 && c.free >= 0) al.push(N("g", "Bom ritmo de poupança", "Você guardou " + f0(taxa) + " da renda do mês. Continue assim!"));
    if (c.free > 0) al.push(N("g", "Há saldo livre disponível", "Ainda sobram " + brl(c.free) + " neste mês. Parte disso pode ir direto para uma caixinha."));
    const st = [];
    if (rec > 0 && taxa < 20) st.push(["Pague-se primeiro", "Assim que o vale ou o salário cair, mova " + brl(alvo) + " (20% da renda) para uma caixinha, antes de gastar. " + (c.guard > 0 ? "Você já guardou " + brl(c.guard) + "; faltam " + brl(falta) + "." : "Neste mês ainda faltam " + brl(falta) + ".") + (c.free >= falta && falta > 0 ? " Seu saldo livre cobre isso." : "")]);
    if (flexCats[0] && flexCats[0][1] > 0) st.push(["Comece cortando em " + flexCats[0][0], "Reduzir 20% dessa categoria libera " + brl(flexCats[0][1] * 0.2) + " por mês, ou " + brl(flexCats[0][1] * 0.2 * 12) + " por ano."]);
    if (sP > 0) st.push(["Segure novas parcelas", "Parcelas são dinheiro já comprometido." + (freed > 0 ? " Em " + nmes(nm) + " cai " + brl(freed) + " de parcelas: mantenha esse valor indo para a caixinha em vez de voltar ao consumo." : "")]);
    if (c.gm > 0 && meses < 6) st.push(["Construa sua reserva de emergência", "Suas caixinhas (" + brl(c.res) + ") cobrem cerca de " + (Math.round(meses * 10) / 10).toString().replace(".", ",") + " mês(es) de gastos. A meta é 6 meses (" + brl(c.gm * 6) + "); faltam " + brl(Math.max(0, c.gm * 6 - c.res)) + "."]);
    if (topFix.length) st.push(["Revise seus gastos fixos", "Os maiores são " + topFix.map(t => t.descricao + " (" + brl(t.valor) + ")").join(", ") + ". Renegociar plano, assinatura ou contrato costuma economizar sem mudar sua rotina."]);
    st.push(["Destine rendas extras", "Qualquer renda extra, 13º ou férias: separe pelo menos metade para a caixinha antes de gastar."]);
    st.push(["Planeje compras na Lista de compras", "Para compras que não são essenciais, coloque na lista e espere 48 horas antes de decidir."]);
    const Mini = (l, v, s, cls) => html`<div class="c" key=${l}><div class="m">${l}</div><div class=${"k " + (cls || "")}>${v}</div><div class="m">${s}</div></div>`;
    const head = c.free < 0 ? ["Seu mês fecha no vermelho", "Priorize equilibrar as contas antes de guardar."] : taxa >= 20 ? ["Ótimo ritmo de poupança", "Você já guarda " + f0(taxa) + " da renda. Mantenha a constância."] : taxa >= 10 ? ["Você está no caminho", "Guardando " + f0(taxa) + " da renda. Um pouco mais e chega nos 20%."] : ["Dá para guardar mais", "Hoje você guarda " + f0(taxa) + " da renda e pode chegar a " + f0(pct(cap, rec)) + " usando o saldo livre."];
    return html`<h1>Relatório mensal</h1><p class="m">Análise do mês focada em guardar dinheiro: o que cortar, onde ter atenção e o que fazer. Valores de renda são estimativas.</p><${MesNav} mk=${mk} setMk=${setMk}/>
      <section class="c hero2"><div class="m">Diagnóstico de ${nmes(mo)}</div><div class="big2">${rec > 0 ? head[0] : "Preencha Minha conta"}</div><div class="m">${rec > 0 ? head[1] : "Sem renda cadastrada a análise fica incompleta."}</div></section>
      <div class="g">${Mini("Entradas do mês", brl(rec), "Salário (est.) + renda extra + previsto", "pos")}${Mini("Gastos do mês", brl(c.gm), rec > 0 ? f0(pct(c.gm, rec)) + " da renda" : "—")}${Mini("Guardado no mês", brl(c.guard), rec > 0 ? f0(taxa) + " da renda · meta 20%" : "—")}${Mini("Saldo livre", brl(c.free), "Pode ir para caixinha", c.free < 0 ? "neg" : "")}${Mini("Pode guardar no total", brl(cap), rec > 0 ? f0(pct(cap, rec)) + " da renda" : "—")}</div>
      <h2 class="sec">O que merece atenção</h2><div class="c">${al.length ? al : html`<p class="m">Nada preocupante neste mês.</p>`}</div>
      <h2 class="sec">O que você pode deixar de gastar</h2>
      <div class="g2"><div class="c"><h2>Gastos flexíveis por categoria</h2><p class="m">Gastos variáveis que costumam ser mais fáceis de reduzir. Contas essenciais (moradia, saúde, mercado etc.), fixos e parcelas ficam de fora.</p>
        ${flexCats.map(([k, v]) => html`<div key=${k}><div class="r" style=${{ border: 0, padding: 0 }}><span>${k}</span><span>${brl(v)}</span></div>${bar(v, flexCats[0][1])}</div>`)}${!flexCats.length && html`<p class="m empty">Sem gastos flexíveis neste mês.</p>`}
        ${flexCats.length > 0 && Row("Total flexível", brl(sFlex))}</div>
        <div class="c"><h2>Maiores gastos flexíveis</h2>${topItems.map(t => html`<div class="r" key=${t.id}><span>${t.descricao}<div class="m">${t.categoria || "Sem categoria"} · ${dt(t.data)}</div></span><b>${brl(t.valor)}</b></div>`)}${!topItems.length && html`<p class="m empty">Nada por aqui.</p>`}
          <div class="m" style=${{ marginTop: 10 }}>Fixos: ${brl(sF)} · Parcelas: ${brl(sP)} · Variáveis: ${brl(sum(vr, t => t.valor))}</div></div></div>
      <div class="c"><h2>Simulação: quanto sobra se eu cortar</h2><div class="form"><label>Reduzir gastos flexíveis em (%)<select value=${cut} onChange=${e => setCut(e.target.value)}>${["10", "20", "30", "50"].map(x => html`<option key=${x} value=${x}>${x}%</option>`)}</select></label>
        <label>Quanto quero guardar por mês (R$)<input type="number" step="any" placeholder=${String(metaV)} value=${meta} onChange=${e => setMeta(e.target.value)}/></label></div>
        ${Row("Economia por mês cortando " + cut + "%", brl(cutV))}${Row("Economia em 12 meses", brl(cutV * 12))}${Row("Guardando " + brl(metaV) + " por mês: em 6 meses", brl(metaV * 6))}${Row("Guardando " + brl(metaV) + " por mês: em 12 meses", brl(metaV * 12))}<p class="m">Simulação apenas informativa, não altera nenhum dado.</p></div>
      <h2 class="sec">O que fazer para melhorar</h2><div class="c">${st.map(([t, x], i) => html`<div class="step" key=${t}><i>${i + 1}</i><div><b>${t}</b><div class="m">${x}</div></div></div>`)}</div>`;
  }
  const PF = [["regime", "Vínculo", ["CLT", "PJ", "Autônomo"]], ["empresa", "Empresa / cliente"], ["admissao", "Admissão ou início", "d"], ["bruto", "Salário bruto / faturamento mensal", "m"], ["saldo_geral", "Saldo geral (informativo: seu dinheiro hoje)", "m"],
    ["pagamento_dividido", "Receber salário dividido?", [["nao", "Não, pagamento único"], ["sim", "Sim: vale + salário"]]], ["vale_dia", "Dia do vale (1º pagamento)", "n"], ["vale_pct", "Vale: % do salário bruto", "n"],
    ["recebimento_dia", "Dia do salário (2º pagamento, com descontos)", "n"], ["vt_pct", "Desconto de VT (%)", "n"], ["vr_pct", "Desconto de VR (%)", "n"], ["va_pct", "Desconto de VA (%)", "n"], ["descontos", "Outros descontos (R$)", "m"], ["dependentes", "Dependentes", "n"],
    ["ferias_inicio", "Início das férias", "d"], ["ferias_fim", "Fim das férias", "d"], ["somar_ferias", "Somar o 1/3 das férias ao saldo livre?", [["sim", "Sim"], ["nao", "Não"]]], ["somar_13", "Somar o 13º ao saldo livre?", [["sim", "Sim"], ["nao", "Não"]]], ["imposto_pct", "Imposto PJ/autônomo (%)", "n"], ["despesas_prof", "Despesas profissionais", "m"], ["reserva_pct", "Reserva financeira (%)", "n"]];
  function Conta({ d, reload, user, go, mk, setMk }) {
    const mo = ym(addM(today().slice(0, 7) + "-01", mk)), incs = inMonth(d.transactions, mo).filter(t => t.tipo === "income").sort((x, y) => x.data < y.data ? 1 : -1);
    const p = d.profiles[0], [v, setV] = useState(p || { regime: "CLT", pagamento_dividido: "nao", vale_pct: 40, somar_13: "sim", somar_ferias: "sim" }), [ok, setOk] = useState(false), s = salario(v), clt = (v.regime || "CLT") === "CLT", dv = v.pagamento_dividido === "sim";
    const vis = { pagamento_dividido: clt, vale_dia: clt && dv, vale_pct: clt && dv, vt_pct: clt, vr_pct: clt, va_pct: clt, descontos: clt, dependentes: clt, somar_ferias: clt, somar_13: clt, imposto_pct: !clt, despesas_prof: !clt, reserva_pct: !clt };
    const save = async e => { e.preventDefault(); const r = clean(PF, v); if (p) await api.update("profiles", p.id, r); else await api.insert("profiles", r); setOk(true); await reload(); if (!p) go("dash"); };
    return html`<h1>Minha conta</h1><p class="m">${user && user.email} · vínculo, salário, férias e 13º · <b>valores estimados</b></p>
      ${!p && html`<div class="c"><b>Bem-vindo(a)!</b> Preencha seu vínculo empregatício para calcular salário líquido, férias e 13º. Depois é só salvar.</div>`}
      <form class="c form" onSubmit=${save}><h2 class="fh">Dados do vínculo e do salário</h2>${PF.filter(x => vis[x[0]] !== false).map(x => html`<${Field} key=${x[0]} f=${x} v=${v} set=${setV} d=${d}/>`)}<button class="b">${p ? "Salvar" : "Salvar e continuar"}</button></form>${ok && html`<p class="m">Salvo.</p>`}
      <h2 class="sec">Renda extra</h2><p class="m">Freelas, bônus, vendas ou qualquer entrada além do salário. Escolha o mês e lance o valor: ele soma ao saldo livre daquele mês.</p><${MesNav} mk=${mk} setMk=${setMk}/>
      <${Crud} key=${"inc" + mo} table="transactions" f=${IF} rows=${incs} d=${d} reload=${reload} defaults=${{ data: mk === 0 ? today() : mo + "-01" }} ins=${{ tipo: "income", status: "paid", recorrencia: "none" }}/>
      <div class="g gw"><div class="c"><h2>Salário (estimativa)</h2>${Row("Bruto / faturamento", brl(v.bruto))}${s.lines.map(([l, x]) => Row(l, "− " + brl(x)))}${Row("Líquido", brl(s.liq))}
        ${s.split && Row("Vale (dia " + (v.vale_dia || "—") + ")", brl(s.vale))}${s.split && Row("Salário (dia " + (v.recebimento_dia || "—") + ")", brl(s.sal))}</div>
      <div class="c"><h2>Férias e 13º (estimativa)</h2>${Row("Período das férias", v.ferias_inicio ? dt(v.ferias_inicio) + " a " + dt(v.ferias_fim) : "Não informado")}${Row("Recebimento das férias", v.ferias_inicio ? dt(addD(v.ferias_inicio, -2)) : "—")}${s.ex.map(([l, x]) => Row(l, brl(x)))}
        <p class="m">O 1/3 das férias e o 13º previstos entram no saldo livre do mês em que são recebidos, se você deixar "Sim" nas opções acima.</p></div>
      <div class="c"><h2>Regras ${rules.vigencia}</h2><p class="m">Tabelas de INSS e IRRF estimadas, editáveis em rules.js. Confirme valores oficiais.</p>${rules.inss.map(([l, x]) => Row("INSS até " + brl(l), (x * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + "%"))}</div></div>`;
  }
  const NAV = [["dash", "Visão Geral", Dash], ["contas", "Cartões", Contas], ["gastos", "Gastos", Gastos], ["parc", "Parcelas", Parc], ["cx", "Caixinhas", Cx], ["orc", "Lista de compras", Lista], ["rel", "Relatórios", Rel], ["conta", "Minha conta", Conta]];
  const IC = { dash: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z", contas: "M2 6h20v12H2zM2 10h20", gastos: "M6 2h12v20l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6", parc: "M12 2l10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5", cx: "M3 7h18v13H3zM3 7l3-4h12l3 4M16 13h2",
    div: "M12 2a10 10 0 100 20 10 10 0 000-20zM12 6v12M9 9h5a2 2 0 010 4h-4a2 2 0 000 4h5", orc: "M3 4h3l2 12h11l2-8H7M10 21a1 1 0 100-2 1 1 0 000 2zM18 21a1 1 0 100-2 1 1 0 000 2z", cal: "M3 5h18v16H3zM3 10h18M8 3v4M16 3v4",
    rel: "M4 20V10M10 20V4M16 20v-8M22 20H2", conta: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0", menu: "M3 6h18M3 12h18M3 18h18", x: "M5 5l14 14M19 5L5 19" };
  const Ic = ({ k }) => html`<svg class="ic" viewBox="0 0 24 24"><path d=${IC[k]}/></svg>`;
  function Login({ auth }) {
    const [m, setM] = useState("up"), [n, setN] = useState(""), [e, setE] = useState(""), [p, setP] = useState(""), [msg, setMsg] = useState(""), [bz, setBz] = useState(false);
    const go = async ev => { ev.preventDefault(); setMsg(""); setBz(true); try { const r = m === "in" ? await auth.signIn(e, p) : await auth.signUp(e, p, n); if (r) setMsg(r); } catch (x) { setMsg(x.message || String(x)); } setBz(false); };
    return html`<div class="auth"><form class="c lg" onSubmit=${go}><div class="brand lb"><i></i>Assistente Financeiro</div>
      <div class="tabs"><button type="button" class=${m === "up" ? "a" : ""} onClick=${() => setM("up")}>Criar conta</button><button type="button" class=${m === "in" ? "a" : ""} onClick=${() => setM("in")}>Entrar</button></div>
      ${m === "up" && html`<input placeholder="Seu nome" value=${n} onChange=${x => setN(x.target.value)} required/>`}
      <input type="email" placeholder="E-mail" value=${e} onChange=${x => setE(x.target.value)} required/><input type="password" placeholder="Senha (mínimo 6 caracteres)" minLength="6" value=${p} onChange=${x => setP(x.target.value)} required/>
      <button class="b" disabled=${bz}>${m === "in" ? "Entrar" : "Criar minha conta"}</button>${msg && html`<p class="m">${msg}</p>`}${auth.note && html`<p class="m">${auth.note}</p>`}</form></div>`;
  }
  function Shell({ user, onSignOut }) {
    const [d, load] = useData(), [pg0, setPg] = useState(null), [open, setOpen] = useState(false), [mk, setMk] = useState(0);
    if (!d) return html`<div class="auth">Carregando…</div>`;
    if (d.err) return html`<div class="auth"><div class="c"><h1>Erro ao carregar</h1><p>${d.err}</p><p class="m">Publique o arquivo firestore.rules no Firebase e confira o .env.</p></div></div>`;
    const pg = pg0 || (d.profiles.length ? "dash" : "conta"), cur = NAV.find(x => x[0] === pg), Page = cur[2], go = k => { setPg(k); setOpen(false); window.scrollTo(0, 0); };
    const item = ([k, l], c) => html`<button key=${k} class=${c + (pg === k ? " a" : "")} aria-current=${pg === k ? "page" : undefined} onClick=${() => go(k)}><${Ic} k=${k}/>${l}</button>`;
    const nome = user.nome || (user.user_metadata && user.user_metadata.nome) || (user.email || "").split("@")[0], ini = (nome || "?")[0].toUpperCase();
    return html`<div class="frame">
      <header class="bar"><div class="who"><span class="av">${ini}</span><div><div class="m">Assistente Financeiro</div><b>Olá, ${nome}</b></div></div>
        <nav class="pills">${NAV.slice(0, -1).map(x => item(x, "pill"))}</nav>
        <div class="hact"><button class=${"pill pa" + (pg === "conta" ? " a" : "")} aria-current=${pg === "conta" ? "page" : undefined} onClick=${() => go("conta")}><${Ic} k="conta"/>Minha conta</button>${onSignOut && html`<button class="pill" onClick=${onSignOut}>Sair</button>`}</div></header>
      <header class="top"><div class="brand"><i></i>Assistente Financeiro</div><button class="menubtn" onClick=${() => setOpen(true)}><${Ic} k="menu"/>${cur[1]}</button></header>
      ${open && html`<div class="ov" onClick=${() => setOpen(false)}></div><nav class="sheet"><div class="sh"><span class="brand"><i></i>Menu</span><button class="xb" onClick=${() => setOpen(false)}><${Ic} k="x"/></button></div>
        <div class="tiles">${NAV.map(x => item(x, "tile"))}</div>${onSignOut && html`<button class="b o sg" onClick=${onSignOut}>Sair</button>`}</nav>`}
      <main class="main">${!d.profiles.length && pg !== "conta" && html`<div class="c">Complete seu cadastro em <b>Minha conta</b> para calcular renda e impostos.</div>`}<${Page} d=${d} reload=${load} user=${user} go=${go} mk=${mk} setMk=${setMk}/></main></div>`;
  }
  return function App({ user, onSignOut, auth }) {
    return user ? html`<${Shell} key=${user.id || user.email} user=${user} onSignOut=${onSignOut}/>` : html`<${Login} auth=${auth}/>`;
  };
}
