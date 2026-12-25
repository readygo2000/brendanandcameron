import { useState } from "react";
import { useMemberAccess } from "@/contexts/MemberAccess";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Guests } from "./production/Guests";
import { Lights } from "./production/Lights";
import { BrowserRouter, Navigate, Routes, Route } from "react-router-dom";
import { PreviewModeProvider } from "@/contexts/PreviewModeContext";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import Devices from "./pages/Devices";
import Automations from "./pages/Automations";
import Settings from "./pages/Settings";
import Guide from "./pages/Guide";
import Transit from "./pages/Transit";
import Help from "./pages/Help";
import NotFound from "./pages/NotFound";



const App = ({user}: {user?: string}) => {
  const [queryClient] = useState(() => new QueryClient());
  const member = useMemberAccess();
  return (
  <QueryClientProvider client={queryClient}>
    <PreviewModeProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          {user ? <Routes>
            <Route path="/" element={<Lights user={user} home />} />
            <Route path="/devices" element={<Lights user={user} />} />
            <Route path="/guide" element={<Guide />} />
            <Route path="/transit" element={<Transit />} />
            {!member && <Route path="/settings" element={<Guests />} />}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes> : <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/devices" element={<Devices />} />
            <Route path="/automations" element={member ? <Devices /> : <Automations />} />
            <Route path="/settings" element={member ? <Devices /> : <Settings />} />
            <Route path="/guide" element={<Guide />} />
            <Route path="/transit" element={<Transit />} />
            <Route path="/help" element={member ? <Devices /> : <Help />} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>}
        </BrowserRouter>
      </TooltipProvider>
    </PreviewModeProvider>
  </QueryClientProvider>
);
};

export default App;
