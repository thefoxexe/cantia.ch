-- Structured client address (street / postal code / locality). Clients
-- asked for a clear split between the street and the NPA; it also lets the
-- QR-bill debtor use address type "S". `address` stays as the composed
-- one-line text ("Rue du Lac 12, 1000 Lausanne"), which devis/factures copy
-- as their snapshot and which Bexio sync and the PDFs already read.
alter table public.clients
  add column if not exists street text,
  add column if not exists postal_code text,
  add column if not exists locality text;

-- Splits a Swiss address written as "<street>, <NPA> <locality>",
-- "<street>\n<NPA> <locality>" or "<street> <NPA> <locality>" (optional
-- "CH-" prefix). Returns {street, npa, locality}, or null when the text does
-- not follow that pattern.
create or replace function public.split_swiss_address(addr text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    regexp_match(btrim(addr), '^(.*?)\s*[,\n]\s*(?:CH-)?(\d{4})\s+(.+)$'),
    regexp_match(btrim(addr), '^(.*\S)\s+(?:CH-)?(\d{4})\s+([^0-9,\n]+)$')
  )
$$;

-- Writers that only know the one-line address (Bexio sync, imports, the
-- voice assistant) keep the structured fields in step: when `address`
-- changes and the structured fields were not part of the same write, they
-- are re-derived from it. The client form writes all four together, so it
-- is left alone.
create or replace function public.clients_sync_structured_address()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  parts text[];
begin
  if tg_op = 'INSERT' then
    if new.street is not null or new.postal_code is not null or new.locality is not null or new.address is null then
      return new;
    end if;
  elsif new.address is not distinct from old.address
     or new.street is distinct from old.street
     or new.postal_code is distinct from old.postal_code
     or new.locality is distinct from old.locality then
    return new;
  end if;
  parts := public.split_swiss_address(new.address);
  new.street := nullif(btrim(parts[1]), '');
  new.postal_code := parts[2];
  new.locality := nullif(btrim(parts[3]), '');
  return new;
end;
$$;

drop trigger if exists clients_sync_structured_address on public.clients;
create trigger clients_sync_structured_address
  before insert or update of address, street, postal_code, locality on public.clients
  for each row execute function public.clients_sync_structured_address();

-- Backfill existing clients. Addresses that do not split stay in `address`
-- only; the client form then shows the old text in the street field so
-- nothing is lost on the next save.
update public.clients c
set street = nullif(btrim(p.m[1]), ''),
    postal_code = p.m[2],
    locality = nullif(btrim(p.m[3]), '')
from (
  select id, public.split_swiss_address(address) as m
  from public.clients
  where address is not null and street is null and postal_code is null and locality is null
) p
where c.id = p.id and p.m is not null;
