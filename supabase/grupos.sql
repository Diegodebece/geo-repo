-- Mundo Click · Grupos con tabla del desafío diario.
-- Pegá todo este archivo en Supabase → SQL Editor → New query → Run. Se puede correr más de una vez.
--
-- Cómo funciona la seguridad: el juego usa solo la clave pública (publishable/anon), así que
-- nadie puede leer ni escribir las tablas directo (RLS activado y sin políticas). Todo pasa por
-- las funciones de abajo, que chequean cada cosa. Cada jugador tiene un id y un "secreto" al azar
-- guardados en su navegador; acá solo se guarda el hash del secreto, así nadie puede cargar
-- resultados a nombre de otro. Los puntos se calculan acá a partir de las pistas usadas.

create table if not exists public.jugadores (
  id uuid primary key,
  secreto_hash text not null,
  nombre text not null,
  creado timestamptz not null default now()
);

create table if not exists public.grupos (
  id bigint generated always as identity primary key,
  codigo text not null unique,
  nombre text not null,
  creado_por uuid not null references public.jugadores (id) on delete cascade,
  creado timestamptz not null default now()
);

create table if not exists public.miembros (
  grupo_id bigint not null references public.grupos (id) on delete cascade,
  jugador_id uuid not null references public.jugadores (id) on delete cascade,
  unido timestamptz not null default now(),
  primary key (grupo_id, jugador_id)
);
create index if not exists miembros_jugador on public.miembros (jugador_id);

-- Un resultado por jugador y por día: cuenta en todos sus grupos. Vale la primera partida.
create table if not exists public.resultados (
  jugador_id uuid not null references public.jugadores (id) on delete cascade,
  fecha date not null,
  puntos int not null,
  detalle smallint[] not null,
  creado timestamptz not null default now(),
  primary key (jugador_id, fecha)
);
create index if not exists resultados_fecha on public.resultados (fecha);

alter table public.jugadores enable row level security;
alter table public.grupos enable row level security;
alter table public.miembros enable row level security;
alter table public.resultados enable row level security;
revoke all on public.jugadores, public.grupos, public.miembros, public.resultados from anon, authenticated;

-- ---------- Ayudantes (no se exponen) ----------

-- Valida al jugador. Si es nuevo lo crea; si ya existe chequea el secreto y actualiza el nombre.
create or replace function public._jugador(p_jugador uuid, p_secreto text, p_nombre text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_hash text;
  v_nombre text := left(btrim(coalesce(p_nombre, '')), 20);
begin
  if p_jugador is null or length(coalesce(p_secreto, '')) < 16 then
    raise exception 'jugador inválido';
  end if;
  v_hash := encode(sha256(convert_to(p_secreto, 'UTF8')), 'hex');
  insert into jugadores (id, secreto_hash, nombre)
  values (p_jugador, v_hash, case when v_nombre = '' then 'Anónimo' else v_nombre end)
  on conflict (id) do nothing;
  if not exists (select 1 from jugadores where id = p_jugador and secreto_hash = v_hash) then
    raise exception 'jugador inválido';
  end if;
  if v_nombre <> '' then
    update jugadores set nombre = v_nombre where id = p_jugador and nombre <> v_nombre;
  end if;
  return p_jugador;
end $$;

create or replace function public._codigo_limpio(p_codigo text)
returns text language sql immutable as $$
  select upper(regexp_replace(coalesce(p_codigo, ''), '[^0-9A-Za-z]', '', 'g'))
$$;

create or replace function public._mis_grupos(p_jugador uuid)
returns json language sql security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object(
           'codigo', g.codigo,
           'nombre', g.nombre,
           'miembros', (select count(*) from miembros x where x.grupo_id = g.id)
         ) order by m.unido), '[]'::json)
  from miembros m join grupos g on g.id = m.grupo_id
  where m.jugador_id = p_jugador
$$;

-- ---------- Funciones públicas (las llama el juego) ----------

create or replace function public.mis_grupos(p_jugador uuid, p_secreto text, p_nombre text default '')
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _jugador(p_jugador, p_secreto, p_nombre);
  return _mis_grupos(p_jugador);
end $$;

create or replace function public.crear_grupo(p_jugador uuid, p_secreto text, p_nombre text, p_grupo text)
returns json language plpgsql security definer set search_path = public as $$
declare
  abc constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_nombre text := left(btrim(coalesce(p_grupo, '')), 30);
  v_codigo text;
  v_id bigint;
begin
  perform _jugador(p_jugador, p_secreto, p_nombre);
  if v_nombre = '' then raise exception 'falta el nombre del grupo'; end if;
  if (select count(*) from grupos where creado_por = p_jugador) >= 20 then
    raise exception 'creaste demasiados grupos';
  end if;
  loop
    select string_agg(substr(abc, 1 + floor(random() * 32)::int, 1), '') into v_codigo
    from generate_series(1, 6);
    begin
      insert into grupos (codigo, nombre, creado_por) values (v_codigo, v_nombre, p_jugador)
      returning id into v_id;
      exit;
    exception when unique_violation then
      -- muy raro: otro grupo ya tiene ese código, probamos otro
    end;
  end loop;
  insert into miembros (grupo_id, jugador_id) values (v_id, p_jugador);
  return json_build_object('codigo', v_codigo, 'nombre', v_nombre, 'grupos', _mis_grupos(p_jugador));
end $$;

create or replace function public.unirse_grupo(p_jugador uuid, p_secreto text, p_nombre text, p_codigo text)
returns json language plpgsql security definer set search_path = public as $$
declare
  g grupos;
