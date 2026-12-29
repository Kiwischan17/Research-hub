import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { isSandboxAllowed, setSandboxEnabled } from "../../shared/api/localSandbox";
import { isSupabaseConfigured, supabase } from "../../shared/api/supabase";

export function LoginPage() {
  const navigate = useNavigate();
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

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active && data.session) {
        navigate("/", { replace: true });
      }
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) {
        navigate("/", { replace: true });
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [navigate]);

  async function handleGoogleSignIn() {
    if (!supabase) {
      setStatus("Chưa kết nối dịch vụ đăng nhập. Hãy liên hệ người quản trị.");
      return;
    }
    setLoading(true);
    setStatus(null);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (error) {
        setStatus("Không thể khởi tạo đăng nhập Google. Vui lòng thử lại.");
        setLoading(false);
      }
    } catch {
      setStatus("Không thể kết nối dịch vụ đăng nhập. Vui lòng thử lại.");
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
        <div className="ros-auth-form">
          <div className="ros-auth-heading">
            <h1>Đăng nhập</h1>
            <p>Sử dụng tài khoản Google chính thức để truy cập ResearchOS.</p>
          </div>

          <div className="ros-auth-fields">
            <button
              type="button"
              className="ros-auth-submit flex items-center justify-center gap-2.5"
              onClick={handleGoogleSignIn}
              disabled={loading || !isSupabaseConfigured}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="currentColor" d="M21.35 11.1h-9.17v2.98h5.27c-.23 1.48-1.69 4.35-5.27 4.35-3.17 0-5.76-2.62-5.76-5.85s2.59-5.85 5.76-5.85c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.8 4.21 14.7 3.3 12.18 3.3 7.05 3.3 2.9 7.45 2.9 12.58s4.15 9.28 9.28 9.28c5.36 0 8.92-3.77 8.92-9.08 0-.61-.07-1.08-.15-1.68z" />
              </svg>
              <span>{loading ? "Đang chuyển hướng tới Google…" : "Tiếp tục với Google"}</span>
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

          <p className="ros-auth-note">ResearchOS không yêu cầu hoặc lưu trữ mật khẩu Google của bạn.</p>
        </div>
      </main>
    </div>
  );
}
