import { useRef, useCallback, useEffect } from "react";
import DOMPurify from "dompurify";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { VariablePicker, replaceVariables } from "@/components/ui/variable-picker";
import {
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Heading2,
  Quote,
  Link,
  Undo,
  Redo,
  RemoveFormatting,
} from "lucide-react";

interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  minHeight?: string;
  showVariables?: boolean;
}

const ToolbarButton = ({
  onMouseDown,
  active,
  disabled,
  title,
  children,
}: {
  onMouseDown: (e: React.MouseEvent) => void;
  active?: boolean;
  disabled?: boolean;
  title: string;
  children: React.ReactNode;
}) => (
  <Button
    type="button"
    variant="ghost"
    size="icon"
    className={cn(
      "h-8 w-8 rounded-md",
      active && "bg-muted text-foreground"
    )}
    onMouseDown={onMouseDown}
    disabled={disabled}
    title={title}
  >
    {children}
  </Button>
);

export function RichTextEditor({
  value,
  onChange,
  placeholder = "Enter content...",
  className,
  minHeight = "150px",
  showVariables = false,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const isInitialized = useRef(false);
  const savedSelectionRef = useRef<Range | null>(null);

  // Set initial content only once
  useEffect(() => {
    if (editorRef.current && !isInitialized.current) {
      editorRef.current.innerHTML = value || "";
      isInitialized.current = true;
    }
  }, [value]);

  // Reset when value becomes empty (e.g., form reset)
  useEffect(() => {
    if (value === "" && editorRef.current && isInitialized.current) {
      editorRef.current.innerHTML = "";
    }
  }, [value]);

  // Save selection when it changes
  const saveSelection = useCallback(() => {
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      // Only save if selection is within our editor
      if (editorRef.current?.contains(range.commonAncestorContainer)) {
        savedSelectionRef.current = range.cloneRange();
      }
    }
  }, []);

  // Restore saved selection
  const restoreSelection = useCallback(() => {
    const selection = window.getSelection();
    if (selection && savedSelectionRef.current) {
      selection.removeAllRanges();
      selection.addRange(savedSelectionRef.current);
      return true;
    }
    return false;
  }, []);

  const ensureSelection = useCallback(() => {
    // If we have a previously saved selection, use it.
    if (restoreSelection()) return;

    // Otherwise, create a caret at the end of the editor.
    const el = editorRef.current;
    if (!el) return;

    el.focus();
    const selection = window.getSelection();
    if (!selection) return;

    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
    savedSelectionRef.current = range.cloneRange();
  }, [restoreSelection]);

  const execCommand = useCallback((command: string, commandValue?: string) => {
    // Ensure we have a valid selection/caret inside the editor.
    ensureSelection();

    document.execCommand(command, false, commandValue);

    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
      saveSelection();
    }
  }, [ensureSelection, onChange, saveSelection]);

  // Handle toolbar button click - prevent default to keep focus in editor
  const handleToolbarAction = useCallback((e: React.MouseEvent, action: () => void) => {
    e.preventDefault();
    e.stopPropagation();
    action();
  }, []);

  const handleInput = useCallback(() => {
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  }, [onChange]);

  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    e.preventDefault();
    const text = e.clipboardData.getData("text/plain");
    document.execCommand("insertText", false, text);
  }, []);

  // Track selection changes
  const handleSelectionChange = useCallback(() => {
    saveSelection();
  }, [saveSelection]);

  // Also save on blur
  const handleBlur = useCallback(() => {
    saveSelection();
  }, [saveSelection]);

  const handleFocus = useCallback(() => {
    // Ensure we have a selection saved as soon as the editor is focused.
    saveSelection();
  }, [saveSelection]);

  const handleInsertVariable = useCallback((variable: string) => {
    if (editorRef.current) {
      restoreSelection();
      editorRef.current.focus();
      document.execCommand("insertText", false, variable);
      onChange(editorRef.current.innerHTML);
      saveSelection();
    }
  }, [onChange, restoreSelection, saveSelection]);

  const insertLink = useCallback(() => {
    const url = prompt("Enter URL:");
    if (url) {
      execCommand("createLink", url);
    }
  }, [execCommand]);

  const isCommandActive = (command: string): boolean => {
    try {
      return document.queryCommandState(command);
    } catch {
      return false;
    }
  };

  return (
    <div className={cn("border-3 border-foreground rounded-md bg-background overflow-hidden memphis-shadow", className)}>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-0.5 p-1.5 border-b-2 border-foreground/20 bg-muted/30">
        <ToolbarButton
          onMouseDown={(e) => handleToolbarAction(e, () => execCommand("bold"))}
          active={isCommandActive("bold")}
          title="Bold (Ctrl+B)"
        >
          <Bold className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onMouseDown={(e) => handleToolbarAction(e, () => execCommand("italic"))}
          active={isCommandActive("italic")}
          title="Italic (Ctrl+I)"
        >
          <Italic className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onMouseDown={(e) => handleToolbarAction(e, () => execCommand("underline"))}
          active={isCommandActive("underline")}
          title="Underline (Ctrl+U)"
        >
          <Underline className="h-4 w-4" />
        </ToolbarButton>

        <Separator orientation="vertical" className="h-6 mx-1" />

        <ToolbarButton
          onMouseDown={(e) => handleToolbarAction(e, () => execCommand("formatBlock", "h2"))}
          title="Heading"
        >
          <Heading2 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onMouseDown={(e) => handleToolbarAction(e, () => execCommand("formatBlock", "blockquote"))}
          title="Quote"
        >
          <Quote className="h-4 w-4" />
        </ToolbarButton>

        <Separator orientation="vertical" className="h-6 mx-1" />

        <ToolbarButton
          onMouseDown={(e) => handleToolbarAction(e, () => execCommand("insertUnorderedList"))}
          active={isCommandActive("insertUnorderedList")}
          title="Bullet List"
        >
          <List className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onMouseDown={(e) => handleToolbarAction(e, () => execCommand("insertOrderedList"))}
          active={isCommandActive("insertOrderedList")}
          title="Numbered List"
        >
          <ListOrdered className="h-4 w-4" />
        </ToolbarButton>

        <Separator orientation="vertical" className="h-6 mx-1" />

        <ToolbarButton onMouseDown={(e) => handleToolbarAction(e, insertLink)} title="Insert Link">
          <Link className="h-4 w-4" />
        </ToolbarButton>

        <Separator orientation="vertical" className="h-6 mx-1" />

        <ToolbarButton
          onMouseDown={(e) => handleToolbarAction(e, () => execCommand("removeFormat"))}
          title="Remove Formatting"
        >
          <RemoveFormatting className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton onMouseDown={(e) => handleToolbarAction(e, () => execCommand("undo"))} title="Undo">
          <Undo className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton onMouseDown={(e) => handleToolbarAction(e, () => execCommand("redo"))} title="Redo">
          <Redo className="h-4 w-4" />
        </ToolbarButton>

        {showVariables && (
          <>
            <Separator orientation="vertical" className="h-6 mx-1" />
            <VariablePicker onInsert={handleInsertVariable} />
          </>
        )}
      </div>

      {/* Editor */}
      <div
        ref={editorRef}
        contentEditable
        className={cn(
        "p-3 focus:outline-none prose prose-sm max-w-none",
        "prose-headings:font-bold prose-headings:text-foreground prose-headings:mt-2 prose-headings:mb-1",
        "prose-p:my-1 prose-ul:my-1 prose-ol:my-1 prose-li:my-0",
        "prose-blockquote:border-l-4 prose-blockquote:border-primary prose-blockquote:pl-3 prose-blockquote:italic prose-blockquote:my-2",
        "prose-a:text-primary prose-a:underline prose-a:decoration-2 prose-a:underline-offset-2 prose-a:font-medium hover:prose-a:text-primary/80",
          "[&:empty]:before:content-[attr(data-placeholder)] [&:empty]:before:text-muted-foreground [&:empty]:before:pointer-events-none"
        )}
        style={{ minHeight }}
        onInput={handleInput}
        onPaste={handlePaste}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onSelect={handleSelectionChange}
        onKeyUp={handleSelectionChange}
        onMouseUp={handleSelectionChange}
        data-placeholder={placeholder}
        suppressContentEditableWarning
      />
    </div>
  );
}

