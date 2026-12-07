import { Routes } from '@angular/router';
import { signedInGuard } from './core/session';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./pages/home'), title: 'TopMovies' },
  { path: 'top-rated', loadComponent: () => import('./pages/browse'), data: { mode: 'top-rated' }, title: 'Top rated · TopMovies' },
  { path: 'genres', loadComponent: () => import('./pages/browse'), data: { mode: 'genre' }, title: 'Genres · TopMovies' },
  { path: 'genres/:genre', loadComponent: () => import('./pages/browse'), data: { mode: 'genre' }, title: 'Genres · TopMovies' },
  { path: 'search', loadComponent: () => import('./pages/browse'), data: { mode: 'search' }, title: 'Search · TopMovies' },
  { path: 'movie/:id', loadComponent: () => import('./pages/movie'), title: 'Movie · TopMovies' },
  { path: 'feed', loadComponent: () => import('./pages/feed'), canActivate: [signedInGuard], title: 'Community · TopMovies' },
  { path: 'favorites', loadComponent: () => import('./pages/library'), canActivate: [signedInGuard], data: { list: 'favorites' }, title: 'Favorites · TopMovies' },
  { path: 'watchlist', loadComponent: () => import('./pages/library'), canActivate: [signedInGuard], data: { list: 'watchlist' }, title: 'Watchlist · TopMovies' },
  { path: 'account', loadComponent: () => import('./pages/account'), canActivate: [signedInGuard], title: 'Account · TopMovies' },
  { path: 'login', loadComponent: () => import('./pages/auth'), data: { mode: 'login' }, title: 'Sign in · TopMovies' },
  { path: 'signup', loadComponent: () => import('./pages/auth'), data: { mode: 'signup' }, title: 'Create account · TopMovies' },
  { path: '**', loadComponent: () => import('./pages/not-found'), title: 'Not found · TopMovies' },
];
