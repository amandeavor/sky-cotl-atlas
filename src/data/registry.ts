import { RealmDataSchema, type RealmData } from './schema';

export interface RealmMeta {
  id: string;
  name: string;
  shortName: string;
  order: number;
}

export const REALM_META: readonly RealmMeta[] = [
  { id: 'isle', name: 'Isle of Dawn', shortName: 'Isle', order: 1 },
  { id: 'prairie', name: 'Daylight Prairie', shortName: 'Prairie', order: 2 },
  { id: 'forest', name: 'Hidden Forest', shortName: 'Forest', order: 3 },
  { id: 'valley', name: 'Valley of Triumph', shortName: 'Valley', order: 4 },
  { id: 'wasteland', name: 'Golden Wasteland', shortName: 'Wasteland', order: 5 },
  { id: 'vault', name: 'Vault of Knowledge', shortName: 'Vault', order: 6 },
  { id: 'eden', name: 'Eye of Eden', shortName: 'Eden', order: 7 },
] as const;

const realmLoaders: Record<string, () => Promise<{ default: unknown }>> = {
  isle: () => import('./realms/isle.json'),
  prairie: () => import('./realms/prairie.json'),
  forest: () => import('./realms/forest.json'),
  valley: () => import('./realms/valley.json'),
  wasteland: () => import('./realms/wasteland.json'),
  vault: () => import('./realms/vault.json'),
  eden: () => import('./realms/eden.json'),
};

const realmCache = new Map<string, RealmData>();

export async function loadRealm(realmId: string): Promise<RealmData> {
  const cached = realmCache.get(realmId);
  if (cached) return cached;

  const loader = realmLoaders[realmId];
  if (!loader) {
    throw new Error(`Unknown realm id: ${realmId}`);
  }

  const mod = await loader();
  const parsed = RealmDataSchema.parse(mod.default);
  realmCache.set(realmId, parsed);
  return parsed;
}

export async function loadAllRealms(): Promise<RealmData[]> {
  const results = await Promise.all(REALM_META.map((m) => loadRealm(m.id)));
  return results.sort((a, b) => a.order - b.order);
}
