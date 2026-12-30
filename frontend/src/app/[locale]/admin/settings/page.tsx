"use client";

import { AdminSettingsHeader, AdminSettingsContent } from '@/components/admin/settings';

export default function AdminSettingsPage() {
  return (
    <div className="p-4 sm:p-6 space-y-5 sm:space-y-6">
      <AdminSettingsHeader />
      <AdminSettingsContent />
    </div>
  );
}
