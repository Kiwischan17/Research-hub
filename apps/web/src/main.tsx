import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/400-italic.css";
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "./styles/tokens.css";
import "./styles/folio.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Link, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./app/AppShell";
import { LoginPage } from "./features/auth/LoginPage";
import { CalendarPage } from "./features/calendar/CalendarPage";
import { NotificationsPage } from "./features/notifications/NotificationsPage";
import { LibraryPage } from "./features/research-library/LibraryPage";
import { TasksPage } from "./features/research-management/TasksPage";
import { SearchPage } from "./features/search/SearchPage";
import { WorkspacePage } from "./features/research-workspace/WorkspacePage";
import { ProjectsPage } from "./features/system-core/ProjectsPage";
import { SystemCorePage } from "./features/system-core/SystemCorePage";
import { ThinkingCanvasPage } from "./features/toolkit/ThinkingCanvasPage";
import { ToastProvider } from "./shared/ui/ToastProvider";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<AppShell />}>
            <Route index element={<SystemCorePage />} />
            <Route path="/projects" element={<ProjectsPage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/workspace" element={<WorkspacePage />} />
            <Route path="/tasks" element={<TasksPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/toolkit/notebook" element={<ThinkingCanvasPage mode="notebook" />} />
            <Route path="/toolkit/map" element={<ThinkingCanvasPage mode="map" />} />
            <Route path="/observatory" element={<Navigate to="/workspace" replace />} />
            <Route
              path="*"
              element={
                <section className="ros-card p-8 max-w-xl mx-auto my-12 space-y-3 text-center">
                  <h1 className="font-display text-2xl font-bold m-0">Không tìm thấy đường dẫn</h1>
                  <p className="text-xs text-[var(--text-secondary)] m-0">
                    Đường dẫn bạn truy cập không tồn tại hoặc đã được chuyển vị trí.
                  </p>
                  <div className="pt-2">
                    <Link to="/" className="ros-btn-primary inline-flex">Quay về Trang cá nhân</Link>
                  </div>
                </section>
              }
            />
          </Route>
        </Routes>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>
);