begin
  perform _jugador(p_jugador, p_secreto, p_nombre);
  select * into g from grupos where codigo = _codigo_limpio(p_codigo);
  if not found then raise exception 'no existe un grupo con ese código'; end if;
  if not exists (select 1 from miembros where grupo_id = g.id and jugador_id = p_jugador) then
    if (select count(*) from miembros where grupo_id = g.id) >= 100 then
      raise exception 'el grupo está lleno';
    end if;
    if (select count(*) from miembros where jugador_id = p_jugador) >= 30 then
      raise exception 'estás en demasiados grupos';
    end if;
    insert into miembros (grupo_id, jugador_id) values (g.id, p_jugador);
  end if;
  return json_build_object('codigo', g.codigo, 'nombre', g.nombre, 'grupos', _mis_grupos(p_jugador));
end $$;

create or replace function public.salir_grupo(p_jugador uuid, p_secreto text, p_codigo text)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _jugador(p_jugador, p_secreto, '');
  delete from miembros m using grupos g
  where g.id = m.grupo_id and g.codigo = _codigo_limpio(p_codigo) and m.jugador_id = p_jugador;
  -- Si el grupo quedó vacío, se borra.
  delete from grupos g where g.codigo = _codigo_limpio(p_codigo)
    and not exists (select 1 from miembros m where m.grupo_id = g.id);
  return _mis_grupos(p_jugador);
end $$;

-- p_detalle: 10 números, la pista con la que acertó cada país (1..6) o 0 si no lo sacó.
create or replace function public.enviar_resultado(
  p_jugador uuid, p_secreto text, p_nombre text, p_fecha date, p_detalle smallint[])
returns json language plpgsql security definer set search_path = public as $$
declare
  v_puntos int;
  v_nuevo boolean;
begin
  perform _jugador(p_jugador, p_secreto, p_nombre);
  -- La fecha es la local del jugador: puede estar un día antes o después de la del servidor.
  if p_fecha is null or p_fecha < current_date - 2 or p_fecha > current_date + 1 then
    raise exception 'fecha inválida';
  end if;
  if coalesce(array_length(p_detalle, 1), 0) <> 10
     or exists (select 1 from unnest(p_detalle) r where r is null or r < 0 or r > 6) then
    raise exception 'resultado inválido';
  end if;
  select coalesce(sum((array[0, 100, 80, 60, 40, 20, 10])[r + 1]), 0) into v_puntos from unnest(p_detalle) r;
  insert into resultados (jugador_id, fecha, puntos, detalle)
  values (p_jugador, p_fecha, v_puntos, p_detalle)
  on conflict (jugador_id, fecha) do nothing;
  get diagnostics v_nuevo = row_count;
  return json_build_object('puntos', v_puntos, 'nuevo', v_nuevo);
end $$;

-- Tabla de un grupo: el ranking de un día y el acumulado desde que se creó el grupo.
create or replace function public.tabla_grupo(p_jugador uuid, p_secreto text, p_codigo text, p_fecha date)
returns json language plpgsql security definer set search_path = public as $$
declare
  g grupos;
begin
  perform _jugador(p_jugador, p_secreto, '');
  select * into g from grupos where codigo = _codigo_limpio(p_codigo);
  if not found or not exists (select 1 from miembros where grupo_id = g.id and jugador_id = p_jugador) then
    raise exception 'no estás en ese grupo';
  end if;
  return json_build_object(
    'codigo', g.codigo,
    'nombre', g.nombre,
    'fecha', p_fecha,
    'dia', (
      select coalesce(json_agg(json_build_object(
               'nombre', j.nombre, 'yo', j.id = p_jugador,
               'puntos', r.puntos, 'detalle', r.detalle
             ) order by r.puntos desc nulls last, r.creado, j.nombre), '[]'::json)
      from miembros m
      join jugadores j on j.id = m.jugador_id
      left join resultados r on r.jugador_id = m.jugador_id and r.fecha = p_fecha
      where m.grupo_id = g.id
    ),
    'total', (
      select coalesce(json_agg(t order by t.puntos desc, t.dias desc, t.nombre), '[]'::json)
      from (
        select j.nombre, j.id = p_jugador as yo,
               coalesce(sum(r.puntos), 0)::int as puntos,
               count(r.fecha)::int as dias,
               count(*) filter (where r.puntos = (
                 select max(r2.puntos) from resultados r2
                 join miembros m2 on m2.jugador_id = r2.jugador_id and m2.grupo_id = g.id
                 where r2.fecha = r.fecha
               ))::int as ganados
        from miembros m
        join jugadores j on j.id = m.jugador_id
        left join resultados r on r.jugador_id = m.jugador_id and r.fecha >= (g.creado at time zone 'UTC')::date - 1
        where m.grupo_id = g.id
        group by j.id, j.nombre
      ) t
    )
  );
end $$;

-- Solo las funciones públicas se pueden llamar con la clave del juego.
revoke all on function public._jugador(uuid, text, text) from public, anon, authenticated;
revoke all on function public._mis_grupos(uuid) from public, anon, authenticated;
grant execute on function public.mis_grupos(uuid, text, text) to anon, authenticated;
grant execute on function public.crear_grupo(uuid, text, text, text) to anon, authenticated;
grant execute on function public.unirse_grupo(uuid, text, text, text) to anon, authenticated;
grant execute on function public.salir_grupo(uuid, text, text) to anon, authenticated;
grant execute on function public.enviar_resultado(uuid, text, text, date, smallint[]) to anon, authenticated;
grant execute on function public.tabla_grupo(uuid, text, text, date) to anon, authenticated;
