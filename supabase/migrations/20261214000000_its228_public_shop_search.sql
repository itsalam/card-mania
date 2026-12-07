-- ITS-228: shops in the web nav search, signed out too.
--
-- search_storefronts (ITS-160) only returns what's already public on the web: listed shops,
-- their seller's public profile fields and their in-stock cards. Storefront pages are open to
-- signed-out visitors, so the search over them can be too. People search stays signed-in only.
grant execute on function public.like_escape(text) to anon;
grant execute on function public.search_storefronts(text, integer) to anon;
