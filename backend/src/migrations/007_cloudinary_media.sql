ALTER TABLE media_assets
  ADD COLUMN storage_provider TEXT NOT NULL DEFAULT 'database',
  ADD COLUMN provider_url TEXT;

ALTER TABLE media_assets
  DROP CONSTRAINT media_assets_content_metadata_check,
  ADD CONSTRAINT media_assets_content_metadata_check
    CHECK (
      (
        storage_provider = 'database'
        AND (
          (content IS NULL AND mime_type IS NULL AND byte_size IS NULL AND sha256 IS NULL)
          OR
          (content IS NOT NULL AND mime_type IS NOT NULL AND byte_size = octet_length(content)
            AND sha256 IS NOT NULL AND sha256 ~ '^[0-9a-f]{64}$')
        )
      )
      OR
      (
        storage_provider = 'cloudinary'
        AND resource_type IN ('image', 'video', 'raw')
        AND content IS NULL
        AND mime_type IS NOT NULL
        AND byte_size > 0
        AND sha256 IS NULL
        AND provider_url IS NOT NULL
        AND provider_url LIKE 'https://res.cloudinary.com/%'
      )
    );
