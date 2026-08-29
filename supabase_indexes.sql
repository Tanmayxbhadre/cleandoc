-- CleanDoc Performance & Database Indexing Migration
-- Execute this SQL in your Supabase Dashboard: SQL Editor -> New query -> Run

-- 1. Composite Index for filtering documents by user and section
-- Accelerates section file queries and grouping: WHERE user_id = ... AND section_id = ...
CREATE INDEX IF NOT EXISTS idx_uploaded_documents_user_section 
ON uploaded_documents (user_id, section_id);

-- 2. Composite Index for user documents ordered by creation date
-- Accelerates global file list queries: WHERE user_id = ... ORDER BY created_at DESC
CREATE INDEX IF NOT EXISTS idx_uploaded_documents_user_created 
ON uploaded_documents (user_id, created_at DESC);

-- 3. Index for user sections lookup
-- Accelerates sections list queries: WHERE user_id = ... ORDER BY created_at ASC
CREATE INDEX IF NOT EXISTS idx_sections_user_id 
ON sections (user_id);

-- 4. Composite Index for single document lookup/verification by ID and user
-- Accelerates metadata, rename, move, delete operations: WHERE id = ... AND user_id = ...
CREATE INDEX IF NOT EXISTS idx_uploaded_documents_id_user 
ON uploaded_documents (id, user_id);

-- 5. Optional partial index for unsorted documents
CREATE INDEX IF NOT EXISTS idx_uploaded_documents_unsorted 
ON uploaded_documents (user_id) 
WHERE section_id IS NULL;
