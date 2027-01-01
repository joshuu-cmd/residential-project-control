alter table public.stock_movements add column if not exists counted_quantity numeric;

alter table public.stock_movements drop constraint if exists stock_movements_movement_type_check;
alter table public.stock_movements add constraint stock_movements_movement_type_check
  check (movement_type in ('received', 'used', 'adjustment'));

alter table public.stock_movements drop constraint if exists stock_movements_quantity_check;
alter table public.stock_movements add constraint stock_movements_quantity_check
  check (movement_type = 'adjustment' or quantity > 0);

alter table public.stock_movements drop constraint if exists stock_movements_counted_quantity_check;
alter table public.stock_movements add constraint stock_movements_counted_quantity_check
  check (
    (movement_type = 'adjustment' and counted_quantity is not null and counted_quantity >= 0)
    or (movement_type <> 'adjustment' and counted_quantity is null)
  );
