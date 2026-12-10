-- =========================================================
-- B²GC BROKERS — USUARIOS DEL EQUIPO (modo real, desde cero)
--
-- Crea dos empresas ya aprobadas para que el equipo pruebe una
-- operación completa con datos reales en Supabase, sin pasar por
-- el entorno de pruebas (demo):
--
--   banco@equipo.b2gc.co      → Banco Equipo B²GC S.A.        (entidad vendedora)
--   cobranzas@equipo.b2gc.co  → Cobranzas Equipo B²GC S.A.S.  (casa de cobranza)
--
-- ANTES DE EJECUTARLO
-- 1. Ejecuta de nuevo todo supabase/schema.sql (trae el orden nuevo
--    de firmas y las reglas nuevas de la puja). Se puede correr
--    varias veces sin perder datos.
-- 2. En Supabase → Authentication → Users → Add user → Create new user,
--    crea los dos correos de arriba, cada uno con la contraseña que
--    defina el equipo, y marca "Auto Confirm User".
-- 3. Ejecuta este archivo en SQL Editor. Se puede correr varias veces.
-- =========================================================

insert into public.companies (owner, role, entity_type, name, nit, contact_name, city, email, phone, status, review_note, reviewed_at)
select u.id, 'vendedor', 'banco', 'Banco Equipo B²GC S.A.', '900.111.222-3', 'Representante Banco Equipo',
       'Bogotá', lower(u.email), '3001112233', 'aprobada', 'Cuenta del equipo para probar el cierre', now()
  from auth.users u
 where lower(u.email) = 'banco@equipo.b2gc.co'
on conflict (owner) do update set status = 'aprobada', role = 'vendedor', entity_type = 'banco', reviewed_at = now();

insert into public.companies (owner, role, entity_type, name, nit, contact_name, city, email, phone, status, review_note, reviewed_at)
select u.id, 'comprador', 'casa_cobranza', 'Cobranzas Equipo B²GC S.A.S.', '901.333.444-5', 'Representante Cobranzas Equipo',
       'Medellín', lower(u.email), '3104445566', 'aprobada', 'Cuenta del equipo para probar el cierre', now()
  from auth.users u
 where lower(u.email) = 'cobranzas@equipo.b2gc.co'
on conflict (owner) do update set status = 'aprobada', role = 'comprador', entity_type = 'casa_cobranza', reviewed_at = now();

-- Revisión: deben salir las dos empresas en estado "aprobada"
select c.name, c.role, c.email, c.status
  from public.companies c
 where c.email in ('banco@equipo.b2gc.co', 'cobranzas@equipo.b2gc.co');
