[README.md](https://github.com/user-attachments/files/35693350/README.md)
# Assistente Financeiro
React + Vite + Supabase. Cada usuário acessa só os próprios dados (RLS).

1. Crie um projeto em supabase.com e rode o arquivo inteiro `supabase/schema.sql` no SQL Editor (serve para banco novo ou já criado: ele só adiciona o que falta).
2. As variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` já estão preenchidas em `.env` (chave publishable, própria para o front-end e protegida pelas regras do banco). Nunca use a chave secret/service_role. O `.env` não vai para o GitHub: ao publicar (Vercel/Netlify), cadastre as mesmas duas variáveis.
3. `npm install && npm run dev`
4. Supabase > Authentication > URL Configuration: coloque a URL do site publicado. Para testar sem e-mail de confirmação, desative "Confirm email".
5. Deploy: GitHub + Vercel/Netlify (build `npm run build`, pasta `dist`, mesmas variáveis).

Impostos: edite `src/rules.js` quando as tabelas de INSS/IRRF mudarem. Todos os valores são estimativas.
Saldos de contas ajustam ao marcar um lançamento como pago; editar ou excluir um lançamento já pago não reverte o saldo.
