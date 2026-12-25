import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { RichTextEditor, RichTextContent } from "@/components/ui/rich-text-editor";
import { 
  Star, 
  Pencil, 
  Trash2, 
  Save, 
  X, 
  ChevronUp, 
  ChevronDown,
  LayoutDashboard 
} from "lucide-react";
import { cn } from "@/lib/utils";
import { GuideFavorite } from "@/hooks/useGuideFavorites";
import { useFrontDoorCode } from "@/hooks/useFrontDoorCode";

interface GuideSection {
  id: string;
  title: string;
  content: string;
  sort_order: number;
  default_for_new_users: boolean;
}

interface GuideSectionCardProps {
  section: GuideSection;
  isAdmin: boolean;
  isFavorite: boolean;
  favorite: GuideFavorite | undefined;
  canAddMoreFavorites: boolean;
  isEditing: boolean;
  editTitle: string;
  editContent: string;
  editDefaultForNewUsers: boolean;
  searchQuery: string;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  onSetEditTitle: (title: string) => void;
  onSetEditContent: (content: string) => void;
  onSetEditDefaultForNewUsers: (value: boolean) => void;
  onDelete: () => void;
  onToggleFavorite: () => void;
  onToggleShowOnDashboard: () => void;
  onMoveFavoriteUp: () => void;
  onMoveFavoriteDown: () => void;
  canMoveFavoriteUp: boolean;
  canMoveFavoriteDown: boolean;
  onAdminMoveUp?: () => void;
  onAdminMoveDown?: () => void;
  canAdminMoveUp?: boolean;
  canAdminMoveDown?: boolean;
  isPending?: boolean;
}

