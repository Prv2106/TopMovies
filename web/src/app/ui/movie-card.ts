import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ListName, Movie, poster } from '../core/api';
import { Session } from '../core/session';
import { Icon } from './icon';

@Component({
  selector: 'tm-movie-card',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="poster" [routerLink]="['/movie', movie().id]">
      @if (src(); as s) {
        <img [src]="s" [alt]="''" loading="lazy" decoding="async" width="342" height="513" />
      }
      <span class="score" [attr.aria-label]="'Rated ' + movie().voteAverage + ' out of 10'">
        <tm-icon name="star" [size]="13" [filled]="true" /> {{ movie().voteAverage.toFixed(1) }}
      </span>
    </a>
    <div class="meta">
      <a class="title" [routerLink]="['/movie', movie().id]">{{ movie().title }}</a>
      <span class="year">{{ year() }}</span>
    </div>
    <div class="actions">
      <button type="button" class="icon-btn" [class.on]="fav()" [attr.aria-pressed]="fav()"
        [attr.aria-label]="(fav() ? 'Remove from' : 'Add to') + ' favorites: ' + movie().title" (click)="toggle('favorites')">
        <tm-icon name="heart" [filled]="fav()" />
      </button>
      <button type="button" class="icon-btn" [class.on]="saved()" [attr.aria-pressed]="saved()"
        [attr.aria-label]="(saved() ? 'Remove from' : 'Add to') + ' watchlist: ' + movie().title" (click)="toggle('watchlist')">
        <tm-icon name="bookmark" [filled]="saved()" />
      </button>
    </div>
    @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
  `,
  styles: `
    :host { position: relative; display: grid; gap: .6rem; }
    .poster { position: relative; display: block; aspect-ratio: 2/3; border-radius: var(--radius); overflow: hidden; background: var(--surface-2);
      box-shadow: 0 10px 30px -12px rgb(0 0 0 / .8); transition: transform .35s var(--ease-out), box-shadow .35s var(--ease-out); }
    .poster img { width: 100%; height: 100%; object-fit: cover; }
    .poster:hover, .poster:focus-visible { transform: translateY(-4px); box-shadow: 0 18px 32px -14px rgb(0 0 0 / .9); }
    .score { position: absolute; left: .5rem; bottom: .5rem; display: inline-flex; align-items: center; gap: .25rem; padding: .2rem .5rem;
      border-radius: 6px; background: rgb(0 0 0 / .72); font-size: .8rem; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--gold); }
    .meta { display: grid; gap: .1rem; padding-right: 4.5rem; min-height: 2.6rem; }
    .title { color: var(--text); text-decoration: none; font-weight: 500; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .title:hover { color: var(--red-text); }
    .year { color: var(--muted); font-size: .85rem; font-variant-numeric: tabular-nums; }
    .actions { position: absolute; right: 0; bottom: 0; display: flex; gap: .15rem; }
    .err { margin: 0; color: var(--red-text); font-size: .8rem; }
  `,
})
export class MovieCard {
  private session = inject(Session);
  private router = inject(Router);
  readonly movie = input.required<Movie>();
  protected src = computed(() => poster(this.movie().posterPath));
  protected year = computed(() => this.movie().releaseDate?.slice(0, 4) ?? '');
  protected fav = computed(() => this.session.has('favorites', this.movie().id));
  protected saved = computed(() => this.session.has('watchlist', this.movie().id));
  protected error = signal('');

  async toggle(list: ListName) {
    if (!this.session.signedIn()) {
      this.router.navigate(['/login'], { queryParams: { next: this.router.url } });
      return;
    }
    this.error.set('');
    await this.session.toggle(list, this.movie().id).catch(() => this.error.set('Couldn’t save. Try again.'));
  }
}
