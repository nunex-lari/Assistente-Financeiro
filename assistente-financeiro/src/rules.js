// Regras de impostos (ESTIMATIVA). Atualize aqui quando as tabelas oficiais mudarem.
export const RULES = {
  vigencia: "2026",
  inss: [[1621, 0.075], [2902.84, 0.09], [4354.27, 0.12], [8475.55, 0.14]], // [limite da faixa, alíquota]
  irrf: [[2428.8, 0, 0], [2826.65, 0.075, 182.16], [3751.05, 0.15, 394.16], [4664.68, 0.225, 675.49], [1e12, 0.275, 908.73]], // [limite, alíquota, dedução]
  dep: 189.59, isento: 5000, redutorAte: 7350, redutorA: 978.62, redutorB: 0.133145,
};
