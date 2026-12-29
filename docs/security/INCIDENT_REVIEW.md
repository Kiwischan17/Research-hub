# POEL — Incident Review: Google Safe Browsing Warning & Unconfigured Login

**Ngày rà soát:** 2026-12-30  
**Đối tượng sự cố:** URL nhánh preview `https://researchos-web-beta-git-design-my-space-toolkit-kiwichan-17.vercel.app`

---

## 1. Dòng thời gian & Truy xuất chính xác Commit / Deployment

- **Commit cũ bị gắn cờ:** `704a3dbd765145c27725f928d3da746351434765` (*"Update tsconfig.tsbuildinfo"*, nhánh `design/my-space-toolkit`).
- **Deployment tương ứng trên Vercel:** `dpl_G43yipj2roEEJoCJoGLhhvEt95DF` (`target: null` — Preview deployment trên project `researchos-web-beta`).
- **Bản sửa đổi sau sự cố:**
  - `e810c7f` (*"feat(auth): replace password form with official Google OAuth via Supabase"*).
  - `8c3be3d` (nhánh `main`, hợp nhất tính năng sạch + bỏ Sandbox UI, triển khai tại `https://poel-lab.vercel.app`).

---

## 2. Kiểm tra luồng nhập mật khẩu ở bản cũ (`704a3dbd`)

Kiểm tra trực tiếp mã nguồn `git show 704a3dbd:apps/web/src/features/auth/LoginPage.tsx`:
1. **Khi Supabase đã cấu hình:** Form gọi duy nhất `supabase.auth.signInWithPassword({ email, password })` qua HTTPS tới Supabase Auth.
2. **Khi Supabase chưa cấu hình (`!supabase`):** `handleSubmit` kiểm tra `if (!supabase)` ở dòng 28 và thoát sớm (`return`), **không gửi request mạng nào**.
3. **Lưu trữ & Log:** Mật khẩu chỉ giữ trong React state cục bộ (`useState("")`); **không** lưu vào `localStorage`/`sessionStorage`/`cookie`, **không** ghi `console.log`, **không** gửi tới backend `apps/api` hay bên thứ ba nào ngoài Supabase Auth.

---

## 3. Phân tách Kết luận đã xác minh vs. Giả thuyết

- **Đã xác minh (Verified):**
  1. Lỗi *"Dịch vụ đăng nhập chưa được cấu hình"* xảy ra do `VITE_SUPABASE_URL` và `VITE_SUPABASE_PUBLISHABLE_KEY` chỉ được cấu hình cho target `Production`, thiếu target `Preview` trên bản `dpl_G43yipj2roEEJoCJoGLhhvEt95DF`.
  2. Mã nguồn và dependencies sạch (`npm audit`: 0 lỗ hổng; không có `eval`, `document.write`, hay endpoint thu thập mật khẩu trái phép).
  3. Hiện tại tên miền cũ `researchos-web-beta.vercel.app` trả **`404`**, còn `researchos-web-beta-git-design-my-space-toolkit-kiwichan-17.vercel.app` trả **`302` → `vercel.com/sso-api`** (không phục vụ nội dung công khai).
- **Giả thuyết chưa thể chứng minh 100% từ phía Google (Hypothesis):**
  - Chrome/Google Safe Browsing không công bố lý do nội bộ từng URL, nhưng nhiều khả năng bộ lọc heuristic tự động đã gắn cờ do sự kết hợp: **subdomain preview dài trên tên miền công cộng `.vercel.app` + form `<input type="password">` + trạng thái cấu hình chưa hoàn chỉnh lúc truy cập**.

---

## 4. Hành động khắc phục & Phòng ngừa

1. Loại bỏ hoàn toàn `<input type="password">` và `signInWithPassword`, chuyển sang **Google OAuth chính thức qua Supabase** (`e810c7f`).
2. Chuyển tên miền chính thức sang **`https://poel-lab.vercel.app`** (gắn từ `main` `8c3be3d`) và bật **`ssoProtection: { deploymentType: "all" }`** để chặn truy cập công khai ngoài ý muốn.
3. Khuyến nghị xóa các preview deployment cũ của nhánh `design/my-space-toolkit` trên Vercel nếu muốn URL preview cũ trả `404` hoàn toàn, và gửi yêu cầu xem xét lại tại `https://safebrowsing.google.com/safebrowsing/report_error/`.

---

## 5. Danh sách đối chiếu các Deployment trên `researchos-web-beta` (lưu trước khi xóa)

- **Bản chính thức đang giữ nguyên (KHÔNG xóa):** `dpl_9RTqf8GWuvSQXmbgjGQH1Fia8esK` (`target=production`, nhánh `main`, commit `8c3be3d`, phục vụ `https://poel-lab.vercel.app`).
- **Bản bị Google Safe Browsing gắn cờ:** `dpl_G43yipj2roEEJoCJoGLhhvEt95DF` (`target=Preview`, nhánh `design/my-space-toolkit`, commit `704a3db`, `url=researchos-web-beta-ms7fsteqv-kiwichan-17.vercel.app`).
- **Toàn bộ 11 deployment thuộc nhánh `design/my-space-toolkit` dự kiến xóa (giữ nguyên nhánh & lịch sử trên GitHub):**

