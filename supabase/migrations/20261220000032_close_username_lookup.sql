-- Task 9.3: educator username sign-in now runs on the server
-- (/api/auth/username-sign-in), which looks the username up with the secret
-- key. Visitors and signed-in users can no longer turn a username into an
-- email address. Education admins and the educator still read their own rows
-- through the educator_usernames table's access rules.
revoke execute on function public.resolve_educator_username(text) from public, anon, authenticated;
