import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Api, Genre, Movie, MoviePage, errorMessage } from '../core/api';
import { MovieGrid } from '../ui/movie-grid';

/** One page for Top rated, Genres and Search: same grid, different source. */
@Component({
  imports: [RouterLink, RouterLinkActive, MovieGrid],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head">
        <h1>{{ heading() }}</h1>
        <p>{{ sub() }}</p>
      </header>

      @if (mode() === 'genre') {
        <nav class="chips" aria-label="Genres">
          @for (g of genres(); track g.id) {
            <a [routerLink]="['/genres', g.id]" routerLinkActive="active" [attr.aria-current]="g.id === genreId() ? 'page' : null">{{ g.name }}</a>
          }
        </nav>
      }

      @if (mode() !== 'genre' || genreId()) {
        <tm-movie-grid [movies]="movies()" [loading]="loading()" [hasMore]="page() < totalPages()" [error]="error()"
          [empty]="mode() === 'search' ? 'No movies match “' + q() + '”. Check the spelling or try another title.' : 'Nothing to show.'"
          (more)="load(page() + 1)" (retry)="load(1)" />
      }
    </div>
  `,
  styles: `
    .chips { display: flex; flex-wrap: wrap; gap: .5rem; margin: -.75rem 0 2.5rem; }
    .chips a { padding: .5rem 1rem; border: 1px solid var(--line); border-radius: 10px; color: var(--text); text-decoration: none; font-weight: 500;
      transition: border-color .2s, background .2s, transform .2s var(--ease-out); }
    .chips a:hover { border-color: var(--text); transform: translateY(-2px); }
    .chips a.active { background: var(--red); border-color: var(--red); color: #fff; }
  `,
})
export default class Browse {
  private api = inject(Api);
  readonly mode = input.required<'top-rated' | 'genre' | 'search'>();
  readonly genre = input<string>();
  readonly q = input('');

  protected genres = signal<Genre[]>([]);
  protected movies = signal<Movie[]>([]);
  protected loading = signal(false);
  protected error = signal('');
  protected page = signal(0);
  protected totalPages = signal(1);
  protected genreId = computed(() => Number(this.genre()) || 0);

  protected heading = computed(() => {
    if (this.mode() === 'top-rated') return 'Top rated';
    if (this.mode() === 'search') return this.q() ? `Results for “${this.q()}”` : 'Search';
    return this.genres().find((g) => g.id === this.genreId())?.name ?? 'Genres';
  });
  protected sub = computed(() =>
    this.mode() === 'top-rated' ? 'The highest-rated movies of all time, by TMDB voters.'
      : this.mode() === 'search' ? 'Search by title using the bar at the top.'
      : this.genreId() ? 'Most popular first.' : 'Pick a genre to start exploring.',
  );

  constructor() {
    effect(() => {
      if (this.mode() === 'genre' && !untracked(this.genres).length) this.api.genres().then((g) => this.genres.set(g)).catch(() => {});
    });
    // Reload whenever the source changes (route param, query, mode).
    effect(() => {
      this.mode(); this.genreId(); this.q();
      untracked(() => this.load(1));
    });
  }

  private fetch(page: number): Promise<MoviePage> | null {
    if (this.mode() === 'top-rated') return this.api.topRated(page);
    if (this.mode() === 'search') return this.q().trim() ? this.api.search(this.q().trim(), page) : null;
    return this.genreId() ? this.api.discover(this.genreId(), page) : null;
  }

  private ticket = 0;

  async load(page: number) {
    const ticket = ++this.ticket; // ignore answers to requests that a newer one replaced
    const req = this.fetch(page);
    if (page === 1) this.movies.set([]);
    if (!req) return this.loading.set(false);
    this.loading.set(true);
    this.error.set('');
    try {
      const res = await req;
      if (ticket !== this.ticket) return;
      const seen = new Set(this.movies().map((m) => m.id));
      this.movies.set(page === 1 ? res.results : [...this.movies(), ...res.results.filter((m) => !seen.has(m.id))]);
      this.page.set(res.page);
      this.totalPages.set(res.totalPages);
    } catch (e) {
      if (ticket === this.ticket) this.error.set(errorMessage(e));
    } finally {
      if (ticket === this.ticket) this.loading.set(false);
    }
  }
}
