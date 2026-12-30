-- A course can be in more than one category, with more than one subcategory in each.
--
-- placements holds [{"category": name, "subcategories": [{"id", "name"}]}]. The first one is the main one and is
-- also kept in category, subcategory and subcategory_id, for certificates, reports and older courses (null here).
-- Access does not change: the rules on courses are for the whole row.

alter table public.courses add column placements jsonb;

alter table public.courses add constraint courses_placements_shape check (
  placements is null
  or (jsonb_typeof(placements) = 'array' and jsonb_array_length(placements) <= 8 and octet_length(placements::text) <= 20000)
);
