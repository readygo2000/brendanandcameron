import { createContext, useContext, useState, ReactNode } from "react";

interface PreviewModeContextType {
  isPreviewMode: boolean;
  enablePreviewMode: () => void;
  disablePreviewMode: () => void;
}

const PreviewModeContext = createContext<PreviewModeContextType | undefined>(undefined);

export function PreviewModeProvider({ children }: { children: ReactNode }) {
  const [isPreviewMode, setIsPreviewMode] = useState(false);

  const enablePreviewMode = () => setIsPreviewMode(true);
  const disablePreviewMode = () => setIsPreviewMode(false);

  return (
    <PreviewModeContext.Provider value={{ isPreviewMode, enablePreviewMode, disablePreviewMode }}>
      {children}
    </PreviewModeContext.Provider>
  );
}

export function usePreviewMode() {
  const context = useContext(PreviewModeContext);
  if (context === undefined) {
    throw new Error("usePreviewMode must be used within a PreviewModeProvider");
  }
  return context;
}
