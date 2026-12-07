import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, errorMessage } from '../core/api';
import { Session } from '../core/session';

@Component({
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page narrow">
      <header class="page-head">
        <h1>{{ session.user()?.displayName }}</h1>
        <p>&#64;{{ session.user()?.username }}</p>
      </header>

      <nav class="links" aria-label="Your lists">
        <a routerLink="/favorites">Favorites <span>{{ session.lists().favorites.size }}</span></a>
        <a routerLink="/watchlist">Watchlist <span>{{ session.lists().watchlist.size }}</span></a>
        <a routerLink="/feed">Community</a>
      </nav>

      <button class="btn ghost" type="button" (click)="logout()">Sign out</button>

      <section class="danger" aria-labelledby="del-h">
        <h2 id="del-h">Delete account</h2>
        <p>Removes your account, lists and posts permanently. This can’t be undone.</p>
        <form (ngSubmit)="remove()">
          <div class="field">
            <label for="confirm-pw">Type your password to confirm</label>
            <input id="confirm-pw" name="pw" type="password" autocomplete="current-password" required [(ngModel)]="password" />
          </div>
          @if (error()) { <p class="form-error" role="alert">{{ error() }}</p> }
          <button class="btn" type="submit" [disabled]="!password || busy()">Delete my account</button>
        </form>
      </section>
    </div>
  `,
  styles: `
    .narrow { max-width: 640px; display: grid; gap: 2rem; justify-items: start; }
    .page-head { margin: 0; }
    .links { display: grid; width: 100%; border: 1px solid var(--line); border-radius: 18px; overflow: hidden; }
    .links a { display: flex; justify-content: space-between; padding: 1rem 1.25rem; color: var(--text); text-decoration: none; font-weight: 500; transition: background .2s; }
    .links a + a { border-top: 1px solid var(--line); }
    .links a:hover { background: var(--surface-1); }
    .links span { color: var(--muted); font-variant-numeric: tabular-nums; }
    .danger { display: grid; gap: .75rem; width: 100%; padding: 1.5rem; border: 1px solid rgb(229 9 20 / .45); border-radius: 18px; background: rgb(229 9 20 / .05); }
    .danger h2 { font-size: 1.75rem; }
    .danger p { margin: 0; color: var(--muted); }
    .danger form { display: grid; gap: .75rem; justify-items: start; }
    .danger .field { width: 100%; }
  `,
})
export default class Account {
  private api = inject(Api);
  private router = inject(Router);
  protected session = inject(Session);
  protected password = '';
  protected busy = signal(false);
  protected error = signal('');

  async logout() {
    await this.session.logout();
    this.router.navigate(['/']);
  }

  async remove() {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.api.deleteAccount(this.password);
      await this.session.setUser(null);
      this.router.navigate(['/']);
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
