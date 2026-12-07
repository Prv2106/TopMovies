import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Movie } from '../core/api';
import { MovieCard } from './movie-card';

/** Responsive poster grid with skeletons, empty and error states, and "Load more". */
@Component({
  selector: 'tm-movie-grid',
  imports: [MovieCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (error()) {
      <div class="state" role="alert"><p>{{ error() }}</p><button class="btn ghost" type="button" (click)="retry.emit()">Try again</button></div>
    } @else if (!loading() && movies().length === 0) {
      <div class="state"><p>{{ empty() }}</p><ng-content select="[empty]" /></div>
    } @else {
      <ul class="grid" [attr.aria-busy]="loading()">
        @for (m of movies(); track m.id) {
          <li><tm-movie-card [movie]="m" /></li>
        }
        @if (loading()) {
          @for (s of skeletons; track s) { <li class="skeleton" aria-hidden="true"></li> }
        }
      </ul>
      @if (hasMore() && !loading()) {
        <div class="more"><button class="btn ghost" type="button" (click)="more.emit()">Load more</button></div>
      }
    }
  `,
  styles: `
    .grid { list-style: none; margin: 0; padding: 0; display: grid; gap: 2rem 1.25rem; grid-template-columns: repeat(auto-fill, minmax(min(42vw, 170px), 1fr)); }
    .skeleton { aspect-ratio: 2/3; border-radius: var(--radius); background: linear-gradient(100deg, var(--surface-1) 30%, var(--surface-2) 50%, var(--surface-1) 70%) 0 0/300% 100%; animation: shimmer 1.4s linear infinite; }
    .more { display: flex; justify-content: center; margin-top: 3rem; }
    .state { display: grid; justify-items: center; gap: 1rem; padding: 4rem 1rem; color: var(--muted); text-align: center; }
    .state p { margin: 0; font-size: 1.1rem; }
  `,
})
export class MovieGrid {
  readonly movies = input.required<Movie[]>();
  readonly loading = input(false);
  readonly hasMore = input(false);
  readonly error = input('');
  readonly empty = input('Nothing here yet.');
  readonly more = output();
  readonly retry = output();
  protected skeletons = Array.from({ length: 10 }, (_, i) => i);
}
