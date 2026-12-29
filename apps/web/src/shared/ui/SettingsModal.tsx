import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { NotificationPreferences, researchApi } from "../api/client";
import { MaterialIcon } from "./MaterialIcon";
import { DEFAULT_AVATARS, UserAvatar } from "./UserAvatar";

export type SettingsTab = "profile" | "preferences" | "notifications";

interface SettingsModalProps {
  open: boolean;
  initialTab?: SettingsTab;
  onClose: () => void;
  theme: "soft-matte" | "dark";
  onToggleTheme: () => void;
  sandbox: boolean;
  onToggleSandbox: (next: boolean) => void;
  onResetSandbox: () => void;
  displayName: string;
  email: string | null;
  avatarUrl?: string | null;
  userId?: string | null;
  initials: string;
  onSignOut: () => void;
}

export function SettingsModal({
  open,
  initialTab = "profile",
  onClose,
  theme,
  onToggleTheme,
  sandbox,
  onToggleSandbox,
  onResetSandbox,
  displayName,
  email,
  avatarUrl,
  userId,
  onSignOut,
}: SettingsModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setSaveNotice(null);
      setConfirmSignOut(false);
    }
  }, [open, initialTab]);

  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [open]);

  const prefs = useQuery({
    queryKey: ["notification-preferences"],
    queryFn: researchApi.getNotificationPreferences,
    enabled: open && tab === "notifications",
    retry: false,
  });

  const updatePrefsMut = useMutation({
    mutationFn: researchApi.updateNotificationPreferences,
    onSuccess: (updated) => {
      queryClient.setQueryData(["notification-preferences"], updated);
      setSaveNotice("Đã lưu thay đổi");
      window.setTimeout(() => setSaveNotice((curr) => (curr === "Đã lưu thay đổi" ? null : curr)), 2200);
    },
    onError: (err: Error) => {
      setSaveNotice(err.message || "Chưa lưu được tùy chọn");
    },
  });

  const updateAvatarMut = useMutation({
    mutationFn: (nextAvatarUrl: string | null) =>
      researchApi.syncProfile({ full_name: displayName, avatar_url: nextAvatarUrl }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["me", sandbox], updated);
      queryClient.setQueryData(["me"], updated);
      queryClient.invalidateQueries({ queryKey: ["me"] });
      setSaveNotice("Đã lưu ảnh đại diện");
      window.setTimeout(() => setSaveNotice((curr) => (curr === "Đã lưu ảnh đại diện" ? null : curr)), 2200);
    },
    onError: (err: Error) => {
      setSaveNotice(err.message || "Chưa lưu được ảnh đại diện");
    },
  });

  function handleUploadAvatar(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setSaveNotice("Vui lòng chọn tệp ảnh hợp lệ.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const dataUrl = canvas.toDataURL("image/webp", 0.86);
        updateAvatarMut.mutate(dataUrl);
        setAvatarPickerOpen(false);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function patchPref(patch: Partial<NotificationPreferences>) {
    const current: NotificationPreferences = prefs.data ?? {
      email_enabled: true,
      push_enabled: false,
      digest_frequency: "daily",
      quiet_hours_start: "22:00:00",
      quiet_hours_end: "07:30:00",
    };
    updatePrefsMut.mutate({ ...current, ...patch });
  }

  if (!open) return null;

  const pushPermission =
    typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported";

  return (
    <dialog
      ref={ref}
      className="ros-settings-dialog"
      aria-label="Cài đặt ResearchOS"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="ros-settings-shell">
        {/* Left Compact Settings Navigation */}
        <aside className="ros-settings-nav" aria-label="Danh mục cài đặt">
          <div className="px-2.5 pb-2">
            <div className="text-xs font-semibold text-[var(--text-primary)] truncate">{displayName}</div>
            <div className="text-[11px] text-[var(--text-secondary)] truncate">{email || "Chế độ dùng thử"}</div>
          </div>

          <button
            type="button"
            className="ros-settings-nav-btn"
            data-active={tab === "profile"}
            onClick={() => setTab("profile")}
          >
            <MaterialIcon name="home" size={16} />
            <span>Hồ sơ</span>
          </button>
          <button
            type="button"
            className="ros-settings-nav-btn"
            data-active={tab === "preferences"}
            onClick={() => setTab("preferences")}
          >
            <MaterialIcon name="workspace" size={16} />
            <span>Tùy chọn</span>
          </button>
          <button
            type="button"
            className="ros-settings-nav-btn"
            data-active={tab === "notifications"}
            onClick={() => setTab("notifications")}
          >
            <MaterialIcon name="notifications" size={16} />
            <span>Thông báo</span>
          </button>
        </aside>

        {/* Right Row-Based Settings Content */}
        <div className="ros-settings-body">
          <div className="ros-settings-head">
            <h2 className="text-lg font-bold m-0 text-[var(--text-primary)]">
              {tab === "profile" ? "Hồ sơ tài khoản" : tab === "preferences" ? "Tùy chọn hiển thị" : "Thông báo"}
            </h2>
            <div className="flex items-center gap-2">
              {saveNotice && (
                <span className="text-[11.5px] font-medium text-[var(--action-primary)]" role="status">
                  {saveNotice}
                </span>
              )}
              <button
                type="button"
                onClick={onClose}
                className="m04-icon-btn"
                aria-label="Đóng cài đặt"
                title="Đóng"
              >
                <MaterialIcon name="close" size={17} />
              </button>
            </div>
          </div>

          <div className="ros-settings-scroll">
            {tab === "profile" && (
              <div className="ros-settings-group">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <UserAvatar
                      name={displayName}
                      avatarUrl={avatarUrl}
                      seed={userId || email || displayName}
                      size={52}
                    />
                    <div className="min-w-0">
                      <strong className="text-sm font-semibold block text-[var(--text-primary)] truncate">{displayName}</strong>
                      <span className="text-xs text-[var(--text-secondary)] block truncate">
                        {email || "Đang dùng dữ liệu lưu tạm trên trình duyệt"}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      className="ros-btn-ghost !min-h-[30px] !py-1 !px-2.5 !text-xs"
                      aria-expanded={avatarPickerOpen}
                      onClick={() => setAvatarPickerOpen((v) => !v)}
                    >
                      {avatarPickerOpen ? "Đóng bộ chọn" : "Đổi avatar"}
                    </button>
                    <label className="ros-btn-ghost !min-h-[30px] !py-1 !px-2.5 !text-xs cursor-pointer">
                      <span>Tải ảnh lên</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => handleUploadAvatar(e.target.files?.[0])}
                      />
                    </label>
                  </div>
                </div>

                {avatarPickerOpen && (
                  <div className="p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--text-secondary)]">
                        Chọn một avatar mặc định (30 mẫu)
                      </span>
                      {avatarUrl && (
                        <button
                          type="button"
                          className="text-[11px] text-[var(--action-primary)] bg-transparent border-0 cursor-pointer underline"
                          onClick={() => updateAvatarMut.mutate(null)}
                        >
                          Khôi phục mặc định
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-6 sm:grid-cols-10 gap-2">
                      {DEFAULT_AVATARS.map((url, idx) => {
                        const selected = avatarUrl === url;
                        return (
                          <button
                            key={url}
                            type="button"
                            disabled={updateAvatarMut.isPending}
                            onClick={() => updateAvatarMut.mutate(url)}
                            aria-label={`Avatar mẫu ${idx + 1}`}
                            aria-pressed={selected}
                            className={`p-0.5 rounded-full border-2 bg-transparent cursor-pointer transition-transform hover:scale-105 ${
                              selected ? "border-[var(--action-primary)]" : "border-transparent"
                            }`}
                          >
                            <img src={url} alt="" className="w-9 h-9 rounded-full object-cover block" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="ros-settings-row">
                  <div>
                    <div className="ros-settings-label">Đăng xuất tài khoản</div>
                    <div className="ros-settings-desc">Kết thúc phiên làm việc hiện tại trên thiết bị này.</div>
                  </div>
                  {confirmSignOut ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <button type="button" className="ros-btn-ghost !min-h-[30px] !py-1 !px-2.5 !text-xs" onClick={() => setConfirmSignOut(false)}>
                        Hủy
                      </button>
                      <button type="button" className="ros-btn-primary !min-h-[30px] !py-1 !px-3 !text-xs" onClick={onSignOut}>
                        Xác nhận đăng xuất
                      </button>
                    </div>
                  ) : (
                    <button type="button" className="ros-btn-ghost !min-h-[32px] !py-1 !px-3 !text-xs shrink-0" onClick={() => setConfirmSignOut(true)}>
                      Đăng xuất
                    </button>
                  )}
                </div>
              </div>
            )}

            {tab === "preferences" && (
              <div className="ros-settings-group">
                <h3 className="ros-settings-sec-title">Giao diện &amp; Trải nghiệm</h3>
                <label className="ros-settings-row cursor-pointer">
                  <div>
                    <div className="ros-settings-label">Giao diện tối (Dark Matte)</div>
                    <div className="ros-settings-desc">Chuyển đổi giữa nền sáng Soft Matte và nền tối dịu mắt.</div>
                  </div>
                  <input
                    type="checkbox"
                    className="ros-switch"
                    checked={theme === "dark"}
                    onChange={() => {
                      onToggleTheme();
                      setSaveNotice("Đã cập nhật giao diện");
                    }}
                  />
                </label>

                <label className="ros-settings-row cursor-pointer">
                  <div>
                    <div className="ros-settings-label">Chế độ dùng thử (Lưu tạm)</div>
                    <div className="ros-settings-desc">Lưu dữ liệu thử nghiệm trên trình duyệt, không ghi vào hệ thống thật.</div>
                  </div>
                  <input
                    type="checkbox"
                    className="ros-switch"
                    checked={sandbox}
                    onChange={(e) => onToggleSandbox(e.target.checked)}
                  />
                </label>

                {sandbox && (
                  <div className="ros-settings-row">
                    <div>
                      <div className="ros-settings-label">Đặt lại dữ liệu dùng thử</div>
                      <div className="ros-settings-desc">Khôi phục toàn bộ dữ liệu mẫu ban đầu trên trình duyệt.</div>
                    </div>
                    <button
                      type="button"
                      className="ros-btn-ghost !min-h-[32px] !py-1 !px-3 !text-xs shrink-0"
                      onClick={() => {
                        onResetSandbox();
                        setSaveNotice("Đã khôi phục dữ liệu mẫu");
                      }}
                    >
                      Đặt lại
                    </button>
                  </div>
                )}
              </div>
            )}

            {tab === "notifications" && (
              <div className="space-y-6">
                <div className="ros-settings-group">
                  <h3 className="ros-settings-sec-title">Kênh nhận thông báo</h3>
                  <div className="ros-settings-row">
                    <div>
                      <div className="ros-settings-label">Trong ứng dụng</div>
                      <div className="ros-settings-desc">Hiển thị trực tiếp tại mục Hộp thư khi có yêu cầu hoặc cập nhật mới.</div>
                    </div>
                    <input type="checkbox" className="ros-switch" checked readOnly aria-label="Thông báo trong ứng dụng" />
                  </div>

                  <label className="ros-settings-row cursor-pointer">
                    <div>
                      <div className="ros-settings-label">Email</div>
                      <div className="ros-settings-desc">Nhận email khi có lời mời, yêu cầu phản biện hoặc bản tin định kỳ.</div>
                    </div>
                    <input
                      type="checkbox"
                      className="ros-switch"
                      checked={prefs.data?.email_enabled ?? true}
                      onChange={(e) => patchPref({ email_enabled: e.target.checked })}
                    />
                  </label>

                  <label className="ros-settings-row cursor-pointer">
                    <div>
                      <div className="ros-settings-label">Thông báo đẩy trình duyệt</div>
                      <div className="ros-settings-desc">
                        Trạng thái quyền trình duyệt: {pushPermission === "granted" ? "Đã cấp" : pushPermission === "denied" ? "Bị chặn" : "Chưa cấp"}.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      className="ros-switch"
                      checked={Boolean(prefs.data?.push_enabled) && pushPermission === "granted"}
                      onChange={(e) => patchPref({ push_enabled: e.target.checked })}
                    />
                  </label>
                </div>

                <div className="ros-settings-group">
                  <h3 className="ros-settings-sec-title">Bản tin nghiên cứu &amp; Giờ yên tĩnh</h3>
                  <div className="ros-settings-row">
                    <div>
                      <div className="ros-settings-label">Tần suất nhận bản tin</div>
                      <div className="ros-settings-desc">Chọn nhịp độ tổng hợp các hoạt động nghiên cứu vào Hộp thư.</div>
                    </div>
                    <select
                      aria-label="Tần suất nhận bản tin"
                      value={prefs.data?.digest_frequency ?? "daily"}
                      onChange={(e) => patchPref({ digest_frequency: e.target.value as NotificationPreferences["digest_frequency"] })}
                      className="ros-input !w-auto min-w-[160px] !min-h-[32px] !py-1 !text-xs shrink-0"
                    >
                      <option value="realtime">Ngay lập tức</option>
                      <option value="daily">Hằng ngày</option>
                      <option value="weekly">Hằng tuần</option>
                      <option value="off">Tạm tắt</option>
                    </select>
                  </div>

                  <div className="ros-settings-row">
                    <div>
                      <div className="ros-settings-label">Khung giờ yên tĩnh</div>
                      <div className="ros-settings-desc">Tạm ngưng gửi nhắc nhở ngoài giờ làm việc trong khoảng thời gian này.</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="time"
                        aria-label="Bắt đầu giờ yên tĩnh"
                        value={(prefs.data?.quiet_hours_start ?? "22:00:00").slice(0, 5)}
                        onChange={(e) => patchPref({ quiet_hours_start: `${e.target.value}:00` })}
                        className="ros-input !w-auto !min-h-[32px] !py-1 !text-xs"
                      />
                      <span className="text-xs text-[var(--text-secondary)]">–</span>
                      <input
                        type="time"
                        aria-label="Kết thúc giờ yên tĩnh"
                        value={(prefs.data?.quiet_hours_end ?? "07:30:00").slice(0, 5)}
                        onChange={(e) => patchPref({ quiet_hours_end: `${e.target.value}:00` })}
                        className="ros-input !w-auto !min-h-[32px] !py-1 !text-xs"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
