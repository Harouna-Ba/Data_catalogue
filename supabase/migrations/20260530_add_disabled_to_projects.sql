-- Add disabled field to projects table
ALTER TABLE IF EXISTS public.projects 
ADD COLUMN IF NOT EXISTS disabled BOOLEAN DEFAULT false;

-- Also add to local PostgreSQL if it exists
ALTER TABLE IF EXISTS projects 
ADD COLUMN IF NOT EXISTS disabled BOOLEAN DEFAULT false;