export function GuideSectionCard({
  section,
  isAdmin,
  isFavorite,
  favorite,
  canAddMoreFavorites,
  isEditing,
  editTitle,
  editContent,
  editDefaultForNewUsers,
  searchQuery,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onSetEditTitle,
  onSetEditContent,
  onSetEditDefaultForNewUsers,
  onDelete,
  onToggleFavorite,
  onToggleShowOnDashboard,
  onMoveFavoriteUp,
  onMoveFavoriteDown,
  canMoveFavoriteUp,
  canMoveFavoriteDown,
  onAdminMoveUp,
  onAdminMoveDown,
  canAdminMoveUp,
  canAdminMoveDown,
  isPending,
}: GuideSectionCardProps) {
  const { data: frontDoorCode } = useFrontDoorCode();
  
  // Format expiration message for display
  const formatExpirationMessage = (dateStr: string | null) => {
    if (!dateStr) return "This code does not expire.";
    const date = new Date(dateStr);
    const formattedDate = date.toLocaleDateString(undefined, { 
      weekday: 'short', 
      month: 'short', 
      day: 'numeric',
      year: 'numeric'
    });
    return `This code expires on ${formattedDate}.`;
  };

  // Variable values for substitution
  const variableValues = {
    front_door_code: frontDoorCode?.code || "",
    front_door_code_expires: formatExpirationMessage(frontDoorCode?.expiresAt ?? null),
  };

  const highlightText = (text: string, query: string) => {
    if (!query.trim()) return text;
    const parts = text.split(new RegExp(`(${query})`, 'gi'));
    return parts.map((part, i) => 
      part.toLowerCase() === query.toLowerCase() 
        ? <mark key={i} className="bg-accent text-accent-foreground px-0.5">{part}</mark>
        : part
    );
  };

  // Strip HTML tags for search highlighting in plain text display
  const stripHtml = (html: string): string => {
    const tmp = document.createElement("div");
    tmp.innerHTML = html;
    return tmp.textContent || tmp.innerText || "";
  };

  if (isEditing) {
    return (
      <Card className="border-primary">
        <CardContent className="space-y-4 pt-6">
          <Input
            value={editTitle}
            onChange={(e) => onSetEditTitle(e.target.value)}
            placeholder="Section title..."
          />
          <RichTextEditor
            value={editContent}
            onChange={onSetEditContent}
            placeholder="Write your guide content here..."
            minHeight="180px"
            showVariables={true}
          />
          <div className="flex items-center gap-2">
            <Switch
              id={`edit-default-${section.id}`}
              checked={editDefaultForNewUsers}
              onCheckedChange={onSetEditDefaultForNewUsers}
            />
            <Label htmlFor={`edit-default-${section.id}`} className="text-sm cursor-pointer">
              Default favorite for new users
            </Label>
          </div>
          <div className="flex gap-2">
            <Button onClick={onSaveEdit} disabled={isPending}>
              <Save className="h-4 w-4 mr-2" />
              Save
            </Button>
            <Button variant="outline" onClick={onCancelEdit}>
              <X className="h-4 w-4 mr-2" />
              Cancel
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={cn("py-0", !isAdmin && isFavorite && "ring-2 ring-primary/50")}>
      <CardHeader className="flex flex-row items-start justify-between space-y-0 py-2 px-3">
        <div className="flex items-start gap-1.5 min-w-0">
          {/* Favorite reorder controls - only for non-admin users */}
          {!isAdmin && import.meta.env.VITE_COTTAGE_PRODUCTION !== "yes" && isFavorite && (
            <div className="flex flex-col shrink-0 -my-0.5">
              <Button
                variant="ghost"
                size="icon"
                className="h-5 w-5"
                onClick={onMoveFavoriteUp}
                disabled={!canMoveFavoriteUp}
              >
                <ChevronUp className="h-3 w-3" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-5 w-5"
                onClick={onMoveFavoriteDown}
                disabled={!canMoveFavoriteDown}
              >
                <ChevronDown className="h-3 w-3" />
              </Button>
            </div>
          )}
          
          <CardTitle className="text-base font-bold leading-snug">
            {highlightText(section.title, searchQuery)}
          </CardTitle>
        </div>

        <div className="flex items-center gap-1">
          {/* Favorite star button - only for non-admin users */}
          {!isAdmin && !(import.meta.env.VITE_COTTAGE_PRODUCTION === "yes") && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onToggleFavorite}
              disabled={!isFavorite && !canAddMoreFavorites}
              title={isFavorite ? "Remove from favorites" : canAddMoreFavorites ? "Add to favorites" : "Favorites limit reached (3)"}
            >
              <Star 
                className={cn(
                  "h-4 w-4",
                  isFavorite ? "fill-primary text-primary" : "text-muted-foreground"
                )} 
              />
            </Button>
          )}

          {/* Admin controls for global reordering */}
          {isAdmin && (
            <>
              <div className="flex flex-col gap-0.5 ml-2">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-5 w-5"
                  onClick={onAdminMoveUp}
                  disabled={!canAdminMoveUp}
                  title="Move section up (all users)"
                >
                  <ChevronUp className="h-3 w-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-5 w-5"
                  onClick={onAdminMoveDown}
                  disabled={!canAdminMoveDown}
                  title="Move section down (all users)"
                >
                  <ChevronDown className="h-3 w-3" />
                </Button>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={onStartEdit}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={onDelete}
                disabled={isPending}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-1.5 px-3 pb-2.5 pt-0">
        {/* Render content with search highlighting */}
        {searchQuery.trim() ? (
          <div className="text-sm text-muted-foreground">
            {highlightText(stripHtml(section.content), searchQuery)}
          </div>
        ) : (
          <RichTextContent 
            content={section.content} 
            className="text-sm text-muted-foreground"
            variableValues={variableValues}
          />
        )}

        {!isAdmin && isFavorite && favorite && (
          <div className="flex items-center gap-2 pt-1 border-t">
            <Switch
              id={`dashboard-${section.id}`}
              checked={favorite.show_on_dashboard}
              onCheckedChange={onToggleShowOnDashboard}
            />
            <Label 
              htmlFor={`dashboard-${section.id}`}
              className="text-xs text-muted-foreground flex items-center gap-1 cursor-pointer"
            >
              <LayoutDashboard className="h-3 w-3" />
              Show on Dashboard
            </Label>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
