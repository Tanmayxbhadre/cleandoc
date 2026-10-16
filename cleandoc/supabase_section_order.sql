-- CleanDoc Section Custom Ordering Migration
-- Execute this SQL in your Supabase Dashboard: SQL Editor -> New query -> Run

-- 1. Add position column to sections table if it doesn't already exist
ALTER TABLE public.sections ADD COLUMN IF NOT EXISTS position INTEGER DEFAULT 0;

-- 2. Index for fast ordered queries by user and position
CREATE INDEX IF NOT EXISTS idx_sections_user_position 
ON public.sections (user_id, position ASC, created_at ASC);
