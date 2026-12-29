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
