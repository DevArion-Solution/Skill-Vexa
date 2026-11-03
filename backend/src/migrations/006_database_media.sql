ALTER TABLE media_assets
  ADD COLUMN file_name TEXT,
  ADD COLUMN mime_type TEXT,
  ADD COLUMN byte_size BIGINT,
  ADD COLUMN sha256 TEXT,
  ADD COLUMN content BYTEA,
  ADD COLUMN course_type TEXT,
  ADD COLUMN course_slug TEXT;

ALTER TABLE media_assets
  ADD CONSTRAINT media_assets_course_pair_check
    CHECK ((course_type IS NULL) = (course_slug IS NULL)),
  ADD CONSTRAINT media_assets_content_metadata_check
    CHECK (
      (content IS NULL AND mime_type IS NULL AND byte_size IS NULL AND sha256 IS NULL)
      OR
      (content IS NOT NULL AND mime_type IS NOT NULL AND byte_size = octet_length(content)
        AND sha256 IS NOT NULL AND sha256 ~ '^[0-9a-f]{64}$')
    ),
  ADD CONSTRAINT media_assets_course_content_fk
    FOREIGN KEY (course_type, course_slug)
    REFERENCES content_items(content_type, slug)
    ON DELETE CASCADE;

CREATE UNIQUE INDEX media_assets_course_checksum_idx
  ON media_assets(course_type, course_slug, sha256)
  WHERE course_type IS NOT NULL AND sha256 IS NOT NULL;

CREATE INDEX media_assets_owner_created_idx
  ON media_assets(owner_id, created_at DESC)
  WHERE owner_id IS NOT NULL;
