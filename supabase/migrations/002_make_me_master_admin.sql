-- Run this AFTER you have signed up on the website with your own email.
-- Replace the email below with yours, then run it in Supabase SQL Editor.
-- This is the only way to become Master Admin. It cannot be done from the website.

insert into public.platform_admins (user_id)
select id from public.profiles where lower(email) = lower('YOUR_EMAIL@example.com')
on conflict do nothing;

-- Check: this should return your email
select p.email from public.platform_admins a join public.profiles p on p.id = a.user_id;
