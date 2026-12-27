import "./styles/tokens.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AppShell } from "./app/AppShell";
import { LoginPage } from "./features/auth/LoginPage";
import { SystemCorePage } from "./features/system-core/SystemCorePage";

const queryClient = new QueryClient();

function ModulePlaceholder({ code, title, description }: { code: string; title: string; description: string }) {
  return (
    <section style={{ background: "var(--surface-elevated)", border: "1px solid var(--border)", borderRadius: 12, padding: 28 }}>
      <p className="font-technical" style={{ fontSize: 11, color: "var(--action)", margin: 0 }}>{code}</p>
      <h1 className="font-display" style={{ fontSize: 34, margin: "6px 0 8px" }}>{title}</h1>
      <p style={{ fontSize: 14, color: "var(--text-muted)", margin: 0 }}>{description}</p>
    </section>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<AppShell />}>
            <Route index element={<SystemCorePage />} />
            <Route path="/library" element={<ModulePlaceholder code="M01 · LIBRARY" title="Thư viện Nghiên cứu" description="Wave 2: tích hợp DOI/Crossref/OpenAlex và Literature Matrix." />} />
            <Route path="/workspace" element={<ModulePlaceholder code="M02 · WORKSPACE" title="Không gian Tài nguyên & Phản biện" description="Wave 1 (Lát cắt 2): Notebook Viewer, Versions và GVHD Review." />} />
            <Route path="/tasks" element={<ModulePlaceholder code="M03 · MANAGEMENT" title="Nhiệm vụ & Cột mốc" description="Wave 1 (Lát cắt 3): List/Board/Timeline và phân công nhóm." />} />
            <Route path="/calendar" element={<ModulePlaceholder code="M04 · CALENDAR" title="Lịch & Cuộc họp" description="Wave 3: Khảo sát lịch rảnh và biên bản họp." />} />
            <Route path="/notifications" element={<ModulePlaceholder code="M05 · NOTIFICATIONS" title="Trung tâm Thông báo" description="Wave 2: Hộp thư công việc và nhắc deadline." />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>
);
