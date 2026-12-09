# Assistente Financeiro — contexto do projeto

App web de finanças pessoais, 100% em português do Brasil, feito para a Larissa (uso pessoal, marketing/produção na Uset). Site publicado na Vercel, dados no Firebase.

## Stack
- React 18 + Vite 5, templates `htm` (sem JSX nas telas). Firebase v10 (Auth e-mail/senha + Firestore).
- Toda a interface e regras de cálculo estão em `src/app.js`, na função `createApp(React, html, api, rules)`.
- `src/main.jsx`: login/cadastro (Firebase Auth), monta o app. `src/firebase.js`: config via variáveis `VITE_FIREBASE_*`. `src/firebase-adapter.js`: `api.list/insert/update/remove` sobre Firestore, caminho `users/{uid}/{tabela}/{id}`.
- `src/rules.js`: tabelas de INSS/IRRF 2026 (estimativas, escritas de memória; precisam ser conferidas com valores oficiais).
- `src/style.css`: tema CLARO apenas (lavanda/azul-céu/roxo profundo, fonte Plus Jakarta Sans). Não existe modo escuro e não deve existir.
- **Aplicativo web (PWA, dez/2026):** `public/manifest.webmanifest` (nome "Assistente Financeiro", curto "Finanças"), ícones em `public/` (roxo profundo com "R$" lavanda), `public/sw.js` registrado em `main.jsx` só em produção. O service worker guarda SOMENTE arquivos do próprio site (páginas sempre buscam a versão nova; sem internet abre a última). Nunca intercepta Firebase/Firestore nem dados. Ao mudar o sw.js, troque `CACHE` (af-v1 → af-v2).
- `firestore.rules`: cada usuário só lê/escreve em `users/{seuUid}/**`.
- Tabelas (coleções): profiles, cards, transactions, pockets, pocket_moves, shopping_projects, shopping_items.

