-- Assistente Financeiro: rode o arquivo INTEIRO no Supabase > SQL Editor.
-- Itens antigos (tabelas debts e accounts, coluna transactions.account_id) deixam de ser usados; se existirem no seu banco, podem ficar lá.
-- Serve para banco novo ou já criado (só adiciona o que falta; não apaga dados).
create extension if not exists pgcrypto;
create table if not exists public.profiles(id uuid primary key default gen_random_uuid(), user_id uuid not null unique default auth.uid() references auth.users on delete cascade, created_at timestamptz default now(),
  regime text default 'CLT' check (regime in ('CLT','PJ','Autônomo')), empresa text, admissao date, recebimento_dia int, bruto numeric(14,2) default 0, descontos numeric(14,2) default 0,
  dependentes int default 0, imposto_pct numeric default 0, despesas_prof numeric(14,2) default 0, reserva_pct numeric default 0);
alter table public.profiles add column if not exists saldo_geral numeric(14,2) default 0, add column if not exists ferias_inicio date, add column if not exists ferias_fim date,
  add column if not exists pagamento_dividido text default 'nao' check (pagamento_dividido in ('sim','nao')), add column if not exists vale_dia int, add column if not exists vale_pct numeric default 40,
  add column if not exists vt_pct numeric default 0, add column if not exists vr_pct numeric default 0, add column if not exists va_pct numeric default 0;
create table if not exists public.cards(id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade, created_at timestamptz default now(),
  nome text not null, limite numeric(14,2) default 0, fechamento int check (fechamento between 1 and 31), vencimento int check (vencimento between 1 and 31));
create table if not exists public.transactions(id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade, created_at timestamptz default now(),
  descricao text not null, valor numeric(14,2) not null, tipo text not null default 'expense' check (tipo in ('expense','income','card_settlement')), natureza text, categoria text,
  data date not null default current_date, status text not null default 'pending' check (status in ('pending','paid')), recorrencia text default 'none' check (recorrencia in ('none','monthly')),
  card_id uuid references public.cards on delete set null, group_id uuid, parcela_no int, parcela_total int);
alter table public.transactions add column if not exists fonte text default 'salario' check (fonte in ('vale','salario'));
alter table public.profiles add column if not exists somar_ferias text default 'sim' check (somar_ferias in ('sim','nao')), add column if not exists somar_13 text default 'sim' check (somar_13 in ('sim','nao'));
alter table public.transactions add column if not exists serie_id uuid;
create table if not exists public.pockets(id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade, created_at timestamptz default now(),
  nome text not null, meta numeric(14,2) default 0, saldo numeric(14,2) default 0, prazo date);
create table if not exists public.pocket_moves(id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade, created_at timestamptz default now(),
  pocket_id uuid references public.pockets on delete cascade, valor numeric(14,2) not null, data date default current_date);
create table if not exists public.shopping_projects(id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade, created_at timestamptz default now(),
  nome text not null);
create table if not exists public.shopping_items(id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade, created_at timestamptz default now(),
  nome text not null, finalidade text, valor numeric(14,2) not null default 0);
alter table public.shopping_items add column if not exists projeto_id uuid references public.shopping_projects on delete cascade;
-- Segurança: cada usuário só enxerga e altera as próprias linhas
grant usage on schema public to authenticated;
do $$ declare t text; begin
  foreach t in array array['profiles','cards','transactions','pockets','pocket_moves','shopping_projects','shopping_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "sel_own" on public.%I', t); execute format('create policy "sel_own" on public.%I for select to authenticated using (user_id = auth.uid())', t);
    execute format('drop policy if exists "ins_own" on public.%I', t); execute format('create policy "ins_own" on public.%I for insert to authenticated with check (user_id = auth.uid())', t);
    execute format('drop policy if exists "upd_own" on public.%I', t); execute format('create policy "upd_own" on public.%I for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('drop policy if exists "del_own" on public.%I', t); execute format('create policy "del_own" on public.%I for delete to authenticated using (user_id = auth.uid())', t);
    execute format('create index if not exists %I on public.%I (user_id)', t || '_user_idx', t);
  end loop; end $$;
