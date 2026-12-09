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
  const clean = (fields, v) => { const r = {}; fields.forEach(([k, , t]) => { const x = v[k]; r[k] = x === "" || x == null ? null : (t === "m" || t === "n") ? +x : x; }); return r; };

  const Ic = ({ k }) => html`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d=${IC[k]}/></svg>`;
  const nomeMes = mo => MESES[+mo.slice(5) - 1];
  const MesNav = ({ mk, setMk }) => { const m = ym(addM(today().slice(0, 7) + "-01", mk));
    return html`<div class="mes"><button type="button" class="mb" aria-label="Mês anterior" onClick=${() => setMk(mk - 1)}>‹</button>
      <div class="mt"><b>${nomeMes(m)} de ${m.slice(0, 4)}</b>${mk !== 0 && html`<button type="button" class="link sm" onClick=${() => setMk(0)}>${mk === 1 ? "Mês seguinte" : mk > 1 ? "Planejamento" : "Mês passado"} · voltar ao mês atual</button>`}</div>
      <button type="button" class="mb" aria-label="Próximo mês" onClick=${() => setMk(mk + 1)}>›</button></div>`; };
  // Linha simples: rótulo (com detalhe opcional) à esquerda, valor à direita
  const Row = (l, v, s, cls) => html`<div class=${"row" + (cls ? " " + cls : "")}><div class="rt"><div>${l}</div>${s && html`<small>${s}</small>`}</div><div class="v">${v}</div></div>`;
  const Info = ({ children, t = "Como funciona?" }) => html`<details class="how"><summary>${t}</summary><div class="m">${children}</div></details>`;
  const Fold = ({ t, open, n, children }) => html`<details class="fold" open=${!!open}><summary><span>${t}</span>${n != null && html`<span class="cnt">${n}</span>`}</summary><div class="fb">${children}</div></details>`;
  const Sec = ({ t, children }) => html`<div class="sec"><h2>${t}</h2>${children}</div>`;
  const HBars = ({ parts }) => { const mx = Math.max(1, ...parts.map(x => x[1]));
    return html`<div class="list">${parts.map(([n, v]) => html`<div class="row col" key=${n}><div class="rl"><span>${n}</span><b>${brl(v)}</b></div>${bar(v, mx)}</div>`)}</div>`; };

  function Field({ f: [k, l, t], v, set, d }) {
    const id = "f_" + k;
    if (isSel(t)) {
      const o = opts(d, t);
      if (Array.isArray(t) && o.length <= 3) return html`<div class="fl"><span class="lb">${l}</span><div class="seg" role="group" aria-label=${l}>${o.map(([a, b]) => { const on = String(v[k] ?? "") === String(a);
        return html`<button type="button" key=${a} class=${on ? "a" : ""} aria-pressed=${on} onClick=${() => set({ ...v, [k]: a })}>${b}</button>`; })}</div></div>`;
      return html`<label class="fl" htmlFor=${id}><span class="lb">${l}</span><select id=${id} value=${v[k] ?? ""} onChange=${e => set({ ...v, [k]: e.target.value })}><option value="">—</option>${o.map(([a, b]) => html`<option key=${a} value=${a}>${b}</option>`)}</select></label>`;
    }
    return html`<label class="fl" htmlFor=${id}><span class="lb">${l}</span><input id=${id} type=${t === "d" ? "date" : t === "m" || t === "n" ? "number" : "text"} inputMode=${t === "m" ? "decimal" : t === "n" ? "numeric" : undefined} step="any" value=${v[k] ?? ""} onChange=${e => set({ ...v, [k]: e.target.value })}/></label>`;
  }
  function Sheet({ title, onClose, children }) {
    useEffect(() => { const k = e => e.key === "Escape" && onClose(); document.addEventListener("keydown", k); document.body.classList.add("lock"); return () => { document.removeEventListener("keydown", k); document.body.classList.remove("lock"); }; }, []);
    return html`<div class="ov" onClick=${e => e.target === e.currentTarget && onClose()}><div class="sheet" role="dialog" aria-modal="true" aria-label=${title}><div class="grab"></div>
      <div class="shh"><h3>${title}</h3><button type="button" class="xb" aria-label="Fechar" onClick=${onClose}><${Ic} k="x"/></button></div>${children}</div></div>`;
  }
  const Form = ({ f, v, set, d, adv = [], onSubmit, busy, label, onCancel, extra }) => { const main = f.filter(x => !adv.includes(x[0])), more = f.filter(x => adv.includes(x[0]));
    return html`<form class="fm" onSubmit=${onSubmit}>${main.map(x => html`<${Field} key=${x[0]} f=${x} v=${v} set=${set} d=${d}/>`)}
      ${more.length > 0 && html`<details class="more" open=${more.some(x => v[x[0]] != null && v[x[0]] !== "" && x[0] !== "fonte")}><summary>Mais opções: ${more.map(x => x[1].toLowerCase()).join(", ")}</summary><div class="fm">${more.map(x => html`<${Field} key=${x[0]} f=${x} v=${v} set=${set} d=${d}/>`)}</div></details>`}
      ${extra}<button class="b wide" disabled=${busy}>${label}</button>${onCancel && html`<button type="button" class="b o wide" onClick=${onCancel}>Cancelar</button>`}</form>`; };

  // Lista compacta + formulário em painel. Toque no registro para Editar/Excluir.
  function Crud({ table, f, rows, d, reload, defaults = {}, ins, after, onEdit, onDel, grp, ra, add = "+ Adicionar", fab, adv, render, title, empty, sub }) {
    const [v, setV] = useState(defaults), [eid, setE] = useState(null), [form, setForm] = useState(false), [sel, setSel] = useState(null), [cd, setCd] = useState(null), [busy, setBusy] = useState(false);
    const show = (t, x) => t === "m" ? brl(x) : t === "d" ? dt(x) : isSel(t) ? (opts(d, t).find(o => o[0] === x) || [0, x ?? "—"])[1] : (x ?? "—");
    const close = () => { setForm(false); setE(null); setV(defaults); };
    const save = async e => {
      e.preventDefault(); if (busy) return; setBusy(true);
      try { const r = clean(f, v);
        if (eid) { await api.update(table, eid, r); if (onEdit) await onEdit(rows.find(x => x.id === eid), r); } else { const [n] = await api.insert(table, ins ? { ...r, ...ins } : r); if (after) await after(n); }
        close(); setSel(null); await reload();
      } finally { setBusy(false); }
    };
    const del = async id => { if (cd !== id) return setCd(id); if (onDel) await onDel(rows.find(x => x.id === id)); await api.remove(table, id); setCd(null); setSel(null); reload(); };
    const vk = f.find(x => x[2] === "m"), tk = f[0], sk = f.filter(x => x !== tk && x !== vk && (!sub || sub.includes(x[0])));
    const line = r => render ? render(r) : html`<div class="rt"><div class="n">${r[tk[0]] || "—"}</div>${(() => { const s = sk.map(([k, , t]) => r[k] == null || r[k] === "" ? null : show(t, r[k])).filter(x => x && x !== "—").join(" · "); return s && html`<small>${s}</small>`; })()}</div>${vk && html`<div class="v">${brl(r[vk[0]])}</div>`}`;
    const item = r => html`<div class="it" key=${r.id}><button type="button" class=${"row tap" + (sel === r.id ? " on" : "")} aria-expanded=${sel === r.id} onClick=${() => { setSel(sel === r.id ? null : r.id); setCd(null); }}>${line(r)}</button>
      ${sel === r.id && html`<div class="acts">${ra && ra(r)}<button type="button" class="b o" onClick=${() => { setV(r._src || r); setE(r.id); setForm(true); }}>Editar</button><button type="button" class=${"b o" + (cd === r.id ? " dg" : "")} onClick=${() => del(r.id)}>${cd === r.id ? "Confirmar exclusão" : "Excluir"}</button></div>`}</div>`;
    const list = l => l.length ? html`<div class="list">${l.map(item)}</div>` : html`<p class="m empty">${empty || "Nada por aqui ainda."}</p>`;
    const openNew = () => { setV(defaults); setE(null); setForm(true); };
    return html`<div class="crud">${title && html`<${Sec} t=${title}>${!fab && html`<button type="button" class="link" onClick=${openNew}>${add}</button>`}<//>`}
      ${grp ? grp.map(([key, label, test]) => { const l = rows.filter(test); return l.length ? html`<div key=${key}><div class="grp">${label}${vk ? " · " + brl(sum(l, x => x[vk[0]])) : ""}</div>${list(l)}</div>` : null; }) : list(rows)}
      ${grp && !rows.length && html`<p class="m empty">${empty || "Nada por aqui ainda."}</p>`}
      ${!title && !fab && html`<button type="button" class="b o wide" onClick=${openNew}>${add}</button>`}
      ${fab && html`<button type="button" class="b fab" onClick=${openNew}>${add}</button>`}
      ${form && html`<${Sheet} title=${eid ? "Editar" : add.replace(/^\+\s*/, "")} onClose=${close}><${Form} f=${f} v=${v} set=${setV} d=${d} adv=${adv} onSubmit=${save} busy=${busy} label=${eid ? "Salvar alterações" : "Salvar"} onCancel=${close}/><//>`}</div>`;
  }

  // ===== Páginas =====
  function Dash({ d, mk, setMk, go }) {
    const mo = ym(addM(today().slice(0, 7) + "-01", mk)), c = calc(d, mo), p = d.profiles[0], s = c.s, [more, setMore] = useState(false);
    const by = f => sum(c.pend.filter(t => (t.fonte || "salario") === f), t => t.valor), dia = x => "Dia " + (x || "—");
    const pd = !s ? [] : s.split ? [[dia(p.vale_dia) + " · Vale", s.vale, by("vale")], [dia(p.recebimento_dia) + " · Salário", s.sal, by("salario")]] : [[dia(p.recebimento_dia) + " · Salário", s.liq, by("salario") + by("vale")]];
    const pb = x => sum(c.pend.filter(t => x(t)), t => t.valor);
    const cg = Object.entries(byCat(d.transactions, mo)).sort((x, y) => y[1] - x[1]), rest = sum(cg.slice(4), x => x[1]), parts = [...cg.slice(0, 4), ...(rest > 0 ? [["Outros", rest]] : [])];
    return html`<${MesNav} mk=${mk} setMk=${setMk}/>
      <section class="hero"><div class="lbl">Saldo livre de ${nomeMes(mo).toLowerCase()}</div><div class=${"big" + (c.free < 0 ? " neg" : "")}>${brl(c.free)}</div>
        <div class="flow"><div><span>Entrou</span><b>${brl(c.liq + c.inc + c.prev)}</b></div><div><span>Gastou</span><b>${brl(c.gm)}</b></div><div><span>Guardou</span><b>${brl(c.guard)}</b></div></div>
        <${Info} t="Como é calculado?">Vale + salário (est.) + renda extra + previsto (13º e 1/3 de férias) − todos os gastos do mês − dinheiro guardado nas caixinhas no mês. Só fica negativo se o que você recebe no mês não cobrir os gastos. Renda, férias e 13º são estimativas.
          <div class="list flat">${Row("Renda líquida (est.)", brl(c.liq), p ? "Calculada em Minha conta" : "Cadastre em Minha conta")}${Row("Renda extra", brl(c.inc))}${Row("Previsto no mês", brl(c.prev))}${Row("Gastos do mês", "− " + brl(c.gm))}${Row("Guardado nas caixinhas no mês", "− " + brl(c.guard))}${Row(html`<b>Saldo livre</b>`, brl(c.free))}</div><//></section>
      <${Sec} t="Resumo do mês"><button type="button" class="link" aria-expanded=${more} onClick=${() => setMore(!more)}>${more ? "Ver menos" : "Ver mais"}</button><//>
      <div class="trio"><div class="mini"><span>Gastos do mês</span><b>${brl(c.spent)}</b></div><div class="mini"><span>Guardado</span><b>${brl(c.res)}</b></div><div class="mini"><span>No cartão</span><b>${brl(c.fat)}</b></div></div>
      ${more && html`<div class="list mt8">${Row("Saldo geral", brl(c.bank), "Informado em Minha conta")}${Row("Total nas caixinhas", brl(c.res), "Guardado até hoje")}${Row("Guardado no mês", brl(c.guard), "Depósitos − retiradas, descontado do saldo livre")}
        ${Row("Gastos fora do cartão", brl(c.bills), "Descontados do saldo livre")}${Row("Gastos no cartão", brl(c.fat), "Limite do cartão não é saldo")}${d.cards.map(x => Row("Fatura " + x.nome, brl(pb(t => t.card_id === x.id))))}
        ${Row("Renda líquida (est.)", brl(c.liq))}${s && s.split && Row("Vale (dia " + (p.vale_dia || "—") + ")", brl(s.vale))}${s && s.split && Row("Salário (dia " + (p.recebimento_dia || "—") + ")", brl(s.sal))}
        ${c.pv.map(e => Row(e[0], brl(e[1]), "Previsto para " + dt(e[2]) + " · já somado ao saldo livre"))}</div>`}
      <${Sec} t="Dias de pagamento"/>
      ${!s ? html`<p class="m empty">Cadastre o vínculo em <button type="button" class="link" onClick=${() => go("conta")}>Minha conta</button>.</p>` : html`<div class="list">${pd.map(([l, rec, pag]) => Row(l, html`<span class=${rec - pag < 0 ? "neg" : "pos"}>${rec - pag < 0 ? "falta " + brl(pag - rec) : "sobra " + brl(rec - pag)}</span>`, "Recebe " + brl(rec) + " · paga " + brl(pag)))}</div>`}
      <${Sec} t="Onde foi o dinheiro"/>
      ${parts.length ? html`<${HBars} parts=${parts}/>` : html`<p class="m empty">Sem gastos neste mês.</p>`}`;
  }
  const CF = [["nome", "Cartão"], ["limite", "Limite", "m"], ["fechamento", "Dia de fechamento", "n"], ["vencimento", "Dia de vencimento", "n"]];
  function Contas({ d, reload }) {
    const mo = today().slice(0, 7), fat = c => sum(inMonth(d.transactions, mo).filter(t => t.card_id === c.id), t => t.valor);
    return html`<${Info}>A fatura é a soma dos gastos do mês atual em cada cartão. O limite do cartão não é dinheiro seu. Se excluir um cartão, os gastos ligados a ele ficam sem cartão (nada é apagado).<//>
      <${Crud} table="cards" f=${CF} rows=${d.cards} d=${d} reload=${reload} add="+ Novo cartão" fab empty="Nenhum cartão cadastrado."
        render=${c => { const f = fat(c); return html`<div class="rt"><div class="rl"><span class="n">${c.nome}</span><b>${brl(f)}</b></div>${bar(f, c.limite)}<small>Fatura do mês · fecha dia ${c.fechamento || "—"} · vence dia ${c.vencimento || "—"} · limite ${brl(c.limite)} (não é saldo)</small></div>`; }}/>`;
  }
  const FO = d => { const s = d.profiles[0] && (d.profiles[0].regime || "CLT") === "CLT" && d.profiles[0].pagamento_dividido === "sim"; return ["fonte", "Pagar com", s ? [["vale", "Vale (1º pagamento)"], ["salario", "Salário (2º pagamento)"]] : [["salario", "Salário"]]]; };
  const GF = d => [["descricao", "Descrição"], ["valor", "Valor", "m"], ["natureza", "Natureza", ["Fixo", "Variável"]], ["categoria", "Categoria"], ["data", "Data", "d"], ["card_id", "Cartão", "@cards"], FO(d)];
  const IF = [["descricao", "Descrição da renda extra"], ["valor", "Valor", "m"], ["data", "Data", "d"]];
  function Gastos({ d, reload, mk, setMk, go }) {
    const mo = ym(addM(today().slice(0, 7) + "-01", mk)), all = inMonth(d.transactions, mo).filter(t => t.tipo === "expense"), [fl, setFl] = useState({}), [mf, setMf] = useState(false);
    const nm = (l, id) => (l.find(x => x.id === id) || {}).nome, split = d.profiles[0] && d.profiles[0].pagamento_dividido === "sim";
    const val = { nat: t => t.group_id ? "Parcela" : t.natureza === "Fixo" ? "Fixo" : "Variável", fonte: t => t.fonte || "salario", cat: t => t.categoria || null, cd: t => t.card_id || null };
    const cats = [...new Set(all.map(t => t.categoria).filter(Boolean))];
    const G = [["nat", [["Fixo", "Fixos"], ["Variável", "Variáveis"], ["Parcela", "Parcelas"]]], ["fonte", split || all.some(t => t.fonte === "vale") ? [["vale", "Vale"], ["salario", "Salário"]] : []], ["cat", cats.map(x => [x, x])], ["cd", d.cards.map(x => [x.id, x.nome])]];
    const tog = (g, v) => { const x = fl[g] || []; setFl({ ...fl, [g]: x.includes(v) ? x.filter(y => y !== v) : [...x, v] }); }, on = Object.values(fl).some(x => x.length);
    const L = all.filter(t => Object.entries(fl).every(([g, a]) => !a.length || a.includes(val[g](t)))).sort((x, y) => x.data < y.data ? 1 : -1), rows = L.filter(t => !t.group_id), parc = L.filter(t => t.group_id);
    const sub = t => [dt(t.data).slice(0, 5), t.categoria, nm(d.cards, t.card_id), split ? (t.fonte === "vale" ? "Vale" : "Salário") : null].filter(Boolean).join(" · ");
    const GRP = [["fixo", "Fixos · todo mês", t => t.natureza === "Fixo"], ["var", "Variáveis", t => t.natureza !== "Fixo"]];
    return html`<${MesNav} mk=${mk} setMk=${setMk}/>
      <section class="hero sm"><div class="lbl">Total gasto em ${nomeMes(mo).toLowerCase()}</div><div class="big s">${brl(sum(L, t => t.valor))}</div><div class="m">${on ? L.length + " gasto(s) com o filtro escolhido" : rows.length + " gasto(s) fixos e variáveis + " + parc.length + " parcela(s)"}</div></section>
      <div class="chips" role="group" aria-label="Filtrar gastos"><button type="button" class=${"chip" + (on ? "" : " a")} aria-pressed=${!on} onClick=${() => setFl({})}>Todos</button>
        ${G.filter(([g]) => mf || ["nat", "fonte"].includes(g) || (fl[g] || []).length).map(([g, o]) => o.map(([v, n]) => { const a = (fl[g] || []).includes(v); return html`<button type="button" key=${g + v} class=${"chip" + (a ? " a" : "")} aria-pressed=${a} onClick=${() => tog(g, v)}>${n}</button>`; }))}
        ${(cats.length > 0 || d.cards.length > 0) && html`<button type="button" class="chip ghost" aria-expanded=${mf} onClick=${() => setMf(!mf)}>${mf ? "Menos filtros" : "Categoria e cartão"}</button>`}</div>
      <${Info}>Todo gasto é descontado do saldo livre do mês dele, sem diferença entre conta paga e a pagar. Gastos fixos valem em todos os meses a partir do mês em que foram cadastrados: editar ou excluir um gasto fixo vale para todos os meses. Toque nos filtros para combinar vários; o total soma sozinho.<//>
      <${Crud} key=${mo} grp=${GRP} table="transactions" f=${GF(d)} rows=${rows} d=${d} reload=${reload} add="+ Novo gasto" fab adv=${["categoria", "card_id", "fonte"]} empty=${on ? "Nenhum gasto com esses filtros." : "Nenhum gasto neste mês."}
        defaults=${{ natureza: "Variável", data: mk === 0 ? today() : mo + "-01", fonte: "salario" }} ins=${{ tipo: "expense", status: "pending", recorrencia: "none" }}
        render=${t => html`<div class="rt"><div class="n">${t.descricao || "—"}</div><small>${sub(t)}</small></div><div class="v">${brl(t.valor)}</div>`}/>
      ${parc.length > 0 && html`<div class="grp">Parcelas · ${brl(sum(parc, t => t.valor))}</div><div class="list">${parc.map(t => Row(html`<span class="n">${t.descricao}</span>`, brl(t.valor), sub(t)))}</div>
        <p class="m">Parcelas são criadas e excluídas em <button type="button" class="link" onClick=${() => go("parc")}>Parcelas</button>.</p>`}`;
  }
  const PP = d => [["descricao", "Compra"], ["total", "Valor total", "m"], ["n", "Parcelas", "n"], ["data", "1ª parcela", "d"], ["categoria", "Categoria"], ["card_id", "Cartão", "@cards"], FO(d)];
  function Parc({ d, reload }) {
    const ini = { data: today(), n: 2, fonte: "salario" }, [v, setV] = useState(ini), [form, setForm] = useState(false), [busy, setBusy] = useState(false), [sel, setSel] = useState(null), [cd, setCd] = useState(null);
    const par = d.transactions.filter(t => t.group_id), gs = {}; par.forEach(t => (gs[t.group_id] = gs[t.group_id] || []).push(t));
    const G = Object.values(gs).map(a => a.sort((x, y) => x.parcela_no - y.parcela_no));
    const add = async e => {
      e.preventDefault(); const n = Math.floor(+v.n), tot = +v.total; if (!n || !tot || !v.descricao || busy) return; setBusy(true);
      try { const gid = crypto.randomUUID(), pv = Math.round(tot / n * 100) / 100;
        await api.insert("transactions", [...Array(n)].map((_, i) => ({ descricao: `${v.descricao} (${i + 1}/${n})`, valor: pv, tipo: "expense", natureza: "Variável", categoria: v.categoria || null, data: addM(v.data, i), status: "pending", recorrencia: "none", card_id: v.card_id || null, fonte: v.fonte || "salario", group_id: gid, parcela_no: i + 1, parcela_total: n })));
        setV(ini); setForm(false); await reload(); } finally { setBusy(false); }
    };
    const delG = async a => { if (cd !== a[0].group_id) return setCd(a[0].group_id); for (const t of a) await api.remove("transactions", t.id); setCd(null); setSel(null); reload(); };
    const mo = today().slice(0, 7), fut = [...Array(12)].map((_, i) => { const m = ym(addM(mo + "-01", i)); return [m, sum(par.filter(t => ym(t.data) === m), t => t.valor)]; }), mx = Math.max(1, ...fut.map(x => x[1]));
    return html`<section class="hero sm"><div class="lbl">Total das parcelas a partir deste mês</div><div class="big s">${brl(sum(par.filter(t => ym(t.data) >= mo), t => t.valor))}</div><div class="m">${G.length} compra(s) parcelada(s)</div></section>
      <${Info}>As parcelas são geradas sozinhas, uma por mês, e cada uma é descontada do saldo livre do mês dela.<//>
      ${G.length ? html`<div class="list">${G.map(a => { const id = a[0].group_id, passed = a.filter(t => ym(t.data) <= mo).length;
        return html`<div class="it" key=${id}><button type="button" class=${"row tap" + (sel === id ? " on" : "")} aria-expanded=${sel === id} onClick=${() => { setSel(sel === id ? null : id); setCd(null); }}><div class="rt"><div class="rl"><span class="n">${a[0].descricao.replace(/ \(\d+\/\d+\)$/, "")}</span><b>${a.length}x ${brl(a[0].valor)}</b></div>${bar(passed, a.length)}<small>${passed} de ${a.length} até este mês · total ${brl(sum(a, t => t.valor))}</small></div></button>
          ${sel === id && html`<div class="acts"><button type="button" class=${"b o" + (cd === id ? " dg" : "")} onClick=${() => delG(a)}>${cd === id ? "Confirmar exclusão da compra" : "Excluir compra"}</button></div>`}</div>`; })}</div>` : html`<p class="m empty">Nenhuma compra parcelada.</p>`}
      <${Fold} t="Comprometimento futuro (12 meses)"><div class="bars">${fut.map(([m, x]) => html`<div key=${m}><i style=${{ height: 140 * x / mx + "px" }}></i><div class="m">${nomeMes(m).slice(0, 3)}<br/>${m.slice(2, 4)}</div><div>${Math.round(x)}</div></div>`)}</div><//>
      <button type="button" class="b fab" onClick=${() => setForm(true)}>+ Nova compra</button>
      ${form && html`<${Sheet} title="Nova compra parcelada" onClose=${() => setForm(false)}><${Form} f=${PP(d)} v=${v} set=${setV} d=${d} adv=${["categoria", "card_id", "fonte"]} onSubmit=${add} busy=${busy} label="Gerar parcelas" onCancel=${() => setForm(false)}/><//>`}`;
  }
  const PK = [["nome", "Caixinha"], ["meta", "Meta", "m"], ["saldo", "Saldo", "m"], ["prazo", "Prazo", "d"]];
  function Cx({ d, reload }) {
    const [m, setM] = useState(null), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
    const mv = async e => {
      e.preventDefault(); const p = d.pockets.find(x => x.id === m.p), val = +m.valor, s = m.s; setErr("");
      if (!p || !val || val <= 0) return setErr("Informe um valor.");
      if (s < 0 && val > p.saldo) return setErr("Valor maior que o saldo da caixinha (" + brl(p.saldo) + ").");
      setBusy(true);
      try { await api.insert("pocket_moves", { pocket_id: p.id, valor: s * val, data: today() }); await api.update("pockets", p.id, { saldo: +p.saldo + s * val }); setM(null); await reload(); } finally { setBusy(false); }
    };
    const pk = d.pockets.find(x => m && x.id === m.p);
    return html`<section class="hero sm"><div class="lbl">Total guardado</div><div class="big s">${brl(sum(d.pockets, x => x.saldo))}</div><div class="m">${d.pockets.length} caixinha(s)</div></section>
      <${Info}>Depósitos e retiradas não contam como gasto, mas o que você guarda no mês sai do saldo livre daquele mês. Toque numa caixinha para depositar, retirar, editar ou excluir.<//>
      <${Crud} table="pockets" f=${PK} rows=${d.pockets} d=${d} reload=${reload} add="+ Nova caixinha" fab empty="Nenhuma caixinha ainda."
        ra=${p => html`<button type="button" class="b" onClick=${() => { setErr(""); setM({ p: p.id, s: 1, valor: "" }); }}>Depositar</button><button type="button" class="b o" onClick=${() => { setErr(""); setM({ p: p.id, s: -1, valor: "" }); }}>Retirar</button>`}
        render=${p => html`<div class="rt"><div class="rl"><span class="n">${p.nome}</span><b>${brl(p.saldo)}</b></div>${bar(p.saldo, p.meta)}<small>${+p.meta ? Math.round(100 * p.saldo / p.meta) + "% da meta de " + brl(p.meta) : "Sem meta"}${p.prazo ? " · até " + dt(p.prazo) : ""}</small></div>`}/>
      <${Fold} t="Movimentações" n=${d.pocket_moves.length}>${d.pocket_moves.length ? html`<div class="list flat">${d.pocket_moves.slice(-8).reverse().map(x => Row((d.pockets.find(p => p.id === x.pocket_id) || {}).nome || "—", (x.valor > 0 ? "+ " : "− ") + brl(Math.abs(x.valor)), dt(x.data)))}</div>` : html`<p class="m">Sem movimentações.</p>`}<//>
      ${m && pk && html`<${Sheet} title=${(m.s > 0 ? "Depositar em " : "Retirar de ") + pk.nome} onClose=${() => setM(null)}><form class="fm" onSubmit=${mv}><p class="m">Saldo atual: ${brl(pk.saldo)}</p>
        <label class="fl" htmlFor="f_mv"><span class="lb">Valor</span><input id="f_mv" type="number" inputMode="decimal" step="any" value=${m.valor} onChange=${e => setM({ ...m, valor: e.target.value })} autoFocus/></label>
        ${err && html`<p class="m neg" role="alert">${err}</p>`}<button class="b wide" disabled=${busy}>${m.s > 0 ? "Depositar" : "Retirar"}</button><button type="button" class="b o wide" onClick=${() => setM(null)}>Cancelar</button></form><//>`}`;
  }
  const LF = [["nome", "Item"], ["finalidade", "Para o que vai ser"], ["valor", "Valor", "m"]];
  const PJF = [["nome", "Nome do projeto"]];
  function Lista({ d, reload }) {
    const [pid, setPid] = useState(null), its = d.shopping_items, prj = d.shopping_projects;
    const of = id => its.filter(x => id === "__none" ? !x.projeto_id : x.projeto_id === id), loose = of("__none");
    const delP = async p => { if (p) for (const x of of(p.id)) await api.remove("shopping_items", x.id); };
    if (pid) {
      const p = prj.find(x => x.id === pid), rows = of(pid), g = {}, name = pid === "__none" ? "Itens sem projeto" : (p && p.nome) || "Projeto";
      rows.forEach(x => { const q = x.finalidade || "Sem finalidade"; g[q] = (g[q] || 0) + (+x.valor || 0); });
      return html`<button type="button" class="link back" onClick=${() => setPid(null)}>‹ Voltar aos projetos</button>
        <section class="hero sm"><div class="lbl">${name}</div><div class="big s">${brl(sum(rows, x => x.valor))}</div><div class="m">${rows.length} item(ns) · total que vou gastar neste projeto</div></section>
        <${Crud} key=${pid} table="shopping_items" f=${LF} rows=${rows} d=${d} reload=${reload} ins=${pid === "__none" ? undefined : { projeto_id: pid }} add="+ Novo item" fab empty="Nenhum item neste projeto."/>
        ${Object.keys(g).length > 1 && html`<${Fold} t="Total por finalidade"><${HBars} parts=${Object.entries(g).sort((a, b) => b[1] - a[1])}/><//>`}`;
    }
    return html`<${Info}>Crie um projeto (por exemplo, Reforma ou Casamento) e coloque dentro dele a lista de compras. Cada projeto soma sozinho. Toque num projeto para abrir a lista, editar ou excluir.<//>
      <${Crud} table="shopping_projects" f=${PJF} rows=${prj} d=${d} reload=${reload} onDel=${delP} add="+ Novo projeto" fab empty="Nenhum projeto ainda."
        ra=${p => html`<button type="button" class="b" onClick=${() => setPid(p.id)}>Abrir lista</button>`}
        render=${p => { const l = of(p.id); return html`<div class="rt"><div class="n">${p.nome}</div><small>${l.length} item(ns)</small></div><div class="v">${brl(sum(l, x => x.valor))}</div>`; }}/>
      ${loose.length > 0 && html`<div class="list mt8"><button type="button" class="row tap" onClick=${() => setPid("__none")}><div class="rt"><div class="n">Itens sem projeto</div><small>${loose.length} item(ns)</small></div><div class="v">${brl(sum(loose, x => x.valor))}</div></button></div>`}`;
  }
  // ===== Relatórios: análise do mês com foco em guardar dinheiro (somente leitura, não grava nada) =====
  const ESS = /alug|morad|condom|iptu|luz|energ|[áa]gua|g[áa]s\b|internet|telefon|celular|sa[úu]de|plano|farm|rem[ée]dio|escola|facul|mensalidade|financ|seguro|imposto|ipva|pens[ãa]o|combust|transporte|mercado|supermerc/i;
  function Rel({ d, mk, setMk }) {
    const [cut, setCut] = useState("20"), [meta, setMeta] = useState(""), [all, setAll] = useState(false);
    const mo = ym(addM(today().slice(0, 7) + "-01", mk)), pm = ym(addM(mo + "-01", -1)), nm = ym(addM(mo + "-01", 1)), nmes = nomeMes;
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
    const head = c.free < 0 ? ["Seu mês fecha no vermelho", "Priorize equilibrar as contas antes de guardar."] : taxa >= 20 ? ["Ótimo ritmo de poupança", "Você já guarda " + f0(taxa) + " da renda. Mantenha a constância."] : taxa >= 10 ? ["Você está no caminho", "Guardando " + f0(taxa) + " da renda. Um pouco mais e chega nos 20%."] : ["Dá para guardar mais", "Hoje você guarda " + f0(taxa) + " da renda e pode chegar a " + f0(pct(cap, rec)) + " usando o saldo livre."];
    return html`<${MesNav} mk=${mk} setMk=${setMk}/>
      <section class="hero lav"><div class="lbl">Diagnóstico de ${nmes(mo).toLowerCase()}</div><div class="ttl">${rec > 0 ? head[0] : "Preencha Minha conta"}</div><div class="m">${rec > 0 ? head[1] : "Sem renda cadastrada a análise fica incompleta."}</div></section>
      <${Info}>Análise do mês focada em guardar dinheiro: onde ter atenção, o que cortar e o que fazer. Só mostra informações, não grava nada. Valores de renda são estimativas.<//>
      <${Sec} t="O que merece atenção">${al.length > 3 && html`<button type="button" class="link" aria-expanded=${all} onClick=${() => setAll(!all)}>${all ? "Ver menos" : "Ver todos (" + al.length + ")"}</button>`}<//>
      ${al.length ? (all ? al : al.slice(0, 3)) : html`<p class="m empty">Nada preocupante neste mês.</p>`}
      <${Fold} t="Números do mês"><div class="list flat">${Row("Entradas do mês", html`<span class="pos">${brl(rec)}</span>`, "Salário (est.) + renda extra + previsto")}${Row("Gastos do mês", brl(c.gm), rec > 0 ? f0(pct(c.gm, rec)) + " da renda" : null)}${Row("Guardado no mês", brl(c.guard), rec > 0 ? f0(taxa) + " da renda · meta 20%" : null)}${Row("Saldo livre", html`<span class=${c.free < 0 ? "neg" : ""}>${brl(c.free)}</span>`, "Pode ir para caixinha")}${Row("Pode guardar no total", brl(cap), rec > 0 ? f0(pct(cap, rec)) + " da renda" : null)}</div><//>
      <${Fold} t="Onde dá para cortar"><p class="m">Gastos variáveis que costumam ser mais fáceis de reduzir. Contas essenciais (moradia, saúde, mercado etc.), fixos e parcelas ficam de fora.</p>
        ${flexCats.length ? html`<${HBars} parts=${flexCats}/>${Row(html`<b>Total flexível</b>`, brl(sFlex))}` : html`<p class="m empty">Sem gastos flexíveis neste mês.</p>`}
        <h3 class="h3">Maiores gastos flexíveis</h3>${topItems.length ? html`<div class="list flat">${topItems.map(t => Row(t.descricao, brl(t.valor), (t.categoria || "Sem categoria") + " · " + dt(t.data)))}</div>` : html`<p class="m">Nada por aqui.</p>`}
        <p class="m">Fixos: ${brl(sF)} · Parcelas: ${brl(sP)} · Variáveis: ${brl(sum(vr, t => t.valor))}</p><//>
      <${Fold} t="Simulação: quanto sobra se eu cortar"><div class="fm"><label class="fl" htmlFor="f_cut"><span class="lb">Reduzir gastos flexíveis em</span><select id="f_cut" value=${cut} onChange=${e => setCut(e.target.value)}>${["10", "20", "30", "50"].map(x => html`<option key=${x} value=${x}>${x}%</option>`)}</select></label>
        <label class="fl" htmlFor="f_meta"><span class="lb">Quanto quero guardar por mês (R$)</span><input id="f_meta" type="number" inputMode="decimal" step="any" placeholder=${String(metaV)} value=${meta} onChange=${e => setMeta(e.target.value)}/></label></div>
        <div class="list flat">${Row("Economia por mês cortando " + cut + "%", brl(cutV))}${Row("Economia em 12 meses", brl(cutV * 12))}${Row("Guardando " + brl(metaV) + " por mês: em 6 meses", brl(metaV * 6))}${Row("Guardando " + brl(metaV) + " por mês: em 12 meses", brl(metaV * 12))}</div><p class="m">Simulação apenas informativa, não altera nenhum dado.</p><//>
      <${Fold} t="O que fazer para melhorar">${st.map(([t, x], i) => html`<div class="step" key=${t}><i>${i + 1}</i><div><b>${t}</b><div class="m">${x}</div></div></div>`)}<//>`;
  }
  const PF = [["regime", "Vínculo", ["CLT", "PJ", "Autônomo"]], ["empresa", "Empresa / cliente"], ["admissao", "Admissão ou início", "d"], ["bruto", "Salário bruto / faturamento mensal", "m"], ["saldo_geral", "Saldo geral (informativo: seu dinheiro hoje)", "m"],
    ["pagamento_dividido", "Receber salário dividido?", [["nao", "Não, pagamento único"], ["sim", "Sim: vale + salário"]]], ["vale_dia", "Dia do vale (1º pagamento)", "n"], ["vale_pct", "Vale: % do salário bruto", "n"],
    ["recebimento_dia", "Dia do salário (2º pagamento, com descontos)", "n"], ["vt_pct", "Desconto de VT (%)", "n"], ["vr_pct", "Desconto de VR (%)", "n"], ["va_pct", "Desconto de VA (%)", "n"], ["descontos", "Outros descontos (R$)", "m"], ["dependentes", "Dependentes", "n"],
    ["ferias_inicio", "Início das férias", "d"], ["ferias_fim", "Fim das férias", "d"], ["somar_ferias", "Somar o 1/3 das férias ao saldo livre?", [["sim", "Sim"], ["nao", "Não"]]], ["somar_13", "Somar o 13º ao saldo livre?", [["sim", "Sim"], ["nao", "Não"]]], ["imposto_pct", "Imposto PJ/autônomo (%)", "n"], ["despesas_prof", "Despesas profissionais", "m"], ["reserva_pct", "Reserva financeira (%)", "n"]];
  const PG = [["Vínculo e salário", ["regime", "empresa", "admissao", "bruto", "saldo_geral"]], ["Pagamento e descontos", ["pagamento_dividido", "vale_dia", "vale_pct", "recebimento_dia", "vt_pct", "vr_pct", "va_pct", "descontos", "dependentes", "imposto_pct", "despesas_prof", "reserva_pct"]], ["Férias e 13º", ["ferias_inicio", "ferias_fim", "somar_ferias", "somar_13"]]];
  function Conta({ d, reload, user, go, mk, setMk }) {
    const mo = ym(addM(today().slice(0, 7) + "-01", mk)), incs = inMonth(d.transactions, mo).filter(t => t.tipo === "income").sort((x, y) => x.data < y.data ? 1 : -1);
    const p = d.profiles[0], [v, setV] = useState(p || { regime: "CLT", pagamento_dividido: "nao", vale_pct: 40, somar_13: "sim", somar_ferias: "sim" }), [ok, setOk] = useState(false), [busy, setBusy] = useState(false), s = salario(v), clt = (v.regime || "CLT") === "CLT", dv = v.pagamento_dividido === "sim";
    const vis = { pagamento_dividido: clt, vale_dia: clt && dv, vale_pct: clt && dv, vt_pct: clt, vr_pct: clt, va_pct: clt, descontos: clt, dependentes: clt, somar_ferias: clt, somar_13: clt, imposto_pct: !clt, despesas_prof: !clt, reserva_pct: !clt };
    const save = async e => { e.preventDefault(); if (busy) return; setBusy(true); try { const r = clean(PF, v); if (p) await api.update("profiles", p.id, r); else await api.insert("profiles", r); setOk(true); await reload(); if (!p) go("dash"); } finally { setBusy(false); } };
    const set = x => { setV(x); setOk(false); };
    return html`<section class="hero"><div class="lbl">Salário líquido (estimativa)</div><div class="big s">${brl(s.liq)}</div>
        ${s.split ? html`<div class="flow f2"><div><span>Vale · dia ${v.vale_dia || "—"}</span><b>${brl(s.vale)}</b></div><div><span>Salário · dia ${v.recebimento_dia || "—"}</span><b>${brl(s.sal)}</b></div></div>` : html`<div class="m">${user && user.email}</div>`}</section>
      ${!p && html`<div class="note"><b>Bem-vindo(a)!</b><div class="m">Preencha seu vínculo para calcular salário líquido, férias e 13º. Depois é só salvar.</div></div>`}
      <form class="cform" onSubmit=${save}>${PG.map(([t, ks], i) => { const fs = ks.map(k => PF.find(x => x[0] === k)).filter(x => vis[x[0]] !== false);
          return html`<${Fold} key=${t} t=${t} open=${!p && i === 0}><div class="fm">${fs.map(x => html`<${Field} key=${x[0]} f=${x} v=${v} set=${set} d=${d}/>`)}</div><//>`; })}
        <button class="b wide" disabled=${busy}>${p ? "Salvar dados" : "Salvar e continuar"}</button>${ok && html`<p class="m ok" role="status">Salvo.</p>`}</form>
      <${Fold} t="Cálculo do salário (estimativa)"><div class="list flat">${Row("Bruto / faturamento", brl(v.bruto))}${s.lines.map(([l, x]) => Row(l, "− " + brl(x)))}${Row(html`<b>Líquido</b>`, brl(s.liq))}
        ${s.split && Row("Vale (dia " + (v.vale_dia || "—") + ")", brl(s.vale))}${s.split && Row("Salário (dia " + (v.recebimento_dia || "—") + ")", brl(s.sal))}</div><//>
      <${Fold} t="Férias e 13º (estimativa)"><div class="list flat">${Row("Período das férias", v.ferias_inicio ? dt(v.ferias_inicio) + " a " + dt(v.ferias_fim) : "Não informado")}${Row("Recebimento das férias", v.ferias_inicio ? dt(addD(v.ferias_inicio, -2)) : "—")}${s.ex.map(([l, x]) => Row(l, brl(x)))}</div>
        <p class="m">O 1/3 das férias e o 13º previstos entram no saldo livre do mês em que são recebidos, se você deixar "Sim" nas opções acima.</p><//>
      <${Fold} t="Renda extra" n=${incs.length}><p class="m">Freelas, bônus, vendas ou qualquer entrada além do salário. Escolha o mês e lance o valor: ele soma ao saldo livre daquele mês.</p><${MesNav} mk=${mk} setMk=${setMk}/>
        <${Crud} key=${"inc" + mo} table="transactions" f=${IF} rows=${incs} d=${d} reload=${reload} add="+ Nova renda extra" empty="Nenhuma renda extra neste mês." defaults=${{ data: mk === 0 ? today() : mo + "-01" }} ins=${{ tipo: "income", status: "paid", recorrencia: "none" }}/><//>
      <${Fold} t=${"Regras de impostos " + rules.vigencia}><p class="m">Tabelas de INSS e IRRF estimadas, editáveis em rules.js. Confirme valores oficiais.</p><div class="list flat">${rules.inss.map(([l, x]) => Row("INSS até " + brl(l), (x * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + "%"))}</div><//>`;
  }
  function Mais({ d, user, go, onSignOut }) {
    const it = (k, n, s) => html`<button type="button" class="row tap" key=${k} onClick=${() => go(k)}><div class="rt"><div class="n">${n}</div></div><div class="v mu">${s} ›</div></button>`;
    return html`<div class="list menu">${it("contas", "Cartões", d.cards.length + " cartão(ões)")}${it("parc", "Parcelas", new Set(d.transactions.filter(t => t.group_id).map(t => t.group_id)).size + " compra(s)")}${it("orc", "Lista de compras", d.shopping_projects.length + " projeto(s)")}${it("rel", "Relatórios", "Análise do mês")}${it("conta", "Minha conta", "Salário, férias, 13º")}</div>
      <p class="m center">${user && user.email}</p>${onSignOut && html`<button type="button" class="b o wide" onClick=${onSignOut}>Sair</button>`}`;
  }
  const NAV = [["dash", "Visão Geral", Dash], ["contas", "Cartões", Contas], ["gastos", "Gastos", Gastos], ["parc", "Parcelas", Parc], ["cx", "Caixinhas", Cx], ["orc", "Lista de compras", Lista], ["rel", "Relatórios", Rel], ["conta", "Minha conta", Conta], ["mais", "Mais", Mais]];
  const BOT = [["dash", "Início"], ["gastos", "Gastos"], ["cx", "Caixinhas"], ["mais", "Mais"]], SUB = ["contas", "parc", "orc", "rel", "conta"];
  const IC = { dash: "M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6h-6v6H4a1 1 0 01-1-1z", contas: "M2 6h20v12H2zM2 10h20", gastos: "M6 2h12v20l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6", parc: "M12 2l10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5", cx: "M3 7h18v13H3zM3 7l3-4h12l3 4M16 13h2",
    orc: "M3 4h3l2 12h11l2-8H7M10 21a1 1 0 100-2 1 1 0 000 2zM18 21a1 1 0 100-2 1 1 0 000 2z", rel: "M4 20V10M10 20V4M16 20v-8M22 20H2", conta: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0", mais: "M5 12h.01M12 12h.01M19 12h.01", x: "M5 5l14 14M19 5L5 19" };
  function Login({ auth }) {
    const [m, setM] = useState("up"), [n, setN] = useState(""), [e, setE] = useState(""), [p, setP] = useState(""), [msg, setMsg] = useState(""), [bz, setBz] = useState(false);
    const go = async ev => { ev.preventDefault(); setMsg(""); setBz(true); try { const r = m === "in" ? await auth.signIn(e, p) : await auth.signUp(e, p, n); if (r) setMsg(r); } catch (x) { setMsg(x.message || String(x)); } setBz(false); };
    return html`<div class="auth"><form class="c lg" onSubmit=${go}><div class="brand lb"><i></i>Assistente Financeiro</div>
      <div class="tabs"><button type="button" class=${m === "up" ? "a" : ""} onClick=${() => setM("up")}>Criar conta</button><button type="button" class=${m === "in" ? "a" : ""} onClick=${() => setM("in")}>Entrar</button></div>
      ${m === "up" && html`<input placeholder="Seu nome" aria-label="Seu nome" autocomplete="name" value=${n} onChange=${x => setN(x.target.value)} required/>`}
      <input type="email" placeholder="E-mail" aria-label="E-mail" autocomplete="email" value=${e} onChange=${x => setE(x.target.value)} required/><input type="password" placeholder="Senha (mínimo 6 caracteres)" aria-label="Senha" autocomplete=${m === "in" ? "current-password" : "new-password"} minLength="6" value=${p} onChange=${x => setP(x.target.value)} required/>
      <button class="b" disabled=${bz}>${m === "in" ? "Entrar" : "Criar minha conta"}</button>${msg && html`<p class="m">${msg}</p>`}${auth.note && html`<p class="m">${auth.note}</p>`}</form></div>`;
  }
  function Shell({ user, onSignOut }) {
    const [d, load] = useData(), [pg0, setPg] = useState(null), [mk, setMk] = useState(0);
    if (!d) return html`<div class="auth">Carregando…</div>`;
    if (d.err) return html`<div class="auth"><div class="c"><h1>Erro ao carregar</h1><p>${d.err}</p><p class="m">Publique o arquivo firestore.rules no Firebase e confira o .env.</p></div></div>`;
    const pg = pg0 || (d.profiles.length ? "dash" : "conta"), cur = NAV.find(x => x[0] === pg), Page = cur[2], go = k => { setPg(k); window.scrollTo(0, 0); };
    const nome = user.nome || (user.user_metadata && user.user_metadata.nome) || (user.email || "").split("@")[0], ini = (nome || "?")[0].toUpperCase(), sub = SUB.includes(pg);
    const pill = ([k, l]) => html`<button key=${k} class=${"pill" + (pg === k ? " a" : "")} aria-current=${pg === k ? "page" : undefined} onClick=${() => go(k)}>${l}</button>`;
    return html`<div class="frame">
      <header class="bar"><div class="who"><span class="av">${ini}</span><div><div class="m">Assistente Financeiro</div><b>Olá, ${nome}</b></div></div>
        <nav class="pills" aria-label="Menu">${NAV.filter(x => !["conta", "mais"].includes(x[0])).map(pill)}</nav>
        <div class="hact"><button class=${"pill pa" + (pg === "conta" ? " a" : "")} aria-current=${pg === "conta" ? "page" : undefined} onClick=${() => go("conta")}><${Ic} k="conta"/>Minha conta</button>${onSignOut && html`<button class="pill" onClick=${onSignOut}>Sair</button>`}</div></header>
      <header class="top">${sub && html`<button type="button" class="back2" aria-label="Voltar" onClick=${() => go("mais")}>‹</button>`}<h1>${pg === "dash" ? "Olá, " + nome : cur[1]}</h1></header>
      <main class="main"><h1 class="pt">${cur[1]}</h1>${!d.profiles.length && pg !== "conta" && html`<div class="note"><div class="m">Complete seu cadastro em <button type="button" class="link" onClick=${() => go("conta")}>Minha conta</button> para calcular renda e impostos.</div></div>`}
        <${Page} key=${pg} d=${d} reload=${load} user=${user} go=${go} mk=${mk} setMk=${setMk} onSignOut=${onSignOut}/></main>
      <nav class="bnav" aria-label="Menu principal">${BOT.map(([k, l]) => { const a = pg === k || (k === "mais" && sub); return html`<button key=${k} class=${a ? "a" : ""} aria-current=${a ? "page" : undefined} onClick=${() => go(k)}><${Ic} k=${k}/><span>${l}</span></button>`; })}</nav></div>`;
  }
  return function App({ user, onSignOut, auth }) {
    return user ? html`<${Shell} key=${user.id || user.email} user=${user} onSignOut=${onSignOut}/>` : html`<${Login} auth=${auth}/>`;
  };
}
