-- Permanently deleting a guest must keep their wishes; the wish stores its own name.
alter table public.guest_wishes drop constraint guest_wishes_guest_id_fkey;
alter table public.guest_wishes add constraint guest_wishes_guest_id_fkey
  foreign key (guest_id) references public.guests(id) on delete set null;
