import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { Api, ListName, MovieDetails, backdrop, errorMessage, poster } from '../core/api';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';

@Component({
  imports: [FormsModule, RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (error()) {
      <div class="page state" role="alert"><h1>{{ error() }}</h1><a class="btn ghost" routerLink="/">Back to Discover</a></div>
    } @else if (m(); as m) {
      <section class="stage">
        @if (bg(); as b) { <img class="backdrop" [src]="b" alt="" /> }
        <div class="inner">
          <img class="poster" [src]="poster(m.posterPath, 'w500')" [alt]="'Poster of ' + m.title" width="500" height="750" />
          <div class="info">
            <h1>{{ m.title }}</h1>
            @if (m.tagline) { <p class="tagline">{{ m.tagline }}</p> }
            <ul class="facts">
              <li class="score"><tm-icon name="star" [size]="16" [filled]="true" /> {{ m.voteAverage.toFixed(1) }}<span>/10</span></li>
              @if (m.releaseDate) { <li>{{ m.releaseDate.slice(0, 4) }}</li> }
              @if (m.runtime) { <li><tm-icon name="clock" [size]="16" /> {{ hours(m.runtime) }}</li> }
              @for (g of m.genres; track g) { <li class="genre">{{ g }}</li> }
            </ul>
            <p class="overview">{{ m.overview || 'No synopsis available yet.' }}</p>
            <div class="actions">
              @if (m.trailerKey) {
                <button class="btn" type="button" (click)="playing.set(true)"><tm-icon name="play" [filled]="true" /> Watch trailer</button>
              }
              <button class="btn ghost" type="button" [class.on]="fav()" [attr.aria-pressed]="fav()" (click)="toggle('favorites')">
                <tm-icon name="heart" [filled]="fav()" /> {{ fav() ? 'In favorites' : 'Favorite' }}
              </button>
              <button class="btn ghost" type="button" [class.on]="saved()" [attr.aria-pressed]="saved()" (click)="toggle('watchlist')">
                <tm-icon name="bookmark" [filled]="saved()" /> {{ saved() ? 'On watchlist' : 'Watchlist' }}
              </button>
              <button class="btn ghost" type="button" (click)="openShare()" [attr.aria-expanded]="sharing()"><tm-icon name="share" /> Share</button>
            </div>
            @if (m.watch; as w) {
              <section class="watch" aria-labelledby="watch-h">
                <h2 id="watch-h">Where to watch</h2>
                @for (g of [{ label: 'Stream', list: w.stream }, { label: 'Rent', list: w.rent }, { label: 'Buy', list: w.buy }]; track g.label) {
                  @if (g.list.length) {
                    <div class="group">
                      <span class="kind">{{ g.label }}</span>
                      <ul>
                        @for (p of g.list; track p.id) {
                          <li><a [href]="w.link" target="_blank" rel="noopener noreferrer" [title]="p.name">
                            <img [src]="'https://image.tmdb.org/t/p/w92' + p.logoPath" [alt]="p.name" width="40" height="40" loading="lazy" />
                          </a></li>
                        }
                      </ul>
                    </div>
                  }
                }
                <p class="source">Availability in {{ w.region }} from JustWatch</p>
              </section>
            }
            @if (actionError()) { <p class="form-error" role="alert">{{ actionError() }}</p> }
          </div>
        </div>
      </section>

      @if (playing() && trailer(); as t) {
        <section class="trailer page" aria-label="Trailer">
          <div class="frame"><iframe [src]="t" title="Trailer of {{ m.title }}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>
          <button class="btn ghost" type="button" (click)="playing.set(false)"><tm-icon name="close" /> Close trailer</button>
        </section>
      }

      @if (sharing()) {
        <section class="share page" aria-labelledby="share-h">
          <form (ngSubmit)="share()">
            <h2 id="share-h">Recommend {{ m.title }}</h2>
            <div class="field">
              <label for="share-body">Why should people watch it?</label>
              <textarea id="share-body" name="body" rows="4" maxlength="1000" required [(ngModel)]="body"
                placeholder="The ending stayed with me for days…"></textarea>
              <span class="hint">{{ body.length }}/1000 · visible to everyone signed in</span>
            </div>
            @if (shareError()) { <p class="form-error" role="alert">{{ shareError() }}</p> }
            <div class="row">
              <button class="btn" type="submit" [disabled]="!body.trim() || posting()">{{ posting() ? 'Posting…' : 'Post to Community' }}</button>
              <button class="btn ghost" type="button" (click)="sharing.set(false)">Cancel</button>
            </div>
          </form>
        </section>
      }
    } @else {
      <div class="stage loading" aria-busy="true"><span class="sr-only">Loading movie</span></div>
    }
  `,
  styles: `
    .stage { position: relative; margin-top: -4.5rem; padding: 8rem 0 4rem; min-height: 78vh; overflow: hidden; isolation: isolate; }
    .stage.loading { background: var(--surface-1); }
    .backdrop { position: absolute; inset: 0; z-index: -1; width: 100%; height: 100%; object-fit: cover; opacity: .45; animation: settle 1.6s var(--ease-out) both;
      mask-image: linear-gradient(to bottom, #000 40%, transparent), linear-gradient(to right, transparent, #000 40%); mask-composite: intersect; }
    .stage::after { content: ''; position: absolute; inset: 0; z-index: -1; background: linear-gradient(90deg, var(--bg) 15%, rgb(5 5 5 / .6) 55%, rgb(5 5 5 / .2)); }
    .inner { width: var(--page); margin: auto; display: grid; grid-template-columns: minmax(200px, 320px) 1fr; gap: clamp(1.5rem, 4vw, 4rem); align-items: center; }
    .poster { width: 100%; height: auto; border-radius: 18px; box-shadow: 0 30px 60px -20px #000, 0 0 0 1px rgb(255 255 255 / .06); }
    .info { display: grid; gap: 1.1rem; }
    .inner { animation: rise .8s var(--ease-out) both; }
    h1 { font-size: clamp(3rem, 7vw, 5.5rem); }
    .tagline { margin: -.5rem 0 0; color: #d4d4d8; font-size: 1.15rem; }
    .facts { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: .5rem; }
    .facts li { display: inline-flex; align-items: center; gap: .35rem; padding: .3rem .8rem; border: 1px solid var(--line); border-radius: 10px;
      background: rgb(15 15 16 / .6); font-weight: 500; font-size: .9rem; font-variant-numeric: tabular-nums; }
    .facts .score { color: var(--gold); border-color: rgb(245 197 24 / .35); }
    .facts .score span { color: var(--muted); font-weight: 400; }
    .overview { margin: 0; max-width: 62ch; font-size: 1.08rem; color: #e4e4e7; }
    .actions { display: flex; flex-wrap: wrap; gap: .6rem; }
    .actions .on { border-color: var(--red); color: var(--red-text); }
    .watch { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem 1.5rem; }
    .watch h2 { flex-basis: 100%; margin: 0; font-family: var(--font-body); font-size: .95rem; font-weight: 500; color: var(--muted); letter-spacing: 0; }
    .watch .group { display: flex; align-items: center; gap: .6rem; }
    .watch .kind { font-size: .85rem; color: var(--muted); }
    .watch ul { list-style: none; margin: 0; padding: 0; display: flex; gap: .4rem; }
    .watch a { display: block; border-radius: 10px; transition: transform .2s var(--ease-out); }
    .watch a:hover { transform: translateY(-2px); }
    .watch img { display: block; width: 40px; height: 40px; border-radius: 10px; box-shadow: 0 0 0 1px rgb(255 255 255 / .08); }
    .watch .source { flex-basis: 100%; margin: 0; font-size: .8rem; color: var(--muted); }
    .trailer { display: grid; gap: 1rem; justify-items: start; padding-top: 0; }
    .frame { width: 100%; aspect-ratio: 16/9; border-radius: 18px; overflow: hidden; background: #000; box-shadow: 0 30px 70px -30px #000, 0 0 0 1px rgb(255 255 255 / .06); }
    iframe { width: 100%; height: 100%; border: 0; }
    .share { padding-top: 0; }
    .share form { display: grid; gap: 1rem; max-width: 680px; padding: 1.75rem; border: 1px solid var(--line); border-radius: 20px; background: var(--surface-1); }
    .share h2 { font-size: 2rem; }
    .row { display: flex; gap: .6rem; flex-wrap: wrap; }
    .state { display: grid; gap: 1.5rem; justify-items: start; }
    @keyframes settle { from { transform: scale(1.08); opacity: 0; } }
    @media (max-width: 760px) {
      .inner { grid-template-columns: 1fr; }
      .poster { width: min(240px, 60vw); }
      .stage { padding-top: 6rem; }
    }
  `,
})
export default class MoviePage {
  private api = inject(Api);
  private session = inject(Session);
  private router = inject(Router);
  private sanitizer = inject(DomSanitizer);
  private title = inject(Title);
  readonly id = input.required<string>();

  protected m = signal<MovieDetails | null>(null);
  protected error = signal('');
  protected playing = signal(false);
  protected sharing = signal(false);
  protected posting = signal(false);
  protected shareError = signal('');
  protected actionError = signal('');
  protected body = '';
  protected poster = poster;
  protected bg = computed(() => backdrop(this.m()?.backdropPath ?? null));
  protected fav = computed(() => !!this.m() && this.session.has('favorites', this.m()!.id));
  protected saved = computed(() => !!this.m() && this.session.has('watchlist', this.m()!.id));
  // trailerKey is validated server-side as an 11-char YouTube ID, so this URL can only ever point at youtube-nocookie.
  protected trailer = computed(() => {
    const key = this.m()?.trailerKey;
    return key && /^[\w-]{11}$/.test(key)
      ? this.sanitizer.bypassSecurityTrustResourceUrl(`https://www.youtube-nocookie.com/embed/${key}?autoplay=1&rel=0`)
      : null;
  });

  constructor() {
    effect(() => {
      const id = Number(this.id());
      this.m.set(null);
      this.error.set('');
      this.playing.set(false);
      this.sharing.set(false);
      if (!Number.isInteger(id) || id < 1) return this.error.set('That movie doesn’t exist.');
      this.api.movie(id).then((m) => {
        this.m.set(m);
        this.title.setTitle(`${m.title} · TopMovies`);
      }).catch((e) => this.error.set(errorMessage(e)));
    });
  }

  protected hours = (min: number) => `${Math.floor(min / 60)}h ${min % 60}m`;

  private requireLogin(): boolean {
    if (this.session.signedIn()) return true;
    this.router.navigate(['/login'], { queryParams: { next: this.router.url } });
    return false;
  }

  async toggle(list: ListName) {
    if (!this.requireLogin()) return;
    this.actionError.set('');
    await this.session.toggle(list, this.m()!.id).catch(() => this.actionError.set('Couldn’t save that. Try again.'));
  }

  openShare() {
    if (!this.requireLogin()) return;
    this.sharing.set(!this.sharing());
    setTimeout(() => document.getElementById('share-body')?.focus());
  }

  async share() {
    this.posting.set(true);
    this.shareError.set('');
    try {
      await this.api.createPost(this.m()!.id, this.body.trim());
      this.body = '';
      this.router.navigate(['/feed']);
    } catch (e) {
      this.shareError.set(errorMessage(e));
    } finally {
      this.posting.set(false);
    }
  }
}
