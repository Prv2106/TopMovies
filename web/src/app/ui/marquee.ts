import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Movie, poster } from '../core/api';

/** Endless rows of posters drifting in alternating directions. The list is doubled so the loop is seamless. */
@Component({
  selector: 'tm-marquee',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.paused]': 'paused()' },
  template: `
    @for (row of rows(); track $index; let odd = $odd) {
      <div class="row" [class.reverse]="odd" [style.--speed]="(70 + $index * 14) + 's'">
        <div class="track">
          @for (m of row; track $index) {
            <a [routerLink]="['/movie', m.id]" [attr.tabindex]="-1" [attr.aria-hidden]="true">
              <img [src]="src(m)" alt="" width="185" height="278" decoding="async" />
            </a>
          }
        </div>
      </div>
    }
  `,
  styles: `
    :host { display: grid; gap: 1rem; transform: perspective(1400px) rotateX(14deg) rotateZ(-6deg) scale(1.15); transform-origin: center; }
    .row { overflow: hidden; }
    .track { display: flex; gap: 1rem; width: max-content; animation: drift var(--speed) linear infinite; }
    .reverse .track { animation-direction: reverse; }
    :host:hover .track, :host.paused .track { animation-play-state: paused; }
    a { display: block; flex: none; width: clamp(110px, 11vw, 170px); aspect-ratio: 2/3; border-radius: 12px; overflow: hidden;
      background: var(--surface-1); transition: transform .5s var(--ease-out), filter .5s; filter: saturate(.75) brightness(.7); }
    a:hover { transform: translateY(-4px); filter: none; }
    img { width: 100%; height: 100%; object-fit: cover; }
    @keyframes drift { to { transform: translateX(-50%); } }
    @media (prefers-reduced-motion: reduce) { .track { animation: none; } }
  `,
})
export class Marquee {
  readonly movies = input.required<Movie[]>();
  readonly count = input(3);
  readonly paused = input(false);
  protected src = (m: Movie) => poster(m.posterPath, 'w185');
  protected rows = computed(() => {
    const all = this.movies();
    if (!all.length) return [];
    return Array.from({ length: this.count() }, (_, r) => {
      let row = all.filter((_, i) => i % this.count() === r);
      if (!row.length) row = all;
      while (row.length < 10) row = [...row, ...row]; // a row must be wider than the screen
      return [...row, ...row];
    });
  });
}
