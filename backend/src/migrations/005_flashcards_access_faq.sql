UPDATE content_items
SET data = jsonb_set(
  data,
  '{items,2,1}',
  to_jsonb('Free decks are available to everyone. Premium decks require an active paid subscription.'::text)
)
WHERE content_type = 'config'
  AND slug = 'flashcardsFaq'
  AND data #>> '{items,2,1}' = 'Yes. Every deck on this page is free to use.';
