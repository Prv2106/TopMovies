import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page nf">
      <p class="code" aria-hidden="true">404</p>
      <h1>This reel is missing</h1>
      <p>The page you’re looking for was cut from the final edit.</p>
      <a class="btn" routerLink="/">Back to Discover</a>
    </section>
  `,
  styles: `
    .nf { display: grid; justify-items: center; gap: 1rem; text-align: center; padding-block: 6rem; }
    .code { margin: 0; font-family: var(--font-display); font-size: clamp(8rem, 28vw, 18rem); font-weight: 400; line-height: .85; letter-spacing: .02em; color: transparent;
      -webkit-text-stroke: 2px var(--red); }
    h1 { font-size: clamp(2.4rem, 5vw, 3.4rem); }
    p { margin: 0; color: var(--muted); }
  `,
})
export default class NotFound {}
