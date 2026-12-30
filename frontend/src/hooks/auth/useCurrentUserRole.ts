'use client';

import { useEffect, useState } from 'react';
import { getCachedUserSync, subscribeUser } from '@/utils/userCache';
import { isAdminRole, isStaffOrAdmin, isStaffRole } from '@/utils/roles';

export function useCurrentUserRole() {
  const [role, setRole] = useState<string>(() => getCachedUserSync()?.role || 'user');

  useEffect(() => {
    const sync = () => {
      const current = getCachedUserSync();
      setRole(current?.role || 'user');
    };
    sync();
    return subscribeUser((user) => {
      setRole(user?.role || 'user');
    });
  }, []);

  return {
    role,
    isAdmin: isAdminRole(role),
    isStaff: isStaffRole(role),
    isStaffOrAdmin: isStaffOrAdmin(role),
  };
}
