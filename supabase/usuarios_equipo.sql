-- =========================================================
-- B²GC BROKERS — USUARIOS DEL EQUIPO (modo real, desde cero)
--
-- Crea dos empresas ya aprobadas para que el equipo pruebe una
-- operación completa con datos reales en Supabase, sin pasar por
-- el entorno de pruebas (demo):
--
--   bancolombia@usuario.com      → Bancolombia (prueba)   (entidad vendedora · banco)
--   lorena.medina@tolumar.com    → Tolumar (prueba)       (casa de cobranza · compradora)
--   admin@usuario.com            → B²GC Brokers           (administración)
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
select u.id, 'vendedor', 'banco', 'Bancolombia (prueba)', '900.111.222-3', 'Representante Bancolombia',
       'Bogotá', lower(u.email), '3001112233', 'aprobada', 'Cuenta del equipo para probar el cierre', now()
  from auth.users u
 where lower(u.email) = 'bancolombia@usuario.com'
on conflict (owner) do update set status = 'aprobada', role = 'vendedor', entity_type = 'banco', reviewed_at = now();

insert into public.companies (owner, role, entity_type, name, nit, contact_name, city, email, phone, status, review_note, reviewed_at)
select u.id, 'comprador', 'casa_cobranza', 'Tolumar (prueba)', '901.333.444-5', 'Lorena Medina',
       'Medellín', lower(u.email), '3104445566', 'aprobada', 'Cuenta del equipo para probar el cierre', now()
  from auth.users u
 where lower(u.email) = 'lorena.medina@tolumar.com'
on conflict (owner) do update set status = 'aprobada', role = 'comprador', entity_type = 'casa_cobranza', reviewed_at = now();

-- Administración de B²GC Brokers (no tiene empresa: entra directo al panel de administración)
insert into public.admins (user_id)
select u.id from auth.users u where lower(u.email) = 'admin@usuario.com'
on conflict do nothing;

select 'admin' as tipo, u.email from public.admins a join auth.users u on u.id = a.user_id;

-- Revisión: deben salir las dos empresas en estado "aprobada"
select c.name, c.role, c.email, c.status
  from public.companies c
 where c.email in ('bancolombia@usuario.com', 'lorena.medina@tolumar.com');