// Component to safely render rich text content with variable substitution
export function RichTextContent({
  content,
  className,
  variableValues,
}: {
  content: string;
  className?: string;
  variableValues?: Record<string, string | null | undefined>;
}) {
  // Replace variables if values provided
  let processedContent = content;
  if (variableValues) {
    processedContent = replaceVariables(content, variableValues);
  }

  // Check if content appears to be HTML or plain text
  const isHtml = /<[^>]+>/.test(processedContent);

  if (!isHtml) {
    // Plain text - render with preserved whitespace
    return (
      <div className={cn("whitespace-pre-wrap", className)}>
        {processedContent}
      </div>
    );
  }

  const sanitized = DOMPurify.sanitize(processedContent, {
    ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'u', 's', 'a', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'code', 'pre', 'span', 'div'],
    ALLOWED_ATTR: ['href', 'target', 'rel', 'class'],
  });

  return (
    <div
      className={cn(
        "prose prose-sm max-w-none",
        "prose-headings:font-bold prose-headings:text-foreground prose-headings:mt-2 prose-headings:mb-1",
        "prose-p:my-1 prose-ul:my-1 prose-ol:my-1 prose-li:my-0",
        "prose-blockquote:border-l-4 prose-blockquote:border-primary prose-blockquote:pl-3 prose-blockquote:italic prose-blockquote:my-2",
        "prose-a:text-primary prose-a:underline prose-a:decoration-2 prose-a:underline-offset-2 prose-a:font-medium hover:prose-a:text-primary/80",
        "[&_a]:text-primary [&_a]:underline [&_a]:decoration-2 [&_a]:underline-offset-2 [&_a]:font-medium [&_a:hover]:text-primary/80",
        className
      )}
      dangerouslySetInnerHTML={{ __html: sanitized }}
    />
  );
}
