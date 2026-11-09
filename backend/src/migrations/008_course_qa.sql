ALTER TABLE community_posts
  ADD COLUMN course_slug TEXT,
  ADD COLUMN section_number INTEGER CHECK (section_number IS NULL OR section_number > 0),
  ADD COLUMN section_title TEXT,
  ADD COLUMN lesson_id TEXT,
  ADD COLUMN lesson_title TEXT;

CREATE INDEX community_posts_unanswered_questions_idx
  ON community_posts (created_at DESC)
  WHERE kind = 'question';
