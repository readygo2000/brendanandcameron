import { useState } from "react";
import DOMPurify from "dompurify";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { Edit, Save, X, Info } from "lucide-react";
import { useTransitGuide } from "@/hooks/useTransitGuide";
import { useFrontDoorCode } from "@/hooks/useFrontDoorCode";
import { replaceVariables } from "@/components/ui/variable-picker";

interface TransitGuideSectionProps {
  isAdmin: boolean;
}

export function TransitGuideSection({ isAdmin }: TransitGuideSectionProps) {
  const { guide, isLoading, updateGuide } = useTransitGuide();
  const { data: frontDoorCode } = useFrontDoorCode();
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");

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

  const startEditing = () => {
    if (guide) {
      setEditTitle(guide.title);
      setEditContent(guide.content);
      setIsEditing(true);
    }
  };

  const cancelEditing = () => {
    setIsEditing(false);
    setEditTitle("");
    setEditContent("");
  };

  const saveEdit = async () => {
    await updateGuide.mutateAsync({ title: editTitle, content: editContent });
    setIsEditing(false);
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-4">
          <div className="text-muted-foreground">Loading...</div>
        </CardContent>
      </Card>
    );
  }

  if (!guide) return null;

  // Don't show the section if there's no content and user is not admin
  if (!guide.content && !isAdmin) return null;

  if (isEditing) {
    return (
      <Card className="border-primary">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg flex items-center gap-2">
            <Info className="h-5 w-5 text-primary" />
            Edit Transit Info
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            placeholder="Section title..."
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
          />
          <RichTextEditor
            value={editContent}
            onChange={setEditContent}
            placeholder="Write transit information here..."
            minHeight="120px"
            showVariables={true}
          />
          <div className="flex gap-2">
            <Button onClick={saveEdit} disabled={updateGuide.isPending}>
              <Save className="h-4 w-4 mr-2" />
              Save
            </Button>
            <Button variant="outline" onClick={cancelEditing}>
              <X className="h-4 w-4 mr-2" />
              Cancel
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-2 pt-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Info className="h-4 w-4 text-primary" />
            {guide.title}
          </CardTitle>
          {isAdmin && (
            <Button variant="ghost" size="sm" className="h-7 px-2" onClick={startEditing}>
              <Edit className="h-4 w-4 mr-1" />
              Edit
            </Button>
          )}
        </div>
      </CardHeader>
      {guide.content && (
        <CardContent className="pt-0 pb-3">
          <div 
            className="prose prose-sm max-w-none text-muted-foreground [&_a]:text-primary [&_a]:underline [&_a]:decoration-2 [&_a]:underline-offset-2 [&_a]:font-medium [&_a:hover]:text-primary/80"
            dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(replaceVariables(guide.content, variableValues), {
              ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'u', 's', 'a', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'code', 'pre', 'span', 'div'],
              ALLOWED_ATTR: ['href', 'target', 'rel', 'class'],
            }) }}
          />
        </CardContent>
      )}
    </Card>
  );
}
