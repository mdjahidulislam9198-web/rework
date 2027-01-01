// Which permission each admin page needs. Keep in step with PERMISSIONS in the backend's Access file.
export const PAGE_PERM: Record<string, string> = {
  '/purchases': 'purchases.manage', '/vendors': 'purchases.manage', '/receivables': 'receivables.view',
  '/payables': 'payables.view', '/expenses': 'expenses.manage', '/accounting': 'accounting.manage',
  '/users': 'users.manage', '/opening': 'opening.manage', '/settings': 'settings.manage', '/access': 'access.manage',
};
