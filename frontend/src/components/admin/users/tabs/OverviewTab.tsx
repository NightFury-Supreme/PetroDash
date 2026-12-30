import React, { useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { InfoRow } from "@/components/admin/users/AdminInfoRow";
import { UserAvatar, RankBadge } from "@/components/ui";
import { User, ShieldCheck, Coins, Camera, Mail } from "lucide-react";
import { useTranslations } from "next-intl";
import { RoleSelectDropdown } from "./RoleSelectDropdown";
import { AvatarUploadDrawer } from "@/components/profile";
import { adminUsersApi } from "@/utils/api/adminUsers";
import { extractApiErrorCode } from "@/utils/api/parseApiError";

export interface AdminUserFormData {
  id?: string;
  firstName?: string;
  lastName?: string;
  username?: string;
  email?: string;
  role?: string;
  coins?: number;
  profilePicture?: string;
  emailVerified?: boolean;
  [key: string]: unknown;
}

export type AdminOverviewDraft = string | number | { first?: string; last?: string };

interface OverviewTabProps {
  userForm: AdminUserFormData;
  setUserForm: React.Dispatch<React.SetStateAction<AdminUserFormData>>;
  userId: string;
  onUpdateUser: (payload: Record<string, unknown>) => Promise<unknown>;
  onUpdateRole: (newRole: string) => Promise<unknown>;
  onCheckUsername?: (username: string, signal?: AbortSignal) => Promise<{ available: boolean }>;
  onRefresh?: () => void;
  readOnly?: boolean;
}

export function OverviewTab({
  userForm,
  setUserForm,
  userId,
  onUpdateUser,
  onUpdateRole,
  onCheckUsername,
  readOnly = false,
}: OverviewTabProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<AdminOverviewDraft>("");
  const [showAvatarDrawer, setShowAvatarDrawer] = useState(false);
  const { showSuccess, showError } = useToast();
  const t = useTranslations('admin.users');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');

  const beginEdit = (field: string) => {
    setEditing(field);
    if (field === 'name') setDraft({ first: userForm.firstName || '', last: userForm.lastName || '' });
    else if (field === 'role') setDraft(userForm.role || 'user');
    else if (field === 'coins') setDraft(userForm.coins || 0);
    else setDraft(String(userForm[field] || ''));
  };

  const cancelEdit = () => {
    setEditing(null);
    setDraft("");
  };

  const saveEdit = async () => {
    if (!editing) return false;
    try {
      let payload: Record<string, unknown> = {};
      if (editing === 'name') {
        const d = typeof draft === 'object' ? draft : {};
        payload = { firstName: d.first, lastName: d.last };
      } else if (editing === 'coins') {
        const parsed = Number(draft);
        if (!Number.isFinite(parsed) || parsed < 0) {
          showError(tErrorBackend.has('ERR_INVALID_PAYLOAD') ? tErrorBackend('ERR_INVALID_PAYLOAD') : tCommon('error'));
          return false;
        }
        payload = { coins: parsed };
      } else {
        payload = { [editing]: draft };
      }

      await onUpdateUser(payload);
      setUserForm((prev) => ({ ...prev, ...payload }));
      setEditing(null);
      return true;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : tCommon('error');
      showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : msg);
      return false;
    }
  };

  const handleRoleChange = async (newRole: string) => {
    try {
      await onUpdateRole(newRole);
      showSuccess(t('roleUpdated'));
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : tCommon('error');
      showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : msg);
      throw e;
    }
  };

  const customInputCls =
    "h-9 w-full rounded-lg border bg-surface-1 px-3 text-sm text-fg-secondary outline-none focus:ring-1 transition-all border-[#FF5722]/50 focus:ring-[#FF5722]/50";

  const valueOrNotSet = userForm.username || t('notSet');

  return (
    <div className="space-y-8">
      <section>
        <div className="mb-4 sm:mb-5">
          <h3 className="text-xl font-semibold tracking-tight text-foreground">{t('overview')}</h3>
          <p className="mt-1.5 text-sm text-fg-dim">{t('overviewDesc')}</p>
        </div>

        <div className="divide-y divide-foreground/[0.06]">
          <InfoRow
            icon={
              <UserAvatar
                  src={userForm.profilePicture}
                  username={userForm.firstName || userForm.username}
                  email={userForm.email}
                  size={52}
                  rounded="full"
                  className="w-[52px] h-[52px] border-none ring-0 outline-none"
                  fallbackIcon={<Camera size={22} />}
                />
            }
            label={t('avatar')}
            description={t('avatarDesc')}
            value={userForm.profilePicture ? null : t('notSet')}
            editing={false}
            field="avatar"
            hideEditButton={readOnly}
            onEdit={readOnly ? undefined : () => setShowAvatarDrawer(true)}
          />
          <InfoRow
            icon={<User size={14} />}
            label={t('username')}
            description={t('usernameDesc')}
            value={valueOrNotSet}
            editing={!readOnly && editing === "username"}
            draft={draft}
            field="username"
            hideEditButton={readOnly}
            onEdit={() => beginEdit("username")}
            onCancel={cancelEdit}
            onSave={saveEdit}
            onCheckUsername={onCheckUsername}
            customEdit={
              <input
                autoFocus
                aria-label={t('username')}
                value={typeof draft === 'string' ? draft : ''}
                onChange={(e) => setDraft(e.target.value)}
                className={customInputCls}
              />
            }
          />
          <InfoRow
            icon={<User size={14} />}
            label={t('fullName')}
            description={t('fullNameDesc')}
            value={
              `${userForm.firstName || ""} ${userForm.lastName || ""}`.trim() ||
              t('notSet')
            }
            editing={!readOnly && editing === "name"}
            draft={draft}
            field="name"
            hideEditButton={readOnly}
            onEdit={() => beginEdit("name")}
            onCancel={cancelEdit}
            onSave={saveEdit}
            customEdit={
              <div className="flex flex-col sm:flex-row w-full gap-2">
                <input
                  autoFocus
                  value={(typeof draft === 'object' ? draft : null)?.first || ''}
                  onChange={(e) => setDraft({ ...(typeof draft === 'object' ? draft : null), first: e.target.value })}
                  placeholder={t('firstName')}
                  className={customInputCls}
                />
                <input
                  value={(typeof draft === 'object' ? draft : null)?.last || ''}
                  onChange={(e) => setDraft({ ...(typeof draft === 'object' ? draft : null), last: e.target.value })}
                  placeholder={t('lastName')}
                  className={customInputCls}
                />
              </div>
            }
          />
          <InfoRow
            icon={<Mail size={14} />}
            label={t('emailAddress')}
            description={t('emailDesc')}
            value={userForm.email || t('notSet')}
            status={
              userForm.emailVerified ? (
                <ShieldCheck size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : undefined
            }
            editing={!readOnly && editing === "email"}
            draft={draft}
            field="email"
            hideEditButton={readOnly}
            onEdit={() => beginEdit("email")}
            onCancel={cancelEdit}
            onSave={saveEdit}
            customEdit={
              <input
                autoFocus
                aria-label={t('username')}
                value={typeof draft === 'string' ? draft : ''}
                onChange={(e) => setDraft(e.target.value)}
                className={customInputCls}
              />
            }
          />
          <InfoRow
            icon={<ShieldCheck size={14} />}
            label={t('role')}
            description={t('roleDesc')}
            hideEditButton
            value={
              readOnly ? (
                <RankBadge rank={userForm.role || 'user'} />
              ) : (
                <RoleSelectDropdown
                  currentRole={userForm.role || 'user'}
                  onRoleChange={handleRoleChange}
                  roleUserLabel={t('roleUser')}
                  roleStaffLabel={t('roleStaff')}
                  roleAdminLabel={t('roleAdmin')}
                  doneLabel={t('done')}
                />
              )
            }
          />
          <InfoRow
            icon={<Coins size={14} />}
            label={t('coins')}
            description={t('coinsDesc')}
            value={userForm.coins || 0}
            editing={!readOnly && editing === "coins"}
            draft={draft}
            field="coins"
            hideEditButton={readOnly}
            onEdit={() => beginEdit("coins")}
            onCancel={cancelEdit}
            onSave={saveEdit}
            customEdit={
              <input
                type="number"
                autoFocus
                value={typeof draft === 'number' || typeof draft === 'string' ? draft : 0}
                onChange={(e) => setDraft(e.target.value)}
                className={customInputCls}
              />
            }
          />
        </div>
      </section>

      <AvatarUploadDrawer
        isOpen={showAvatarDrawer}
        onClose={() => setShowAvatarDrawer(false)}
        currentAvatar={userForm.profilePicture}
        onUpload={async (file) => {
          const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') || '' : '';
          const { res, data } = await adminUsersApi.uploadAvatar(userId, file, token);
          if (!res.ok) throw new Error(extractApiErrorCode(data, 'ERR_INTERNAL_SERVER'));
          setUserForm((prev) => ({ ...prev, profilePicture: data.profilePicture }));
          showSuccess(t('avatarUpdated'));
        }}
        onResetGravatar={async () => {
          const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') || '' : '';
          const { res, data } = await adminUsersApi.resetAvatar(userId, token);
          if (!res.ok) throw new Error(extractApiErrorCode(data, 'ERR_INTERNAL_SERVER'));
          setUserForm((prev) => ({ ...prev, profilePicture: data.profilePicture }));
          showSuccess(t('avatarReset'));
        }}
      />
    </div>
  );
}
