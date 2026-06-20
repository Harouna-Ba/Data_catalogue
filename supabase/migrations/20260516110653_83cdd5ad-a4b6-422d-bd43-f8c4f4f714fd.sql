
CREATE TABLE public.analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  project_id TEXT,
  dataset_id TEXT,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'sql',
  content TEXT NOT NULL DEFAULT '',
  summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.analyses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own analyses select" ON public.analyses FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "own analyses insert" ON public.analyses FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own analyses update" ON public.analyses FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "own analyses delete" ON public.analyses FOR DELETE USING (auth.uid() = user_id);
CREATE TRIGGER analyses_updated_at BEFORE UPDATE ON public.analyses
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  project_id TEXT,
  dataset_id TEXT NOT NULL,
  label TEXT NOT NULL,
  headers JSONB NOT NULL DEFAULT '[]'::jsonb,
  rows JSONB NOT NULL DEFAULT '[]'::jsonb,
  row_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.snapshots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own snapshots select" ON public.snapshots FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "own snapshots insert" ON public.snapshots FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own snapshots delete" ON public.snapshots FOR DELETE USING (auth.uid() = user_id);

CREATE TABLE public.column_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  dataset_id TEXT NOT NULL,
  column_name TEXT NOT NULL,
  override_type TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, dataset_id, column_name)
);
ALTER TABLE public.column_overrides ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own overrides select" ON public.column_overrides FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "own overrides insert" ON public.column_overrides FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own overrides update" ON public.column_overrides FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "own overrides delete" ON public.column_overrides FOR DELETE USING (auth.uid() = user_id);
CREATE TRIGGER overrides_updated_at BEFORE UPDATE ON public.column_overrides
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
