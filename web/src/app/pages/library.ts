import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, ListName, Movie, errorMessage } from '../core/api';
import { Session } from '../core/session';
import { MovieGrid } from '../ui/movie-grid';

@Component({
  imports: [RouterLink, MovieGrid],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head">
        <h1>{{ list() === 'favorites' ? 'Your favorites' : 'Your watchlist' }}</h1>
        <p>{{ list() === 'favorites' ? 'The movies you love, all in one place.' : 'Everything you’ve saved for movie night.' }}</p>
      </header>
      <tm-movie-grid [movies]="visible()" [loading]="loading()" [hasMore]="page() < totalPages()" [error]="error()"
        [empty]="list() === 'favorites' ? 'No favorites yet. Tap the heart on any movie.' : 'Your watchlist is empty. Tap the bookmark on any movie.'"
        (more)="load(page() + 1)" (retry)="load(1)">
        <a empty class="btn" routerLink="/">Discover movies</a>
      </tm-movie-grid>
    </div>
  `,
})
export default class Library {
  private api = inject(Api);
  private session = inject(Session);
  readonly list = input.required<ListName>();
  protected movies = signal<Movie[]>([]);
  protected loading = signal(false);
  protected error = signal('');
  protected page = signal(0);
  protected totalPages = signal(1);
  // Removing an item elsewhere on the page drops it from here at once.
  protected visible = computed(() => this.movies().filter((m) => this.session.has(this.list(), m.id)));

  constructor() {
    effect(() => {
      this.list();
      untracked(() => this.load(1));
    });
  }

  async load(page: number) {
    this.loading.set(true);
    this.error.set('');
    if (page === 1) this.movies.set([]);
    try {
      const res = await this.api.library(this.list(), page);
      this.movies.set(page === 1 ? res.results : [...this.movies(), ...res.results]);
      this.page.set(res.page);
      this.totalPages.set(res.totalPages);
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.loading.set(false);
    }
  }
}
