CREATE TABLE exercise_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_type TEXT NOT NULL,
  course_slug TEXT NOT NULL,
  item_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  submission_text TEXT NOT NULL DEFAULT '',
  attachment_id UUID REFERENCES media_assets(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'graded')),
  marks_awarded NUMERIC(8, 2) CHECK (marks_awarded IS NULL OR marks_awarded >= 0),
  feedback TEXT NOT NULL DEFAULT '',
  grader_id UUID REFERENCES users(id) ON DELETE SET NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  graded_at TIMESTAMPTZ,
  FOREIGN KEY (content_type, course_slug)
    REFERENCES content_items(content_type, slug) ON DELETE CASCADE
);
CREATE INDEX exercise_submissions_course_item_idx
  ON exercise_submissions(content_type, course_slug, item_id, submitted_at DESC);
CREATE INDEX exercise_submissions_user_idx
  ON exercise_submissions(user_id, submitted_at DESC);

CREATE TABLE course_exam_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_type TEXT NOT NULL,
  course_slug TEXT NOT NULL,
  item_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  answers JSONB NOT NULL,
  score NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (score >= 0),
  total_marks NUMERIC(8, 2) NOT NULL CHECK (total_marks > 0),
  status TEXT NOT NULL CHECK (status IN ('in_progress', 'submitted', 'graded')),
  passed BOOLEAN,
  feedback TEXT NOT NULL DEFAULT '',
  started_at TIMESTAMPTZ NOT NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  grader_id UUID REFERENCES users(id) ON DELETE SET NULL,
  graded_at TIMESTAMPTZ,
  FOREIGN KEY (content_type, course_slug)
    REFERENCES content_items(content_type, slug) ON DELETE CASCADE
);
CREATE INDEX course_exam_attempts_course_item_idx
  ON course_exam_attempts(content_type, course_slug, item_id, submitted_at DESC);
CREATE INDEX course_exam_attempts_user_idx
  ON course_exam_attempts(user_id, submitted_at DESC);
CREATE UNIQUE INDEX course_exam_one_active_attempt_idx
  ON course_exam_attempts(content_type, course_slug, item_id, user_id)
  WHERE status = 'in_progress';
