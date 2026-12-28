import { FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";
import { researchApi } from "../../shared/api/client";
import { setSandboxEnabled } from "../../shared/api/localSandbox";
import { isSupabaseConfigured, supabase } from "../../shared/api/supabase";

export function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [unfold, setUnfold] = useState(() => sessionStorage.getItem("ros-unfold-seen") !== "1");
  useEffect(() => {
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.removeAttribute("data-atmosphere");
    sessionStorage.setItem("ros-unfold-seen", "1");
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabase) { setStatus("Chưa kết nối dịch vụ đăng nhập. Hãy liên hệ người quản trị."); return; }
    setLoading(true); setStatus(null);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) { setStatus("Không đăng nhập được. Kiểm tra email và mật khẩu rồi thử lại."); return; }
      try { await researchApi.syncAuth(); } catch { /* Existing API sync behavior; keep session. */ }
      navigate("/");
    } catch { setStatus("Không thể kết nối dịch vụ đăng nhập. Vui lòng thử lại."); }
    finally { setLoading(false); }
  }

  return (
    <div className="folio-login">
      <section className="folio-login-art" aria-label="The Poetry of Logic">
        <div className="folio-login-mark">ResearchOS<span className="folio-mark-dot" /></div>
        <div className={"folio-unfold " + (unfold ? "folio-unfold-play" : "")}>
          <img src="/art/unfolding-folio.webp" alt="" className="folio-login-image" />
        </div>
        <div className="folio-login-caption">
          <h1>Tri thức bắt đầu<br />từ một <em>câu hỏi.</em></h1>
          <p>Không gian dành cho những người luôn muốn hiểu thêm.</p>
        </div>
        {unfold && <button className="folio-skip" type="button" onClick={() => setUnfold(false)}>Bỏ qua chuyển động</button>}
      </section>
      <main className="folio-login-main">
        <div className="folio-login-smallmark">ResearchOS</div>
        <form onSubmit={handleSubmit} className="folio-login-form">
          <h2>Chào mừng<br />trở lại.</h2>
          <p className="folio-muted">Đăng nhập để tiếp tục nghiên cứu cùng nhóm của bạn.</p>
          <div className="folio-login-fields">
            <label>Email<input autoComplete="email" type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="Email của bạn" /></label>
            <label>Mật khẩu
              <div className="folio-password"><input autoComplete="current-password" type={visible ? "text" : "password"} required value={password} onChange={e => setPassword(e.target.value)} placeholder="Mật khẩu" /><button type="button" onClick={() => setVisible(v => !v)}>{visible ? "Ẩn" : "Hiện"}</button></div>
            </label>
            <button className="folio-primary folio-login-submit" type="submit" disabled={loading}>{loading ? "Đang đăng nhập…" : "Đăng nhập"}<MaterialIcon name="arrow" size={22}/></button>
            <button
              type="button"
              className="ros-btn-ghost w-full justify-center !mt-2"
              onClick={() => {
                setSandboxEnabled(true);
                navigate("/");
              }}
            >
              Dùng thử Chế độ Lưu tạm (Local Preview)
            </button>
          </div>
          {status && <p role="alert" className="folio-form-error">{status}</p>}
          {!isSupabaseConfigured && !status && <p className="folio-form-error" role="status">Dịch vụ đăng nhập chưa được cấu hình trong môi trường này.</p>}
          <p className="folio-login-note">Chưa có tài khoản? Liên hệ người phụ trách đề tài.</p>
        </form>
        <div className="folio-login-foot">The Poetry of Logic</div>
      </main>
    </div>
  );
}
