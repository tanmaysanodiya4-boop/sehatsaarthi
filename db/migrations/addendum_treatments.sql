-- ============================================================================
-- SehatSaarthi Addendum Migration: Treatment category & sensitivity metadata
-- Additive only — preserves all existing treatment rows & IDs.
-- ============================================================================

ALTER TABLE treatments
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'procedure';

ALTER TABLE treatments
  ADD COLUMN IF NOT EXISTS sensitive BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_treatments_category ON treatments(category);
CREATE INDEX IF NOT EXISTS idx_treatments_sensitive ON treatments(sensitive);
