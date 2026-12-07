import { Injectable, computed, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Api, ListName, User } from './api';

/** Who is signed in, plus the IDs in their lists so every card can show its state. */
@Injectable({ providedIn: 'root' })
export class Session {
  private api = inject(Api);
  readonly user = signal<User | null>(null);
  readonly ready = signal(false);
  readonly lists = signal<Record<ListName, Set<number>>>({ favorites: new Set(), watchlist: new Set() });
  readonly signedIn = computed(() => this.user() !== null);
  private loading?: Promise<void>;

  load(): Promise<void> {
    return (this.loading ??= this.api
      .me()
      .then((u) => this.setUser(u))
      .catch(() => this.user.set(null))
      .finally(() => this.ready.set(true)));
  }

  async setUser(user: User | null) {
    this.user.set(user);
    if (!user) return this.lists.set({ favorites: new Set(), watchlist: new Set() });
    const ids = await this.api.libraryIds();
    this.lists.set({ favorites: new Set(ids.favorites), watchlist: new Set(ids.watchlist) });
  }

  has = (list: ListName, id: number) => this.lists()[list].has(id);

  /** Optimistic toggle: flips the UI at once, rolls back if the server refuses. */
  async toggle(list: ListName, id: number) {
    const was = this.has(list, id);
    const flip = (on: boolean) =>
      this.lists.update((l) => {
        const next = new Set(l[list]);
        on ? next.add(id) : next.delete(id);
        return { ...l, [list]: next };
      });
    flip(!was);
    try {
      await (was ? this.api.removeFromList(list, id) : this.api.addToList(list, id));
    } catch (e) {
      flip(was);
      throw e;
    }
  }

  async logout() {
    await this.api.logout().catch(() => {});
    await this.setUser(null);
  }
}

export const signedInGuard: CanActivateFn = async (_route, state) => {
  const session = inject(Session);
  await session.load();
  return session.signedIn() || inject(Router).createUrlTree(['/login'], { queryParams: { next: state.url } });
};
