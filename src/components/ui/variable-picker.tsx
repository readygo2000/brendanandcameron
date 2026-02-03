import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Variable, Copy, Check } from "lucide-react";
import { cn } from "@/lib/utils";

export interface VariableDefinition {
  key: string;
  label: string;
  description: string;
}

// Available variables for text content
export const CONTENT_VARIABLES: VariableDefinition[] = [
  {
    key: "{{front_door_code}}",
    label: "Front Door Code",
    description: "The current user's front door code (4 digits)",
  },
  {
    key: "{{front_door_code_expires}}",
    label: "Code Expiration Date",
    description: "When the front door code expires (formatted date)",
  },
];

interface VariablePickerProps {
  onInsert: (variable: string) => void;
  className?: string;
}

export function VariablePicker({ onInsert, className }: VariablePickerProps) {
  const [open, setOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleInsert = (key: string) => {
    onInsert(key);
    setOpen(false);
  };

  const handleCopy = async (key: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await navigator.clipboard.writeText(key);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={cn("h-8 w-8 rounded-md", className)}
          title="Insert Variable"
        >
          <Variable className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-2" align="start">
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground px-2 py-1">
            Insert Variable
          </p>
          {CONTENT_VARIABLES.map((variable) => (
            <div
              key={variable.key}
              className="flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-muted cursor-pointer group"
              onClick={() => handleInsert(variable.key)}
            >
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm">{variable.label}</div>
                <div className="text-xs text-muted-foreground truncate">
                  {variable.description}
                </div>
                <code className="text-xs bg-muted px-1 rounded font-mono">
                  {variable.key}
                </code>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                onClick={(e) => handleCopy(variable.key, e)}
                title="Copy variable"
              >
                {copiedKey === variable.key ? (
                  <Check className="h-3 w-3 text-green-600" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </Button>
            </div>
          ))}
          {CONTENT_VARIABLES.length === 0 && (
            <p className="text-sm text-muted-foreground px-2 py-4 text-center">
              No variables available
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

// Utility to replace variables in content with actual values
export function replaceVariables(
  content: string,
  values: Record<string, string | null | undefined>
): string {
  let result = content;
  
  for (const [key, value] of Object.entries(values)) {
    const variableKey = `{{${key}}}`;
    // Replace with value or empty string if not available
    result = result.replace(new RegExp(variableKey.replace(/[{}]/g, '\\$&'), 'g'), value || '');
  }
  
  return result;
}
