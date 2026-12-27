import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { researchApi } from "../../shared/api/client";
import { isSupabaseConfigured, supabase } from "../../shared/api/supabase";

export function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabase) {
      setStatus("Chưa cấu hình VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY trong apps/web/.env.");
      return;
    }
    setLoading(true);
    setStatus(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setLoading(false);
      setStatus(error.message);
      return;
    }
    try {
      await researchApi.syncAuth();
    } catch {
      // Backend sync will retry on AppShell load
    }
    setLoading(false);
    navigate("/");
  }

  return (
    <div style={{ minHeight: "100vh", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))" }}>
      <section
        style={{
          background: "var(--brand-electric-navy)",
          color: "var(--brand-vapour)",
          padding: "48px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          borderRight: "1px solid var(--brand-deep-ink)",
        }}
      >
        <div className="font-technical" style={{ fontSize: 12, letterSpacing: "0.08em", color: "var(--brand-electric-yellow)" }}>
          RESEARCHOS · INVITE-ONLY
        </div>

        <div style={{ maxWidth: 480 }}>
          <svg viewBox="0 0 320 200" style={{ width: "100%", maxWidth: 340, marginBottom: 28 }} aria-hidden="true">
            <rect x="0" y="0" width="320" height="200" rx="12" fill="#151525" />
            <path d="M50 165 L160 140 L160 45 L50 70 Z" fill="#222174" stroke="#F6FBFA" strokeWidth="1.5" />
            <path d="M270 165 L160 140 L160 45 L270 70 Z" fill="#45214D" stroke="#F6FBFA" strokeWidth="1.5" />
            <circle cx="160" cy="88" r="24" fill="#E23D8B" />
            <ellipse cx="160" cy="88" rx="76" ry="22" transform="rotate(-14 160 88)" fill="none" stroke="#5DEA90" strokeWidth="2" />
            <rect x="228" y="34" width="16" height="16" transform="rotate(45 236 42)" fill="#FBF09E" />
          </svg>

          <h1 className="font-display" style={{ fontSize: 44, lineHeight: 1.1, margin: 0 }}>
            The Poetry of Logic
          </h1>
          <p style={{ fontSize: 15, lineHeight: 1.6, color: "#E0E7FF", marginTop: 14 }}>
            Không gian quản lý tài nguyên, dữ liệu và cộng tác nghiên cứu khoa học. There is beauty in understanding.
          </p>
        </div>

        <div className="font-technical" style={{ fontSize: 11, color: "var(--brand-digital-mint)" }}>
          V1.0 · INTERNAL RESEARCH WORKSPACE
        </div>
      </section>

      <main
        style={{
          background: "var(--surface)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "40px 24px",
        }}
      >
        <form onSubmit={handleSubmit} style={{ width: "100%", maxWidth: 380, display: "flex", flexDirection: "column", gap: 18 }}>
          <div>
            <h2 className="font-display" style={{ fontSize: 32, margin: 0 }}>Đăng nhập ResearchOS</h2>
            <p style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 6 }}>
              Sử dụng tài khoản nội bộ đã được cấp quyền qua Supabase Auth.
            </p>
          </div>

          <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13, fontWeight: 500 }}>
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="researcher@university.edu.vn"
              style={{
                padding: "10px 12px",
                borderRadius: 8,
                border: "1px solid var(--border)",
                background: "var(--surface-elevated)",
                color: "var(--text)",
              }}
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13, fontWeight: 500 }}>
            Mật khẩu
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{
                padding: "10px 12px",
                borderRadius: 8,
                border: "1px solid var(--border)",
                background: "var(--surface-elevated)",
                color: "var(--text)",
              }}
            />
          </label>

          <button
            type="submit"
            disabled={loading}
            style={{
              padding: "11px 16px",
              borderRadius: 8,
              border: "1px solid var(--border)",
              background: "var(--action)",
              color: "var(--on-action)",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {loading ? "Đang xác thực..." : "Đăng nhập"}
          </button>

          {!isSupabaseConfigured && (
            <p className="font-technical" style={{ fontSize: 11, color: "var(--text-muted)" }}>
              Chưa cấu hình biến môi trường VITE_SUPABASE_* trong apps/web/.env.
            </p>
          )}
          {status && <p style={{ fontSize: 13, margin: 0 }}>{status}</p>}
        </form>
      </main>
    </div>
  );
}
