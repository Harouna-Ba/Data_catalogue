
CREATE TABLE IF NOT EXISTS public.projects (
  id text NOT NULL,
  user_id uuid NOT NULL,
  name text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  PRIMARY KEY (id, user_id)
);
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own projects select" ON public.projects FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "own projects insert" ON public.projects FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own projects update" ON public.projects FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "own projects delete" ON public.projects FOR DELETE USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.project_datasets (
  id text NOT NULL,
  user_id uuid NOT NULL,
  project_id text,
  folder_id text,
  name text NOT NULL,
  headers jsonb NOT NULL DEFAULT '[]'::jsonb,
  rows jsonb NOT NULL DEFAULT '[]'::jsonb,
  types jsonb NOT NULL DEFAULT '[]'::jsonb,
  row_count integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  PRIMARY KEY (id, user_id)
);
ALTER TABLE public.project_datasets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own project_datasets select" ON public.project_datasets FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "own project_datasets insert" ON public.project_datasets FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own project_datasets update" ON public.project_datasets FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "own project_datasets delete" ON public.project_datasets FOR DELETE USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_project_datasets_project ON public.project_datasets(user_id, project_id);
