import { Button } from "@/components/ui/button";
import { Eye, X } from "lucide-react";
import { usePreviewMode } from "@/contexts/PreviewModeContext";

export function PreviewModeBanner() {
  const { isPreviewMode, disablePreviewMode } = usePreviewMode();

  if (!isPreviewMode) return null;

  return (
    <div className="fixed top-0 left-0 right-0 z-50 bg-secondary text-secondary-foreground py-2 px-4 flex items-center justify-center gap-3 shadow-md">
      <Eye className="h-4 w-4" />
      <span className="text-sm font-medium">
        Preview Mode: Viewing as a new user would see the app
      </span>
      <Button
        variant="ghost"
        size="sm"
        className="h-6 px-2 text-secondary-foreground hover:bg-secondary-foreground/20"
        onClick={disablePreviewMode}
      >
        <X className="h-3 w-3 mr-1" />
        Exit
      </Button>
    </div>
  );
}
