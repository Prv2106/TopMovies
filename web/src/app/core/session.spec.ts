import { TestBed } from '@angular/core/testing';
import { Api } from './api';
import { Session } from './session';

describe('Session', () => {
  let fail = false;
  const api = {
    me: async () => ({ id: '1', username: 'ann', displayName: 'Ann' }),
    libraryIds: async () => ({ favorites: [1], watchlist: [] }),
    addToList: async () => { if (fail) throw new Error('offline'); },
    removeFromList: async () => { if (fail) throw new Error('offline'); },
    logout: async () => {},
  };

  beforeEach(() => {
    fail = false;
    TestBed.configureTestingModule({ providers: [{ provide: Api, useValue: api }] });
  });

  it('loads the user and their list ids', async () => {
    const s = TestBed.inject(Session);
    await s.load();
    expect(s.signedIn()).toBe(true);
    expect(s.has('favorites', 1)).toBe(true);
  });

  it('toggles optimistically and rolls back when the server refuses', async () => {
    const s = TestBed.inject(Session);
    await s.load();
    await s.toggle('watchlist', 7);
    expect(s.has('watchlist', 7)).toBe(true);

    fail = true;
    await expect(s.toggle('favorites', 1)).rejects.toThrow('offline');
    expect(s.has('favorites', 1)).toBe(true);
  });

  it('clears everything on logout', async () => {
    const s = TestBed.inject(Session);
    await s.load();
    await s.logout();
    expect(s.signedIn()).toBe(false);
    expect(s.has('favorites', 1)).toBe(false);
  });
});
