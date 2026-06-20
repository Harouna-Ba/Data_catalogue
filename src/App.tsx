import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AppProvider } from "@/context/AppContext";
import AuthGuard from "@/components/auth/AuthGuard";
import ThemeLoader from "@/components/ThemeLoader";
import Landing from "./pages/Landing";
import Auth from "./pages/Auth";
import ResetPassword from "./pages/ResetPassword";
import Profile from "./pages/Profile";
import Index from "./pages/Index";
import DataUpload from "./pages/DataUpload";
import SqlEditor from "./pages/SqlEditor";
import KpiBuilder from "./pages/KpiBuilder";
import Catalog from "./pages/Catalog";
import DbtStudio from "./pages/DbtStudio";
import Pipelines from "./pages/Pipelines";
import BiStudio from "./pages/BiStudio";
import AiTools from "./pages/AiTools";
import Analytics from "./pages/Analytics";
import UseCases from "./pages/UseCases";
import NotFound from "./pages/NotFound";
import Activity from "./pages/Activity";
import DataManip from "./pages/DataManip";
import ToolbarDev from "./pages/ToolbarDev";

const queryClient = new QueryClient();

const Protected = ({ children }: { children: React.ReactNode }) => <AuthGuard>{children}</AuthGuard>;

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <AppProvider>
        <ThemeLoader />
        <BrowserRouter>
          <Routes>
            {/* Public */}
            <Route path="/" element={<Landing />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            {/* Protected */}
            <Route path="/dashboard" element={<Protected><Index /></Protected>} />
            <Route path="/profile" element={<Protected><Profile /></Protected>} />
            <Route path="/upload" element={<Protected><DataUpload /></Protected>} />
            <Route path="/sql-editor" element={<Protected><SqlEditor /></Protected>} />
            <Route path="/kpi" element={<Protected><KpiBuilder /></Protected>} />
            <Route path="/catalog" element={<Protected><Catalog /></Protected>} />
            <Route path="/dbt-studio" element={<Protected><DbtStudio /></Protected>} />
            <Route path="/data-manip" element={<Protected><DataManip /></Protected>} />
            <Route path="/pipelines" element={<Protected><Pipelines /></Protected>} />
            <Route path="/bi-studio" element={<Protected><BiStudio /></Protected>} />
            <Route path="/ai-tools" element={<Protected><AiTools /></Protected>} />
            <Route path="/analytics" element={<Protected><Analytics /></Protected>} />
            <Route path="/use-cases" element={<Protected><UseCases /></Protected>} />
            <Route path="/activity" element={<Protected><Activity /></Protected>} />

            {/* Dev-only route for toolbar testing */}
            <Route path="/toolbar-dev" element={<ToolbarDev />} />

            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </AppProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
