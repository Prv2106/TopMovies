import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, Movie, errorMessage } from '../core/api';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { Marquee } from '../ui/marquee';
import { MovieCard } from '../ui/movie-card';
import { MovieGrid } from '../ui/movie-grid';

const SPEED = 40;        // px per second
const RESUME_MS = 3000;  // pause after the last interaction

@Component({
  imports: [FormsModule, RouterLink, Icon, Marquee, MovieCard, MovieGrid],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="hero">
      <div class="wall" aria-hidden="true"><tm-marquee [movies]="wall()" [count]="4" [paused]="stopped()" /></div>
      <div class="hero-copy enter">
        <h1>Every great night starts with <span>a movie</span></h1>
        <p>Find what’s trending, keep a watchlist, and tell your people what they have to see next.</p>
        <form class="hero-search glass" role="search" (ngSubmit)="search()">
          <label for="hero-q" class="sr-only">Search movies</label>
          <tm-icon name="search" />
          <input id="hero-q" name="q" type="search" placeholder="Try “Interstellar”" maxlength="100" autocomplete="off" [(ngModel)]="query" />
          <button class="btn" type="submit">Search</button>
        </form>
        @if (!session.signedIn()) {
          <p class="cta"><a routerLink="/signup">Create a free account</a> to save favorites and share picks</p>
        }
      </div>
    </section>

    <section class="band" aria-labelledby="trending-h"
      (pointerenter)="hold()" (pointerleave)="release()" (focusin)="hold()" (focusout)="release()">
      <div class="band-head">
        <h2 id="trending-h">Trending this week</h2>
        <div class="arrows">
          @if (!reducedMotion) {
            <button class="icon-btn" type="button" [attr.aria-label]="stopped() ? 'Play moving posters' : 'Pause moving posters'"
              [attr.aria-pressed]="stopped()" (click)="stopped.set(!stopped())">
              <tm-icon [name]="stopped() ? 'play' : 'pause'" />
            </button>
          }
          <button class="icon-btn" type="button" aria-label="Scroll left" (click)="scroll(-1)"><tm-icon name="arrowLeft" /></button>
          <button class="icon-btn" type="button" aria-label="Scroll right" (click)="scroll(1)"><tm-icon name="arrowRight" /></button>
        </div>
      </div>
      <ul class="rail" #rail>
        @for (m of trending(); track m.id) {
          <li><tm-movie-card [movie]="m" /></li>
        }
        @if (!reducedMotion) {
          <!-- second copy makes the loop seamless; hidden from assistive tech and the tab order -->
          @for (m of trending(); track m.id) {
            <li aria-hidden="true" inert><tm-movie-card [movie]="m" /></li>
          }
        }
      </ul>
    </section>

    <section class="page" aria-labelledby="popular-h">
      <div class="page-head">
        <h2 id="popular-h">Popular right now</h2>
        <p>What everyone is watching, refreshed daily</p>
      </div>
      <tm-movie-grid [movies]="popular()" [loading]="loading()" [hasMore]="page < totalPages" [error]="error()"
        (more)="loadPopular(page + 1)" (retry)="loadPopular(page || 1)" />
    </section>
  `,
  styles: `
    .hero { position: relative; display: grid; place-items: center; min-height: min(88vh, 860px); margin-top: -4.5rem; overflow: hidden; isolation: isolate; }
    .wall { position: absolute; inset: -10% -5%; z-index: -1; display: grid; align-content: center; }
    .hero::before { content: ''; position: absolute; inset: 0; z-index: 0; pointer-events: none;
      background: radial-gradient(ellipse 60% 55% at 50% 50%, rgb(5 5 5 / .92) 20%, rgb(5 5 5 / .55) 60%, transparent 85%),
                  linear-gradient(var(--bg), transparent 22%, transparent 70%, var(--bg)); }
    .hero-copy { position: relative; z-index: 1; display: grid; justify-items: center; gap: 1.25rem; width: min(820px, 100% - 2.5rem); text-align: center; padding-top: 4rem; }
    h1 { font-size: clamp(3.4rem, 9vw, 7.5rem); line-height: .9; }
    h1 span { color: var(--red); }
    .hero-copy > p { margin: 0; max-width: 48ch; color: #d4d4d8; font-size: clamp(1.05rem, 1.6vw, 1.2rem); }
    .hero-search { display: flex; align-items: center; gap: .6rem; width: min(560px, 100%); padding: .4rem .4rem .4rem 1.1rem;
      border-radius: 999px; color: var(--muted); transition: border-color .2s; }
    .hero-search:focus-within { border-color: var(--red); }
    .hero-search input { flex: 1; min-width: 0; border: 0; background: transparent; outline: none; font-size: 1.05rem; color: var(--text); }
    .hero-search input::placeholder { color: #8a8a90; }
    .cta { margin: 0; color: var(--muted); }

    .band { width: var(--page); margin: 1rem auto 0; }
    .band-head { display: flex; align-items: end; justify-content: space-between; margin-bottom: 1.25rem; }
    h2 { font-size: clamp(2.2rem, 4vw, 3rem); }
    .arrows { display: flex; gap: .25rem; }
    .rail { list-style: none; margin: 0; padding: 0 0 1.5rem; display: grid; grid-auto-flow: column; grid-auto-columns: clamp(150px, 15vw, 200px); gap: 1.25rem;
      overflow-x: auto; scrollbar-width: thin; overscroll-behavior-x: contain;
      mask-image: linear-gradient(to right, transparent, #000 2%, #000 96%, transparent); }
    .rail li { padding-top: .5rem; }
  `,
})
export default class Home {
  private api = inject(Api);
  private router = inject(Router);
  protected session = inject(Session);
  private rail = viewChild.required<ElementRef<HTMLElement>>('rail');
  protected wall = signal<Movie[]>([]);
  protected trending = signal<Movie[]>([]);
  protected popular = signal<Movie[]>([]);
  protected loading = signal(true);
  protected error = signal('');
  protected query = '';
  protected page = 0;
  protected totalPages = 1;

  // Auto-scrolling trending rail (WCAG 2.2.2: it can be paused, and it stops for reduced motion).
  protected readonly reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  protected stopped = signal(false);
  private held = false;
  private resumeAt = 0;
  private pos = -1;

  constructor() {
    Promise.all([this.api.trending(), this.api.topRated()]).then(([t, r]) => {
      this.trending.set(t.results);
      this.wall.set([...t.results, ...r.results]);
    }).catch(() => {});
    this.loadPopular(1);

    if (this.reducedMotion) return;
    let frame = 0;
    let last = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(now - (last || now), 50) / 1000; // clamp: a hidden tab resumes without a jump
      last = now;
      const el = this.rail().nativeElement;
      if (this.stopped() || this.held || now < this.resumeAt) { this.pos = -1; return; }
      const clone = el.children[this.trending().length] as HTMLElement | undefined;
      if (!clone) return;
      const period = clone.offsetLeft - (el.children[0] as HTMLElement).offsetLeft;
      if (this.pos < 0) this.pos = el.scrollLeft; // pick up wherever arrows or a swipe left it
      this.pos += SPEED * dt;
      if (this.pos >= period) this.pos -= period;
      el.scrollLeft = this.pos; // own float accumulator: scrollLeft rounds sub-pixel steps away
    };
    afterNextRender(() => (frame = requestAnimationFrame(tick)));
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(frame));
  }

  protected hold() {
    this.held = true;
  }

  protected release() {
    this.held = false;
    this.resumeAt = performance.now() + RESUME_MS;
  }

  async loadPopular(page: number) {
    this.loading.set(true);
    this.error.set('');
    try {
      const res = await this.api.popular(page);
      const seen = new Set(this.popular().map((m) => m.id));
      this.popular.set(page === 1 ? res.results : [...this.popular(), ...res.results.filter((m) => !seen.has(m.id))]);
      this.page = res.page;
      this.totalPages = res.totalPages;
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.loading.set(false);
    }
  }

  search() {
    const q = this.query.trim();
    if (q) this.router.navigate(['/search'], { queryParams: { q } });
  }

  scroll(dir: number) {
    const rail = this.rail().nativeElement;
    this.resumeAt = performance.now() + RESUME_MS;
    rail.scrollBy({ left: dir * rail.clientWidth * 0.8, behavior: 'smooth' });
  }
}
