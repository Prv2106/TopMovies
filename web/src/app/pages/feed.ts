import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, Post, errorMessage, poster } from '../core/api';
import { Icon } from '../ui/icon';

const ago = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
function relative(iso: string): string {
  const s = (new Date(iso).getTime() - Date.now()) / 1000;
  const steps: [number, Intl.RelativeTimeFormatUnit][] = [[60, 'second'], [60, 'minute'], [24, 'hour'], [7, 'day'], [4.35, 'week'], [12, 'month']];
  let v = s;
  for (const [n, unit] of steps) {
    if (Math.abs(v) < n) return ago.format(Math.round(v), unit);
    v /= n;
  }
  return ago.format(Math.round(v), 'year');
}

@Component({
  imports: [FormsModule, RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head">
        <h1>Community picks</h1>
        <p>Movies people here think you should see, in their own words. Share yours from any movie page.</p>
      </header>

      @if (error()) {
        <div class="state" role="alert"><p>{{ error() }}</p><button class="btn ghost" type="button" (click)="load()">Try again</button></div>
      } @else if (!loading() && posts().length === 0) {
        <div class="state">
          <p>No picks yet. Be the first to recommend something.</p>
          <a class="btn" routerLink="/">Find a movie to share</a>
        </div>
      }

      <ol class="feed">
        @for (p of posts(); track p.id) {
          <li class="post">
            @if (p.movie; as m) {
              <a class="cover" [routerLink]="['/movie', m.id]" [attr.aria-label]="m.title">
                <img [src]="poster(m.posterPath, 'w185')" alt="" width="185" height="278" loading="lazy" />
              </a>
            } @else {
              <div class="cover gone" aria-hidden="true"></div>
            }
            <div class="content">
              <header>
                <span class="avatar" aria-hidden="true">{{ p.author.displayName[0] }}</span>
                <div>
                  <strong>{{ p.author.displayName }}</strong> <span class="handle">&#64;{{ p.author.username }}</span>
                  <div class="when">
                    <time [attr.datetime]="p.createdAt" [title]="p.createdAt">{{ rel(p.createdAt) }}</time>
                    @if (p.editedAt) { <span>· edited</span> }
                  </div>
                </div>
                @if (p.mine && editing() !== p.id) {
                  <div class="own">
                    <button class="icon-btn" type="button" aria-label="Edit your post" (click)="startEdit(p)"><tm-icon name="edit" [size]="18" /></button>
                    <button class="icon-btn" type="button" aria-label="Delete your post" (click)="remove(p)"><tm-icon name="trash" [size]="18" /></button>
                  </div>
                }
              </header>

              @if (p.movie; as m) { <a class="movie" [routerLink]="['/movie', m.id]">{{ m.title }} <span>{{ m.releaseDate?.slice(0, 4) }}</span></a> }

              @if (editing() === p.id) {
                <form class="edit" (ngSubmit)="saveEdit(p)">
                  <label class="sr-only" [for]="'edit-' + p.id">Edit your post</label>
                  <textarea [id]="'edit-' + p.id" name="draft" rows="4" maxlength="1000" required [(ngModel)]="draft"></textarea>
                  <div class="row">
                    <button class="btn" type="submit" [disabled]="!draft.trim()">Save</button>
                    <button class="btn ghost" type="button" (click)="editing.set(null)">Cancel</button>
                  </div>
                </form>
              } @else {
                <blockquote>{{ p.body }}</blockquote>
              }
            </div>
          </li>
        }
      </ol>

      @if (loading()) { <p class="state" aria-live="polite">Loading picks…</p> }
      @if (cursor() && !loading()) { <div class="more"><button class="btn ghost" type="button" (click)="load(cursor()!)">Older picks</button></div> }
      @if (actionError()) { <p class="form-error" role="alert">{{ actionError() }}</p> }
    </div>
  `,
  styles: `
    .feed { list-style: none; margin: 0; padding: 0; display: grid; gap: 1.25rem; max-width: 820px; }
    .post { display: grid; grid-template-columns: 112px 1fr; gap: 1.5rem; padding: 1.25rem; border: 1px solid var(--line); border-radius: 22px;
      background: linear-gradient(160deg, var(--surface-1), var(--bg));      transition: border-color .3s; }
    .post:hover { border-color: #3a3a3f; }
    .cover { display: block; aspect-ratio: 2/3; border-radius: 12px; overflow: hidden; background: var(--surface-2); box-shadow: 0 16px 30px -16px #000;
      transition: transform .4s var(--ease-out); align-self: start; }
    .cover:hover { transform: translateY(-3px); }
    .cover img { width: 100%; height: 100%; object-fit: cover; }
    .content { display: grid; gap: .75rem; align-content: start; min-width: 0; }
    .post header { display: flex; align-items: center; gap: .75rem; }
    .avatar { display: grid; place-items: center; flex: none; width: 2.4rem; height: 2.4rem; border-radius: 999px; background: var(--surface-2); border: 1px solid var(--line); font-weight: 600; text-transform: uppercase; }
    .handle, .when { color: var(--muted); font-size: .85rem; }
    .handle { margin-left: .35rem; }
    .when span { margin-left: .3rem; }
    .own { margin-left: auto; display: flex; }
    .movie { color: var(--text); font-weight: 600; font-size: 1.2rem; text-decoration: none; letter-spacing: -.01em; }
    .movie:hover { color: var(--red-text); }
    .movie span { color: var(--muted); font-weight: 400; font-size: 1rem; }
    blockquote { margin: 0; font-size: 1.08rem; line-height: 1.6; white-space: pre-line; overflow-wrap: anywhere; color: #e4e4e7; }
    .edit { display: grid; gap: .75rem; }
    .edit textarea { width: 100%; padding: .75rem 1rem; border: 1px solid var(--red); border-radius: 12px; background: var(--surface-2); resize: vertical; }
    .row { display: flex; gap: .5rem; }
    .state { display: grid; justify-items: start; gap: 1rem; color: var(--muted); }
    .state p { margin: 0; }
    .more { margin-top: 2rem; }
    @media (max-width: 560px) { .post { grid-template-columns: 76px 1fr; gap: 1rem; padding: 1rem; } }
  `,
})
export default class Feed {
  private api = inject(Api);
  protected posts = signal<Post[]>([]);
  protected cursor = signal<string | null>(null);
  protected loading = signal(false);
  protected error = signal('');
  protected actionError = signal('');
  protected editing = signal<string | null>(null);
  protected draft = '';
  protected poster = poster;
  protected rel = relative;

  constructor() {
    this.load();
  }

  async load(before?: string) {
    this.loading.set(true);
    this.error.set('');
    try {
      const res = await this.api.posts(before);
      this.posts.set(before ? [...this.posts(), ...res.posts] : res.posts);
      this.cursor.set(res.nextCursor);
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.loading.set(false);
    }
  }

  startEdit(p: Post) {
    this.draft = p.body;
    this.editing.set(p.id);
    setTimeout(() => document.getElementById(`edit-${p.id}`)?.focus());
  }

  async saveEdit(p: Post) {
    this.actionError.set('');
    try {
      const body = this.draft.trim();
      await this.api.editPost(p.id, body);
      this.posts.update((all) => all.map((x) => (x.id === p.id ? { ...x, body, editedAt: new Date().toISOString() } : x)));
      this.editing.set(null);
    } catch (e) {
      this.actionError.set(errorMessage(e));
    }
  }

  async remove(p: Post) {
    if (!confirm('Delete this post? This can’t be undone.')) return;
    this.actionError.set('');
    try {
      await this.api.deletePost(p.id);
      this.posts.update((all) => all.filter((x) => x.id !== p.id));
    } catch (e) {
      this.actionError.set(errorMessage(e));
    }
  }
}
