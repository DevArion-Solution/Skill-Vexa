ALTER TABLE content_items
  ADD COLUMN access_level TEXT NOT NULL DEFAULT 'free'
  CHECK (access_level IN ('free', 'premium'));

UPDATE content_items
SET access_level = 'premium'
WHERE content_type = 'config' AND slug = 'practiceQuestions';
