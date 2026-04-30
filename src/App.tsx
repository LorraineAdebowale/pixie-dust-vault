import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";
import { ProtectedRoute } from "./components/ProtectedRoute";
import Auth from "./pages/Auth";
import ResetPassword from "./pages/ResetPassword";
import Home from "./pages/Home";
import Gallery from "./pages/Gallery";
import Timeline from "./pages/Timeline";
import TagCloud from "./pages/TagCloud";
import ListView from "./pages/ListView";
import MoodBoard from "./pages/MoodBoard";
import Notes from "./pages/Notes";
import PlaylistView from "./pages/PlaylistView";
import Subjects from "./pages/Subjects";
import JoinSubject from "./pages/JoinSubject";
import Lesson from "./pages/Lesson";
import Content from "./pages/Content";
import TagPage from "./pages/TagPage";
import TopicHub from "./pages/TopicHub";
import { LegacyTopicRedirect } from "./components/LegacyTopicRedirect";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/auth" element={<Auth />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/" element={<ProtectedRoute><Home /></ProtectedRoute>} />
            <Route path="/notes" element={<ProtectedRoute><Notes /></ProtectedRoute>} />
            <Route path="/notes/:id" element={<ProtectedRoute><Notes /></ProtectedRoute>} />
            {/* Universal Topic Hub — replaces playlists + subjects */}
            <Route path="/t/:slug" element={<ProtectedRoute><TopicHub /></ProtectedRoute>} />
            {/* Tag dashboards moved off /t/:tag to /tag/:tag */}
            <Route path="/tag/:tag" element={<ProtectedRoute><TagPage /></ProtectedRoute>} />
            <Route path="/join/:code" element={<ProtectedRoute><JoinSubject /></ProtectedRoute>} />
            <Route path="/c/:slug" element={<ProtectedRoute><Content /></ProtectedRoute>} />
            {/* Backwards-compat redirects to the new Topic Hub */}
            <Route path="/playlist/:id" element={<ProtectedRoute><LegacyTopicRedirect source="playlist" /></ProtectedRoute>} />
            <Route path="/subjects/:id" element={<ProtectedRoute><LegacyTopicRedirect source="subject" /></ProtectedRoute>} />
            <Route path="/subjects" element={<ProtectedRoute><Subjects /></ProtectedRoute>} />
            <Route path="/playlist/smart-favorites" element={<ProtectedRoute><PlaylistView /></ProtectedRoute>} />
            <Route path="/playlist/smart-all" element={<ProtectedRoute><PlaylistView /></ProtectedRoute>} />
            <Route path="/lessons/:slug" element={<ProtectedRoute><Lesson /></ProtectedRoute>} />
            {/* Power-user / browse views — kept available, reachable via search */}
            <Route path="/gallery" element={<ProtectedRoute><Gallery /></ProtectedRoute>} />
            <Route path="/timeline" element={<ProtectedRoute><Timeline /></ProtectedRoute>} />
            <Route path="/tags" element={<ProtectedRoute><TagCloud /></ProtectedRoute>} />
            <Route path="/list" element={<ProtectedRoute><ListView /></ProtectedRoute>} />
            <Route path="/board" element={<ProtectedRoute><MoodBoard /></ProtectedRoute>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
