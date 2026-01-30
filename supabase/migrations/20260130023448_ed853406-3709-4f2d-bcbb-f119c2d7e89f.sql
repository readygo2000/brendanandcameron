-- Create guide_sections table for storing guide content
CREATE TABLE public.guide_sections (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.guide_sections ENABLE ROW LEVEL SECURITY;

-- All authenticated users can view guide sections
CREATE POLICY "Authenticated users can view guide sections"
ON public.guide_sections
FOR SELECT
USING (auth.uid() IS NOT NULL);

-- Only admins can insert guide sections
CREATE POLICY "Admins can insert guide sections"
ON public.guide_sections
FOR INSERT
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Only admins can update guide sections
CREATE POLICY "Admins can update guide sections"
ON public.guide_sections
FOR UPDATE
USING (has_role(auth.uid(), 'admin'::app_role));

-- Only admins can delete guide sections
CREATE POLICY "Admins can delete guide sections"
ON public.guide_sections
FOR DELETE
USING (has_role(auth.uid(), 'admin'::app_role));

-- Create trigger for automatic timestamp updates
CREATE TRIGGER update_guide_sections_updated_at
BEFORE UPDATE ON public.guide_sections
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();