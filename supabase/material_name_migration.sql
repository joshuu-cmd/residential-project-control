do $$
begin
  if exists (
    select 1
    from public.materials
    group by lower(btrim(name))
    having count(*) > 1
  ) then
    raise exception 'Duplicate material names already exist. Resolve them in public.materials before applying this migration.';
  end if;
end;
$$;

create unique index if not exists materials_normalized_name_key
  on public.materials (lower(btrim(name)));
