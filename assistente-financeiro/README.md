# Assistente Financeiro
React + Vite + Firebase (Authentication + Firestore). Cada usuário acessa só os próprios dados.

## Configurar o Firebase
1. Em console.firebase.google.com, crie um projeto.
2. **Authentication > Sign-in method:** ative **E-mail/senha**.
3. **Firestore Database > Criar banco de dados** (modo produção).
4. **Firestore > Regras:** cole o conteúdo de `firestore.rules` e clique em **Publicar**.
5. **Configurações do projeto > Seus apps > Web (</>):** registre um app e copie a configuração.
6. Copie `.env.example` para `.env` e preencha `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID` e `VITE_FIREBASE_APP_ID`. Essas chaves do app web são públicas por natureza: quem protege os dados são as regras do Firestore. O `.env` não vai para o GitHub.

## Rodar
`npm install && npm run dev`

## Publicar (GitHub + Vercel)
Cadastre as quatro variáveis `VITE_FIREBASE_*` em Settings > Environment Variables na Vercel e faça o deploy (build `npm run build`, pasta `dist`). Depois, em **Firebase > Authentication > Settings > Authorized domains**, adicione o domínio do site publicado (por exemplo `seu-site.vercel.app`).

Impostos: edite `src/rules.js` quando as tabelas de INSS/IRRF mudarem. Todos os valores são estimativas.
