-- 030: Lock direct writes to public.profiles; route all updates through the
-- validating RPC only.
--
-- The browser ships the Supabase anon key, so any signed-in user could PATCH
-- /rest/v1/profiles directly: the "own profile" policy (001:15) has USING but no
-- WITH CHECK, and 027 deliberately left the table UPDATE grant in place. That
-- bypasses the zod/RPC validation (e.g. the username length cap) and lets a user
-- store an oversized or impersonating username that shows on the public
-- leaderboard. Fix: revoke the direct UPDATE grant and make update_my_profile
-- SECURITY DEFINER so it still works once the caller can no longer write the
-- table itself. auth.uid() inside the function is still the caller, so it edits
-- only the caller's own row.

revoke update on public.profiles from anon, authenticated;
drop policy if exists "own profile" on public.profiles;

create or replace function public.update_my_profile(profile_payload jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare result jsonb;new_age integer;new_username text;
begin
 if auth.uid() is null then raise exception 'Authentication required';end if;
 new_username:=trim(coalesce(profile_payload->>'username',''));
 new_age:=nullif(profile_payload->>'age','')::integer;
 if length(new_username)<3 then raise exception 'Username must be at least 3 characters';end if;
 if length(new_username)>40 then raise exception 'Username must be at most 40 characters';end if;
 if new_age is not null and new_age not between 13 and 120 then raise exception 'Age must be between 13 and 120';end if;
 if coalesce(profile_payload->>'language','') not in('en','fr') then raise exception 'Invalid language';end if;
 if coalesce(profile_payload->>'theme','') not in('light','dark') then raise exception 'Invalid theme';end if;
 update profiles set username=new_username,full_name=nullif(trim(profile_payload->>'fullName'),''),age=new_age,preferred_team=nullif(trim(profile_payload->>'preferredTeam'),''),language=profile_payload->>'language',theme=profile_payload->>'theme' where id=auth.uid();
 select get_my_profile() into result;return result;
end;$$;
revoke all on function public.update_my_profile(jsonb) from public,anon;
grant execute on function public.update_my_profile(jsonb) to authenticated;
