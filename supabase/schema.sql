-- Task tracker database. One row per task; every rule limits a signed-in person to their own rows.
create table public.tasks (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 40000),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.tasks enable row level security;
revoke all on public.tasks from anon, authenticated;
grant select, insert, update, delete on public.tasks to authenticated;

create policy "Read own tasks" on public.tasks for select to authenticated using ((select auth.uid()) = user_id);
create policy "Add own tasks" on public.tasks for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own tasks" on public.tasks for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own tasks" on public.tasks for delete to authenticated using ((select auth.uid()) = user_id);

-- Keeps updated_at right and stops one account from filling the database
create function public.tasks_before_write() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' and (select count(*) from public.tasks t where t.user_id = new.user_id) >= 5000 then
    raise exception 'task limit reached' using errcode = '54000';
  end if;
  return new;
end $$;
create trigger tasks_before_write before insert or update on public.tasks for each row execute function public.tasks_before_write();
revoke execute on function public.tasks_before_write() from public, anon, authenticated;

-- Changes only the given fields, so edits from two devices don't undo each other
create function public.merge_task(task_id text, patch jsonb) returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if jsonb_typeof(patch) is distinct from 'object' then raise exception 'patch must be an object' using errcode = '22023'; end if;
  update public.tasks set data = data || patch where user_id = (select auth.uid()) and id = task_id;
  return found;
end $$;
revoke execute on function public.merge_task(text, jsonb) from public, anon;
grant execute on function public.merge_task(text, jsonb) to authenticated;

-- Lets a person delete their own account; their tasks go with it
create function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Tells a person's other devices that something changed. No task content is sent, and only they can listen
create function public.tasks_notify() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'changed', 'tasks:' || coalesce(new.user_id, old.user_id)::text, true);
  return null;
end $$;
revoke execute on function public.tasks_notify() from public, anon, authenticated;
create trigger tasks_notify after insert or update or delete on public.tasks for each row execute function public.tasks_notify();
create policy "Hear own task changes" on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast' and (select realtime.topic()) = 'tasks:' || (select auth.uid())::text);
