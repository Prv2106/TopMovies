import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, Movie, errorMessage, poster } from '../core/api';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';

type Field = 'login' | 'displayName' | 'username' | 'password';
const LABELS: Record<Field, string> = { login: 'Username', displayName: 'Name', username: 'Username', password: 'Password' };
const MIN_PASSWORD = 10;

/** Sign in and create account share one layout: a poster mosaic and a glass form. */
@Component({
  imports: [FormsModule, RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="auth">
      <div class="mosaic" aria-hidden="true">
        @for (m of posters(); track $index) { <img [src]="src(m)" alt="" width="185" height="278" loading="lazy" /> }
      </div>

      <div class="layout">
        <div class="pitch enter">
          <h1>{{ isLogin() ? 'Back to the movies' : 'Your watchlist starts here' }}</h1>
          <p>{{ isLogin() ? 'Sign in to see your lists and what your friends recommend' : 'Save favorites, build a watchlist and share picks with people you trust' }}</p>
        </div>

        <form class="panel glass enter" (ngSubmit)="submit()" novalidate>
          <h2>{{ isLogin() ? 'Sign in' : 'Create account' }}</h2>

          @if (summary().length || formError()) {
            <div class="summary" #summaryBox tabindex="-1" role="alert">
              @if (formError()) { <p>{{ formError() }}</p> }
              @if (summary().length) {
                <p>{{ summary().length === 1 ? 'One field needs attention' : summary().length + ' fields need attention' }}</p>
                <ul>
                  @for (f of summary(); track f) {
                    <li><button type="button" class="link" (click)="focus(f)">{{ label(f) }}: {{ error(f) }}</button></li>
                  }
                </ul>
              }
            </div>
          }

          @for (f of fields(); track f) {
            <div class="field">
              <label [for]="f">{{ label(f) }}</label>
              @if (f === 'password') {
                <div class="pw">
                  <input id="password" name="password" [type]="showPassword() ? 'text' : 'password'" maxlength="128"
                    [attr.autocomplete]="isLogin() ? 'current-password' : 'new-password'"
                    [attr.aria-invalid]="!!shown('password')" [attr.aria-describedby]="describedBy('password')"
                    [(ngModel)]="v.password" (ngModelChange)="edited('password')" (blur)="blurred('password')" />
                  <button type="button" class="icon-btn" [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"
                    [attr.aria-pressed]="showPassword()" (click)="showPassword.set(!showPassword())">
                    <tm-icon [name]="showPassword() ? 'eyeOff' : 'eye'" [size]="18" />
                  </button>
                </div>
                @if (!isLogin()) {
                  <span class="hint" id="password-hint" [class.ok]="v.password.length >= minPassword">
                    {{ v.password.length }}/{{ minPassword }} characters{{ v.password.length >= minPassword ? ', good to go' : '. A short phrase works well' }}
                  </span>
                }
              } @else {
                <input [id]="f" [name]="f" type="text" [attr.autocomplete]="autocomplete[f]"
                  [attr.maxlength]="f === 'displayName' ? 50 : 20" autocapitalize="off" spellcheck="false"
                  [attr.aria-invalid]="!!shown(f)" [attr.aria-describedby]="describedBy(f)"
                  [(ngModel)]="v[f]" (ngModelChange)="edited(f)" (blur)="blurred(f)" />
                @if (f === 'username') { <span class="hint" id="username-hint">3–20 characters: letters, numbers or _, starting with a letter</span> }
              }
              @if (shown(f); as msg) { <p class="error" [id]="f + '-error'">{{ msg }}</p> }
            </div>
          }

          <button class="btn" type="submit" [disabled]="busy()">{{ busy() ? 'One moment…' : isLogin() ? 'Sign in' : 'Create account' }}</button>

          <p class="switch">
            @if (isLogin()) { New here? <a routerLink="/signup" [queryParams]="{ next: next() }">Create an account</a> }
            @else { Already have an account? <a routerLink="/login" [queryParams]="{ next: next() }">Sign in</a> }
          </p>
        </form>
      </div>
    </section>
  `,
  styles: `
    .auth { position: relative; isolation: isolate; overflow: hidden; margin-top: -4.5rem; padding-top: 4.5rem; min-height: 100dvh; display: grid; }
    .mosaic { position: absolute; inset: -12% -8%; z-index: -1; display: grid; grid-template-columns: repeat(7, 1fr); gap: 14px;
      transform: rotate(-8deg); opacity: .55; }
    .mosaic img { width: 100%; height: auto; aspect-ratio: 2/3; object-fit: cover; border-radius: 12px; background: var(--surface-1); }
    .auth::after { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none;
      background: linear-gradient(90deg, rgb(5 5 5 / .5), rgb(5 5 5 / .78) 55%, rgb(5 5 5 / .9)), linear-gradient(var(--bg), transparent 18%, transparent 80%, var(--bg)); }

    .layout { width: var(--page); margin: auto; padding-block: 3rem 4rem; display: grid; grid-template-columns: 1fr minmax(340px, 440px);
      gap: clamp(2rem, 6vw, 6rem); align-items: center; }
    .pitch { display: grid; gap: 1rem; align-content: center; }
    h1 { font-size: clamp(3.4rem, 8vw, 7rem); line-height: .9; max-width: 9ch; }
    .pitch p { margin: 0; max-width: 40ch; color: #d4d4d8; font-size: 1.1rem; }

    .panel { display: grid; gap: 1.1rem; padding: 2rem; border-radius: 24px; --glass-bg: rgb(10 10 10 / .55); }
    h2 { font-size: 2.25rem; }
    .pw { position: relative; }
    .pw input { padding-right: 3rem; }
    .pw .icon-btn { position: absolute; right: .35rem; top: 50%; translate: 0 -50%; }
    .hint { font-variant-numeric: tabular-nums; }
    .hint.ok { color: #7fd39a; }
    .summary { display: grid; gap: .4rem; padding: .9rem 1rem; border: 1px solid rgb(255 77 85 / .5); border-radius: 12px; background: rgb(229 9 20 / .08); outline: none; }
    .summary p { margin: 0; font-weight: 500; }
    .summary ul { margin: 0; padding-left: 1.1rem; }
    .link { padding: 0; border: 0; background: none; color: var(--red-text); text-decoration: underline; text-underline-offset: .2em; cursor: pointer; text-align: left; }
    .btn { margin-top: .25rem; }
    .switch { margin: 0; color: var(--muted); text-align: center; }

    @media (max-width: 880px) {
      .auth { align-content: start; }
      .mosaic { inset: 0 -20% auto; height: 300px; grid-template-columns: repeat(6, 1fr); transform: rotate(-6deg) translateY(-40px); }
      .auth::after { background: linear-gradient(rgb(5 5 5 / .3), var(--bg) 320px); }
      .layout { grid-template-columns: 1fr; padding-top: 5rem; gap: 1.5rem; }
      h1 { max-width: none; font-size: clamp(3rem, 13vw, 4.5rem); }
      .panel { padding: 1.5rem; }
    }
  `,
})
export default class Auth {
  private api = inject(Api);
  private session = inject(Session);
  private router = inject(Router);
  private host: ElementRef<HTMLElement> = inject(ElementRef);
  private summaryBox = viewChild<ElementRef<HTMLElement>>('summaryBox');
  readonly mode = input.required<'login' | 'signup'>();
  readonly next = input<string>('/');
  protected isLogin = computed(() => this.mode() === 'login');
  protected fields = computed<Field[]>(() => (this.isLogin() ? ['login', 'password'] : ['displayName', 'username', 'password']));
  protected readonly minPassword = MIN_PASSWORD;
  protected readonly autocomplete: Record<Field, string> = { login: 'username', displayName: 'name', username: 'username', password: '' };
  protected posters = signal<Movie[]>([]);
  protected busy = signal(false);
  protected showPassword = signal(false);
  protected formError = signal('');
  protected summary = signal<Field[]>([]);
  private touched = signal<Partial<Record<Field, boolean>>>({});
  private serverErrors = signal<Partial<Record<Field, string>>>({});
  protected v: Record<Field, string> = { login: '', displayName: '', username: '', password: '' };

  constructor() {
    this.api.topRated().then((r) => this.posters.set([...r.results, ...r.results].slice(0, 35))).catch(() => {});
  }

  protected src = (m: Movie) => poster(m.posterPath, 'w185');
  protected label = (f: Field) => LABELS[f];

  /** The rule each field must meet; mirrors the server's checks. */
  protected error(f: Field): string {
    const server = this.serverErrors()[f];
    if (server) return server;
    const val = f === 'password' ? this.v.password : this.v[f].trim();
    if (!val) return `Enter your ${LABELS[f].toLowerCase()}`;
    if (f === 'username' && !/^[A-Za-z][A-Za-z0-9_]{2,19}$/.test(val)) return 'Use 3–20 letters, numbers or _, starting with a letter';
    if (f === 'password' && !this.isLogin() && val.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters`;
    return '';
  }

  /** Errors appear once a field has been left, or after a submit. */
  protected shown(f: Field) {
    return this.touched()[f] ? this.error(f) : '';
  }

  protected describedBy(f: Field) {
    const ids = [f === 'username' && 'username-hint', f === 'password' && !this.isLogin() && 'password-hint', this.shown(f) && `${f}-error`];
    return ids.filter(Boolean).join(' ') || null;
  }

  protected blurred(f: Field) {
    if (this.v[f]) this.touched.update((t) => ({ ...t, [f]: true }));
  }

  protected edited(f: Field) {
    if (this.serverErrors()[f]) this.serverErrors.update((e) => ({ ...e, [f]: undefined }));
    if (this.summary().length) this.summary.set(this.fields().filter((x) => this.error(x)));
  }

  protected focus(f: Field) {
    this.host.nativeElement.querySelector<HTMLInputElement>(`#${f}`)?.focus();
  }

  private showSummary(fields: Field[]) {
    this.summary.set(fields);
    queueMicrotask(() => setTimeout(() => this.summaryBox()?.nativeElement.focus()));
  }

  async submit() {
    this.formError.set('');
    this.touched.set(Object.fromEntries(this.fields().map((f) => [f, true])));
    const invalid = this.fields().filter((f) => this.error(f));
    if (invalid.length) return this.showSummary(invalid);
    this.summary.set([]);

    const v = this.v;
    this.busy.set(true);
    try {
      const user = this.isLogin()
        ? await this.api.login(v.login.trim(), v.password)
        : await this.api.signup({ displayName: v.displayName.trim(), username: v.username.trim(), password: v.password });
      await this.session.setUser(user);
      // only same-site paths: never redirect to another origin from a query param
      const next = this.next()?.startsWith('/') && !this.next()!.startsWith('//') ? this.next()! : '/';
      this.router.navigateByUrl(next);
    } catch (e) {
      const msg = errorMessage(e);
      // a taken username belongs under its own field
      const field: Field | null = e instanceof HttpErrorResponse && e.status === 409 ? 'username' : null;
      if (field) {
        this.serverErrors.update((s) => ({ ...s, [field]: msg }));
        this.showSummary([field]);
      } else {
        this.formError.set(msg);
        queueMicrotask(() => setTimeout(() => this.summaryBox()?.nativeElement.focus()));
      }
    } finally {
      this.busy.set(false);
    }
  }
}
