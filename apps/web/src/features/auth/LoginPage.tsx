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
      setStatus("Chưa cấu hình VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY trong .env.");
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
      // retry in AppShell
    }
    setLoading(false);
    navigate("/");
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12">
      {/* Left Split — Editorial Split × The Unfolding Book */}
      <section className="lg:col-span-7 bg-[#2A28AD] text-[#F6FBFA] p-8 sm:p-14 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#151525] relative overflow-hidden">
        <div className="font-technical text-xs tracking-widest text-[#FBF09E] uppercase">
          ResearchOS · The Poetry of Logic
        </div>

        <div className="my-10 max-w-xl">
          <div className="rounded-2xl bg-[#151525] border border-[#F6FBFA]/20 p-6 mb-8 shadow-2xl">
            <svg viewBox="0 0 380 200" className="w-full h-44" aria-hidden="true">
              <path d="M50 0V200 M120 0V200 M190 0V200 M260 0V200 M330 0V200 M0 50H380 M0 100H380 M0 150H380" stroke="#F6FBFA" strokeOpacity="0.08" strokeWidth="1" />
              {/* Unfolding Book Pages */}
              <path d="M60 165 L190 135 L190 42 L60 72 Z" fill="#222174" stroke="#F6FBFA" strokeWidth="1.75" />
              <path d="M320 165 L190 135 L190 42 L320 72 Z" fill="#45214D" stroke="#F6FBFA" strokeWidth="1.75" />
              {/* Surreal Tech Orbit & Sphere */}
              <circle cx="190" cy="86" r="28" fill="#E23D8B" />
              <ellipse cx="190" cy="86" rx="95" ry="26" transform="rotate(-14 190 86)" fill="none" stroke="#5DEA90" strokeWidth="2.5" />
              <rect x="275" y="28" width="20" height="20" transform="rotate(45 285 38)" fill="#FBF09E" />
              <circle cx="94" cy="128" r="8" fill="#5DEA90" />
            </svg>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl font-bold leading-tight m-0">
            There is beauty in understanding.
          </h1>
          <p className="text-sm sm:text-base text-[#E0E7FF] leading-relaxed mt-4">
            Không gian quản lý tài nguyên, dữ liệu, mã nguồn và phản biện học thuật dành cho nhóm nghiên cứu và giảng viên hướng dẫn.
          </p>
        </div>

        <div className="flex items-center justify-between font-technical text-[11px] text-[#5DEA90]">
          <span>INVITE-ONLY ACCESS · V1.0</span>
          <span className="text-[#F6FBFA]/60">SURREAL TECH · ELECTRIC POETRY 2.0</span>
        </div>
      </section>

      {/* Right Split — Clean Auth Form */}
      <main className="lg:col-span-5 bg-[var(--surface)] flex items-center justify-center p-8 sm:p-12">
        <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-5">
          <div>
            <p className="font-technical text-[11px] uppercase tracking-wider text-[var(--action)] mb-1">Đăng nhập nội bộ</p>
            <h2 className="font-display text-3xl font-bold m-0">Chào mừng trở lại</h2>
            <p className="text-xs text-[var(--text-muted)] mt-1.5">
              Sử dụng tài khoản đã được cấp quyền qua Supabase Auth.
            </p>
          </div>

          <div className="space-y-3.5">
            <label className="block text-xs font-semibold space-y-1.5">
              <span>Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="researcher@university.edu.vn"
                className="ros-input"
              />
            </label>

            <label className="block text-xs font-semibold space-y-1.5">
              <span>Mật khẩu</span>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="ros-input"
              />
            </label>
          </div>

          <button type="submit" disabled={loading} className="ros-btn-primary w-full !py-2.5">
            {loading ? "Đang xác thực..." : "Vào không gian nghiên cứu →"}
          </button>

          {!isSupabaseConfigured && (
            <p className="font-technical text-[11px] text-[var(--text-muted)] bg-[var(--surface-elevated)] p-2.5 rounded-lg border border-[var(--border-subtle)]">
              Chưa phát hiện biến VITE_SUPABASE_* trong .env.
            </p>
          )}
          {status && (
            <p className="text-xs p-2.5 rounded-lg bg-[#E23D8B]/10 border border-[#E23D8B] text-[#E23D8B]">
              {status}
            </p>
          )}
        </form>
      </main>
    </div>
  );
}
