import { FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { researchApi } from "../../shared/api/client";
import { isSandboxAllowed, setSandboxEnabled } from "../../shared/api/localSandbox";
import { isSupabaseConfigured, supabase } from "../../shared/api/supabase";

export function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [theme, setTheme] = useState<"soft-matte" | "dark">(() => {
    const saved = localStorage.getItem("ros-theme");
    return saved === "dark" ? "dark" : "soft-matte";
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("ros-theme", theme);
    document.documentElement.removeAttribute("data-atmosphere");
  }, [theme]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabase) {
      setStatus("Chưa kết nối dịch vụ đăng nhập. Hãy liên hệ người quản trị.");
      return;
    }
    setLoading(true);
    setStatus(null);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setStatus("Không đăng nhập được. Kiểm tra email và mật khẩu rồi thử lại.");
        return;
      }
      try {
        await researchApi.syncAuth();
      } catch {
        // Existing API sync behavior; keep session.
      }
      navigate("/");
    } catch {
      setStatus("Không thể kết nối dịch vụ đăng nhập. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="ros-auth-shell">
      <header className="ros-auth-header">
        <div className="ros-auth-brand">
          <span>ResearchOS</span>
          <span className="ros-auth-dot" aria-hidden="true" />
        </div>
        <button
          type="button"
          className="ros-icon-btn ros-icon-btn--sm"
          onClick={() => setTheme((t) => (t === "soft-matte" ? "dark" : "soft-matte"))}
          aria-label={theme === "soft-matte" ? "Chuyển sang giao diện tối" : "Chuyển sang giao diện sáng"}
          title={theme === "soft-matte" ? "Giao diện tối (Electric Poetry 2.0)" : "Giao diện sáng (Academic Pastel)"}
        >
          {theme === "soft-matte" ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
            </svg>
          )}
        </button>
      </header>

      <main className="ros-auth-main">
        <form onSubmit={handleSubmit} className="ros-auth-form" noValidate={false}>
          <div className="ros-auth-heading">
            <h1>Đăng nhập</h1>
            <p>Chào mừng bạn trở lại.</p>
          </div>

          <div className="ros-auth-fields">
            <label className="ros-auth-label">
              <span>Email</span>
              <input
                className="ros-auth-input"
                autoComplete="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Nhập địa chỉ email"
              />
            </label>

            <label className="ros-auth-label">
              <span>Mật khẩu</span>
              <div className="ros-auth-password">
                <input
                  className="ros-auth-input"
                  autoComplete="current-password"
                  type={visible ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu"
                />
                <button
                  type="button"
                  className="ros-auth-toggle-pw"
                  onClick={() => setVisible((v) => !v)}
                  aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                >
                  {visible ? "Ẩn" : "Hiện"}
                </button>
              </div>
            </label>

            <button className="ros-auth-submit" type="submit" disabled={loading}>
              {loading ? "Đang đăng nhập…" : "Đăng nhập"}
            </button>
          </div>

          {isSandboxAllowed() && (
            <>
              <div className="ros-auth-divider" aria-hidden="true">
                <span>hoặc</span>
              </div>

              <button
                type="button"
                className="ros-auth-secondary"
                onClick={() => {
                  setSandboxEnabled(true);
                  navigate("/");
                }}
              >
                Dùng thử bằng dữ liệu lưu tạm
              </button>
            </>
          )}

          {status && (
            <p role="alert" className="ros-auth-error">
              {status}
            </p>
          )}
          {!isSupabaseConfigured && !status && (
            <p role="status" className="ros-auth-error">
              Dịch vụ đăng nhập chưa được cấu hình trong môi trường này.
            </p>
          )}

          <p className="ros-auth-note">Cần tài khoản? Liên hệ người phụ trách đề tài.</p>
        </form>
      </main>
    </div>
  );
}
