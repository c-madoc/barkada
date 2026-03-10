-- Add author display mode to blog_posts
ALTER TABLE blog_posts
  ADD COLUMN author_display text NOT NULL DEFAULT 'profile'
    CHECK (author_display IN ('profile', 'custom', 'hidden')),
  ADD COLUMN author_display_name text;
