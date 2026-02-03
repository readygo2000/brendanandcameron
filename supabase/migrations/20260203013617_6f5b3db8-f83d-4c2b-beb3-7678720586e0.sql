-- Create table for transit guide content (single editable section at top of Transit page)
CREATE TABLE public.transit_guide (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL DEFAULT 'Transit Information',
  content TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id)
);

-- Enable RLS
ALTER TABLE public.transit_guide ENABLE ROW LEVEL SECURITY;

-- Authenticated users can view the transit guide
CREATE POLICY "Authenticated users can view transit guide"
ON public.transit_guide
FOR SELECT
USING (auth.uid() IS NOT NULL);

-- Admins can update transit guide
CREATE POLICY "Admins can update transit guide"
ON public.transit_guide
FOR UPDATE
USING (has_role(auth.uid(), 'admin'::app_role));

-- Admins can insert transit guide (for initial setup)
CREATE POLICY "Admins can insert transit guide"
ON public.transit_guide
FOR INSERT
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Insert a default row
INSERT INTO public.transit_guide (title, content) VALUES ('Transit Information', '');

-- Create table for transit stops (configured by admin)
CREATE TABLE public.transit_stops (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  transit_type TEXT NOT NULL CHECK (transit_type IN ('bus', 'rail')),
  stop_id TEXT NOT NULL,
  route_id TEXT NOT NULL,
  route_name TEXT,
  direction TEXT NOT NULL,
  destination TEXT,
  walking_time_minutes INTEGER NOT NULL DEFAULT 5,
  google_maps_url TEXT,
  schedule_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.transit_stops ENABLE ROW LEVEL SECURITY;

-- Authenticated users can view all transit stops
CREATE POLICY "Authenticated users can view transit stops"
ON public.transit_stops
FOR SELECT
USING (auth.uid() IS NOT NULL);

-- Admins can create transit stops
CREATE POLICY "Admins can create transit stops"
ON public.transit_stops
FOR INSERT
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Admins can update transit stops
CREATE POLICY "Admins can update transit stops"
ON public.transit_stops
FOR UPDATE
USING (has_role(auth.uid(), 'admin'::app_role));

-- Admins can delete transit stops
CREATE POLICY "Admins can delete transit stops"
ON public.transit_stops
FOR DELETE
USING (has_role(auth.uid(), 'admin'::app_role));

-- Create trigger for updated_at
CREATE TRIGGER update_transit_stops_updated_at
BEFORE UPDATE ON public.transit_stops
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create table for user transit stop favorites
CREATE TABLE public.user_transit_favorites (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  stop_id UUID NOT NULL REFERENCES public.transit_stops(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(user_id, stop_id)
);

-- Enable RLS
ALTER TABLE public.user_transit_favorites ENABLE ROW LEVEL SECURITY;

-- Users can view their own favorites
CREATE POLICY "Users can view their own transit favorites"
ON public.user_transit_favorites
FOR SELECT
USING (auth.uid() = user_id);

-- Users can add their own favorites
CREATE POLICY "Users can add their own transit favorites"
ON public.user_transit_favorites
FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Users can delete their own favorites
CREATE POLICY "Users can delete their own transit favorites"
ON public.user_transit_favorites
FOR DELETE
USING (auth.uid() = user_id);

-- Users can update their own favorites (for reordering)
CREATE POLICY "Users can update their own transit favorites"
ON public.user_transit_favorites
FOR UPDATE
USING (auth.uid() = user_id);