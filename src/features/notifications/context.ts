import { createContext, useContext } from 'react';

export interface NotificationsCtx {
  unread: number;
  refresh: () => void;
}

export const NotificationsContext = createContext<NotificationsCtx>({ unread: 0, refresh: () => {} });

export function useNotifications(): NotificationsCtx {
  return useContext(NotificationsContext);
}
