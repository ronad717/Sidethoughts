-- User-submitted daily prompt suggestions with moderator/creator approval.
create table if not exists public.daily_prompt_suggestions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  username text,
  content text not null check (char_length(btrim(content)) between 3 and 250),
  status text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  prompt_index integer unique,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.accounts(id)
);

alter table public.daily_prompt_suggestions enable row level security;
revoke all on public.daily_prompt_suggestions from public, anon, authenticated;
grant select, insert, update, delete on public.daily_prompt_suggestions to service_role;

create or replace function public.submit_daily_prompt_suggestion(_caller_code text, _content text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  caller public.accounts;
  clean_content text := btrim(coalesce(_content, ''));
  suggestion_id uuid;
begin
  caller := public._caller(_caller_code);
  if char_length(clean_content) < 3 or char_length(clean_content) > 250 then
    raise exception 'Suggestion must be between 3 and 250 characters';
  end if;
  if (select count(*) from public.daily_prompt_suggestions s
      where s.account_id = caller.id and s.status = 'pending') >= 5 then
    raise exception 'You already have 5 pending suggestions';
  end if;
  insert into public.daily_prompt_suggestions(account_id, username, content)
  values (caller.id, caller.username, clean_content)
  returning id into suggestion_id;
  return suggestion_id;
end
$function$;

create or replace function public.list_approved_daily_prompts(_caller_code text)
returns table(prompt_index integer, content text)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  caller public.accounts;
begin
  caller := public._caller(_caller_code);
  return query
    select s.prompt_index, s.content
    from public.daily_prompt_suggestions s
    where s.status = 'approved' and s.prompt_index is not null
    order by s.prompt_index;
end
$function$;

create or replace function public.list_daily_prompt_suggestions(_caller_code text)
returns table(id uuid, username text, content text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  caller public.accounts;
begin
  caller := public._caller(_caller_code);
  if not (caller.is_creator or caller.is_moderator) then
    raise exception 'Not authorized';
  end if;
  return query
    select s.id, s.username, s.content, s.created_at
    from public.daily_prompt_suggestions s
    where s.status = 'pending'
    order by s.created_at asc;
end
$function$;

create or replace function public.review_daily_prompt_suggestion(
  _caller_code text,
  _suggestion_id uuid,
  _decision text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  caller public.accounts;
  suggestion public.daily_prompt_suggestions;
  next_index integer;
begin
  caller := public._caller(_caller_code);
  if not (caller.is_creator or caller.is_moderator) then
    raise exception 'Not authorized';
  end if;
  if _decision not in ('approved', 'denied') then
    raise exception 'Decision must be approved or denied';
  end if;

  select * into suggestion
  from public.daily_prompt_suggestions s
  where s.id = _suggestion_id
  for update;

  if not found or suggestion.status <> 'pending' then
    raise exception 'Suggestion was already reviewed or does not exist';
  end if;

  if _decision = 'approved' then
    -- Serialize approvals so two reviewers cannot allocate the same prompt index.
    perform pg_advisory_xact_lock(hashtext('daily_prompt_suggestion_approval'));
    -- The original local prompt list has 118 entries (indexes 0 through 117).
    -- Keep all approved additions append-only so existing private answers never shift.
    select greatest(117, coalesce(max(existing.prompt_index), 117)) + 1
      into next_index
    from (
      select a.prompt_index from public.diary_prompt_answers a
      union all
      select s.prompt_index from public.daily_prompt_suggestions s
      where s.status = 'approved' and s.prompt_index is not null
    ) existing;

    update public.daily_prompt_suggestions
      set status = 'approved', prompt_index = next_index,
          reviewed_at = now(), reviewed_by = caller.id
      where id = suggestion.id;

    insert into public.notifications(account_id, content)
    values (suggestion.account_id, 'Your daily prompt suggestion was approved and added to Daily Prompts. Thank you for contributing!');
  else
    update public.daily_prompt_suggestions
      set status = 'denied', reviewed_at = now(), reviewed_by = caller.id
      where id = suggestion.id;
  end if;
end
$function$;

revoke all on function public.submit_daily_prompt_suggestion(text, text) from public;
revoke all on function public.list_approved_daily_prompts(text) from public;
revoke all on function public.list_daily_prompt_suggestions(text) from public;
revoke all on function public.review_daily_prompt_suggestion(text, uuid, text) from public;
grant execute on function public.submit_daily_prompt_suggestion(text, text) to anon, authenticated;
grant execute on function public.list_approved_daily_prompts(text) to anon, authenticated;
grant execute on function public.list_daily_prompt_suggestions(text) to anon, authenticated;
grant execute on function public.review_daily_prompt_suggestion(text, uuid, text) to anon, authenticated;