| Deployment ID | Target | State | Commit | Thời gian (UTC) | URL nội bộ Vercel |
|---|---|---|---|---|---|
| `dpl_AMhC4bkeGFTLVnBmWmpKqC6cJxFX` | Preview | READY | `6f0bb31` | 2026-12-29 19:45:59 | `researchos-web-beta-acmbjnbdv-kiwichan-17.vercel.app` |
| `dpl_5eJvQNknoTG2wFUeuKaSkJDAvAtX` | Production (cũ) | READY | `e810c7f` | 2026-12-29 19:18:54 | `researchos-web-beta-fl43g6m8e-kiwichan-17.vercel.app` |
| `dpl_Aq41ArpSr6t17YBMLTWUoaewXwDH` | Preview | READY | `e810c7f` | 2026-12-29 19:18:43 | `researchos-web-beta-15vah8q1c-kiwichan-17.vercel.app` |
| `dpl_4wErGoLnFY6oVYe1JEBH8CCoPHJk` | Production (cũ) | READY | `7d767f2` | 2026-12-29 19:04:18 | `researchos-web-beta-j63cqv9or-kiwichan-17.vercel.app` |
| `dpl_fQSaRueA42J98YD2m8CjvgLxaN29` | Production (cũ) | READY | `7d767f2` | 2026-12-29 18:59:08 | `researchos-web-beta-5rpnutb6b-kiwichan-17.vercel.app` |
| **`dpl_G43yipj2roEEJoCJoGLhhvEt95DF`** | **Preview (bị gắn cờ)** | **READY** | **`704a3db`** | **2026-12-29 18:58:38** | **`researchos-web-beta-ms7fsteqv-kiwichan-17.vercel.app`** |
| `dpl_7hPEpaDRAMsb8f71jzgENPD1qH9D` | Production (cũ) | READY | `7d767f2` | 2026-12-29 18:58:23 | `researchos-web-beta-76aeefywx-kiwichan-17.vercel.app` |
| `dpl_F6TnyCjtakmY3ESMsdKoquNkYHeX` | Production (cũ) | READY | `7d767f2` | 2026-12-29 17:47:13 | `researchos-web-beta-cmzspcxht-kiwichan-17.vercel.app` |
| `dpl_9WhaLY3n7NuMDVThXnvA6mDZLhrp` | Preview | READY | `7d767f2` | 2026-12-29 17:47:02 | `researchos-web-beta-4645gd9vg-kiwichan-17.vercel.app` |
| `dpl_Fe6ZTQLo1Snv8iEHKn8A5F9cRJ5N` | Preview | READY | `451e1e5` | 2026-12-29 17:44:44 | `researchos-web-beta-o8gkjn54a-kiwichan-17.vercel.app` |
| `dpl_wHX8yzZQibdfNhqKr2L9DkLn4reQ` | Production (cũ) | READY | `8f29056` | 2026-12-29 17:34:34 | `researchos-web-beta-j26131dxx-kiwichan-17.vercel.app` |

---

## 6. Bằng chứng xác minh sau khi xóa (Post-Cleanup Verification)

- **Thời điểm xác minh:** 2026-12-30 04:03 (ICT) / 2026-12-29 21:03 (UTC)
- **Kết quả kiểm tra `list_deployments` trên `researchos-web-beta`:** Toàn bộ 11 deployment thuộc nhánh `design/my-space-toolkit` (bao gồm `dpl_G43yipj2roEEJoCJoGLhhvEt95DF`) đã bị xóa khỏi Vercel; nhánh GitHub và lịch sử Git vẫn giữ nguyên.
- **Kết quả kiểm tra HTTP trực tiếp (không xác thực):**
  - `https://researchos-web-beta-git-design-my-space-toolkit-kiwichan-17.vercel.app` → **`404 Not Found`**
  - `https://researchos-web-beta-ms7fsteqv-kiwichan-17.vercel.app` → **`404 Not Found`**
  - `https://researchos-web-beta.vercel.app` → **`404 Not Found`**
  - `https://poel-lab.vercel.app` → **`302` → `vercel.com/sso-api`** (POEL giữ nguyên, khóa an toàn bởi Vercel SSO)
  - `https://poel-lab-api.vercel.app/api/v1/health` → **`200 OK`** (`{"status":"ok","service":"researchos-api","version":"0.3.0"}`)
- **Trạng thái tổng thể:** Đã hoàn tất thu hồi URL cũ, đổi mật khẩu + bật 2FA Google, gửi yêu cầu Google Safe Browsing xem xét lại và lưu bằng chứng đối chiếu.

