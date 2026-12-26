import type { SubscriptionData } from './push-subscription.repository.js';

/** Solo para tests: PushSubscriptionRepository en memoria (sin perfiles: no envía a nadie). */
export function memoryPushSubscriptionRepository() {
  const rows = new Map<string, SubscriptionData>();
  return {
    findForProfile: () => Promise.resolve([]),
    findForAdmins: () => Promise.resolve([]),
    countProfiles: () => Promise.resolve(1),
    findForUser: (userId: string) =>
      Promise.resolve([...rows.values()].filter((r) => r.userId === userId)),
    findByEndpoint: (userId: string, endpoint: string) => {
      const row = rows.get(endpoint);
      return Promise.resolve(row?.userId === userId ? row : null);
    },
    upsert: (data: SubscriptionData) => {
      rows.set(data.endpoint, { ...data });
      return Promise.resolve();
    },
    deleteByEndpoint: (endpoint: string, userId?: string) => {
      if (!userId || rows.get(endpoint)?.userId === userId) {
        rows.delete(endpoint);
      }
      return Promise.resolve();
    },
  };
}
