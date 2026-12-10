-- =========================================================
-- B²GC BROKERS — CIERRE AUTOMÁTICO DE SUBASTAS (servidor)
--
-- Cada minuto revisa las subastas que ya cerraron:
--   · con ofertas válidas: adjudica la mejor y abre la operación de cierre;
--   · sin ofertas: la marca como desierta;
--   · avisa al ganador, a la entidad vendedora, a los demás postores y a
--     B²GC (casas de cobranza aprobadas que no pujaron).
-- Así no depende de que alguien tenga la plataforma abierta.
--
-- Requiere haber ejecutado supabase/schema.sql. Se puede ejecutar varias veces.
-- =========================================================

create or replace function public.auto_close_auctions() returns integer
language plpgsql security definer set search_path = public as $$
declare p public.portfolios; b public.bids; s public.companies; o public.operations; silent text; n integer := 0;
begin
  for p in
    select * from public.portfolios
     where status = 'publicada' and ends_at is not null and ends_at <= now()
       and not exists (select 1 from public.operations x where x.portfolio_id = portfolios.id and x.status <> 'cancelada')
     order by ends_at
     for update skip locked
  loop
    select * into s from public.companies where id = p.seller_company;

    -- Reporte a B²GC: aprobadas que no pujaron
    select string_agg(r.buyer_name, ', ' order by r.buyer_name) into silent
      from public.participations r
     where r.portfolio_id = p.id and r.status = 'aprobada'
       and not exists (select 1 from public.bids x where x.portfolio_id = p.id and x.buyer_company = r.buyer_company);
    if silent is not null then
      insert into public.notifications (to_admin, text, key)
      values (true, 'Subasta ' || p.code || ' cerrada: casas de cobranza aprobadas que no pujaron: ' || silent || '.', 'silent:' || p.code)
      on conflict do nothing;
    end if;

    select * into b from public.bids
     where portfolio_id = p.id and status = 'enviada' and percent >= p.reserve_percent
     order by percent desc, created_at asc limit 1;

    if b.id is null then
      update public.portfolios set status = 'desierta' where id = p.id;
      update public.bids set status = 'no_adjudicada' where portfolio_id = p.id and status = 'enviada';
      insert into public.notifications (to_company, text, link, key)
      values (p.seller_company, 'La subasta de ' || p.code || ' cerró sin ofertas válidas (desierta).', jsonb_build_object('lot', p.code), 'desierta:' || p.code)
      on conflict do nothing;
    else
      insert into public.operations (portfolio_id, bid_id, seller_company, buyer_company, seller_name, buyer_name,
                                     portfolio_code, portfolio_title, percent, nominal, value)
      values (p.id, b.id, p.seller_company, b.buyer_company, s.name, b.buyer_name, p.code, p.title, b.percent, p.nominal,
              round(p.nominal * b.percent / 100, 1))
      returning * into o;
      insert into public.operation_steps (operation_id, step_key, done_by, company_name, reference)
      values (o.id, 'adjudicacion', s.owner, s.name, 'Adjudicación automática al cierre de la subasta');
      update public.bids set status = 'adjudicada' where id = b.id;
      update public.bids set status = 'no_adjudicada' where portfolio_id = p.id and id <> b.id and status = 'enviada';
      update public.portfolios set status = 'adjudicada' where id = p.id;

      insert into public.notifications (to_company, text, link, key) values
        (b.buyer_company, '¡Ganaste la subasta de ' || p.code || ' con ' || trim_scale(b.percent) || '%! Entra a Cierre de operaciones: te toca firmar el contrato de cesión.',
         jsonb_build_object('page', 'cierre', 'op', o.code), 'adj-c:' || p.code),
        (p.seller_company, p.code || ' se adjudicó automáticamente a ' || b.buyer_name || ' por ' || trim_scale(b.percent) || '%. Sigue el cierre (operación ' || o.code || ').',
         jsonb_build_object('page', 'cierre', 'op', o.code), 'adj-v:' || p.code)
      on conflict do nothing;
      insert into public.notifications (to_company, text, link, key)
      select distinct x.buyer_company, 'La subasta de ' || p.code || ' cerró y se adjudicó a otra oferta.', jsonb_build_object('lot', p.code),
             'adj-x:' || p.code || ':' || x.buyer_company
        from public.bids x where x.portfolio_id = p.id and x.buyer_company <> b.buyer_company
      on conflict do nothing;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.auto_close_auctions() from public, anon, authenticated;

-- Tarea programada: cada minuto
create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'b2gc-cierre-subastas';
select cron.schedule('b2gc-cierre-subastas', '* * * * *', 'select public.auto_close_auctions();');

select jobname, schedule, command, active from cron.job where jobname = 'b2gc-cierre-subastas';