## Abas
Visão Geral · Cartões · Gastos · Parcelas · Caixinhas · Lista de compras (com projetos) · Relatórios · Minha conta (vínculo, salário vale/salário, férias, 13º, renda extra).
- **Visual "mais leve" (dez/2026, aprovado pela usuária via artefato https://claude.ai/artifact/KtFjgGQW2tYnZZv7JUvnc6):** no celular (≤820px) barra fixa embaixo com Início · Gastos · Caixinhas · Mais (Mais = Cartões, Parcelas, Lista de compras, Relatórios, Minha conta, Sair; subpáginas têm botão voltar). No computador, menu de pílulas no topo e conteúdo centralizado (max 760px).
- Início: saldo livre em destaque + Entrou/Gastou/Guardou; "Como é calculado?" recolhido; 3 resumos + "Ver mais" (demais valores, faturas, vale/salário, previstos); Dias de pagamento; Onde foi o dinheiro (barras). "Próximos vencimentos" foi retirado do Início a pedido da usuária. O filtro de gastos fica na aba Gastos (etiquetas; categoria/cartão atrás de "Categoria e cartão").
- Listas compactas (componente `Crud`): toque no registro → Editar/Excluir (excluir pede confirmação). Formulários abrem em painel (`Sheet`) pelo botão "+ Novo ..." (FAB); campos secundários em "Mais opções". Selects com até 3 opções viram botões segmentados.
- Relatórios e Minha conta em blocos recolhíveis (`Fold`). Textos explicativos em "Como funciona?" (`Info`).
- Responsivo: abaixo de 430px valores lado a lado viram linhas; nada pode sair da tela nem do quadro.

## Regras de negócio (NÃO quebrar)
- **Saldo livre do mês** = salário líquido (est.) + renda extra do mês + previsto (13º/1/3 de férias, se ligados em Minha conta) − TODOS os gastos do mês − dinheiro guardado nas caixinhas no mês. Só fica negativo se o que se recebe no mês não cobre os gastos.
- Não existe status "pago/a pagar": conta paga e a pagar são iguais para o cálculo.
- Limite de cartão NÃO é dinheiro. Depósito em caixinha NÃO é gasto (mas é descontado do saldo livre).
- **Gasto fixo** (`natureza === "Fixo"`) vale em todos os meses a partir do mês de início, sem recadastrar (`inMonth` expande virtualmente; editar/excluir vale para todos os meses). Parcelas (`group_id`) são uma linha por mês.
- Dá para ver/planejar/editar o mês seguinte (navegação de mês `MesNav`, `mk`).
- 13º: 1ª parcela em 30/11, 2ª em 20/12. 1/3 de férias entra 2 dias antes do início das férias. Toggles `somar_13` / `somar_ferias`.
- Salário pode ser dividido em vale + salário; cada gasto escolhe "pagar com" vale ou salário.
- Renda extra é lançada em **Minha conta**.
- Relatórios é SOMENTE análise/ajuda para guardar dinheiro (diagnóstico, atenção, onde cortar, simulação, plano). Não grava nada.

## Preferências da usuária
- Responder e escrever textos da interface em PT-BR, linguagem simples.
- Nunca remover dados ou funcionalidades ao mexer na apresentação; alterar só o que foi pedido.
- Na dúvida, perguntar ANTES de produzir.
- Entregar sempre arquivo(s) finalizado(s) e atualizar o site publicado.
- Foco em celular: botões grandes, sem rolagem lateral.

## Publicação
- **Firebase Hosting (novo, dez/2026):** GitHub Actions `.github/workflows/firebase-hosting.yml` (raiz do repositório) publica a cada push na `main` em https://controle-financeiro-5b6cb.web.app (também `controle-financeiro-5b6cb.firebaseapp.com`). Usa `firebase.json` (pasta `dist`, rewrite para `index.html`) e `.firebaserc`. Segredos no GitHub: `FIREBASE_SERVICE_ACCOUNT` + as quatro `VITE_FIREBASE_*`. Sem o segredo da conta de serviço, o workflow só avisa e não publica. A Vercel continua ligada em paralelo até a usuária confirmar o Firebase; depois ela desliga no painel da Vercel.
- Repositório GitHub: `nunex-lari/Assistente-Financeiro` (branch `main`). ATENÇÃO: o app está dentro da subpasta `assistente-financeiro/` do repositório (a Vercel já está configurada assim). Não mova a estrutura sem ajustar o Root Directory na Vercel.
- Vercel: projeto `assistente-financeiro`, deploy automático a cada push na `main`. Framework Preset: Vite. URL: https://assistente-financeiro-taupe-rho.vercel.app
- Variáveis na Vercel (Production, tipo Config): `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`. Valores no `.env` local (não versionar; `.env.example` mostra o formato). A chave web do Firebase é pública por design; a proteção é a `firestore.rules`.
- Firebase: projeto `controle-financeiro-5b6cb`. Auth por e-mail/senha ligado; domínio `assistente-financeiro-taupe-rho.vercel.app` autorizado; regras do Firestore publicadas.
- Variáveis antigas do Supabase (`SUPABASE_*`, `POSTGRES_*`, `NEXT_PUBLIC_SUPABASE_*`) ainda existem na Vercel e não são usadas (podem ser apagadas). O Supabase foi totalmente removido do código.
- Rodar local: `npm install`, `npm run dev`. Build: `npm run build`.

## Artefato de pré-visualização (claude.ai)
Existe um artefato "Assistente Financeiro" (https://claude.ai/artifact/5932Dm3weR79XMR9rqAkJb) com uma CÓPIA do código de `app.js`/`style.css` e um adaptador local (sem Firebase) para pré-visualizar. No Claude Code isso não é necessário; o repositório é a fonte da verdade.

## Histórico resumido
Começou com Supabase, migrou para Firebase. Já feitos: visual lavanda/azul, menu mobile, gastos fixos/variáveis separados visualmente, fixos recorrentes, saldo livre com renda extra e caixinhas, lista de compras com projetos, Relatórios como análise, ajustes de layout para celular.

## Pendências / ideias
- Conferir tabelas INSS/IRRF em `src/rules.js` com valores oficiais.
- Testar fluxo real de cadastro/login no site publicado e confirmar a chave de API na Vercel.
- Apagar variáveis do Supabase na Vercel (se a usuária quiser).
- Upload de imagem de capa do artefato (opcional).
