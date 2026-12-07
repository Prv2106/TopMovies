import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface Movie {
  id: number;
  title: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string | null;
  voteAverage: number;
}
export interface MovieDetails extends Movie {
  tagline: string | null;
  runtime: number | null;
  genres: string[];
  trailerKey: string | null;
  watch: WatchProviders | null;
}
export interface Provider {
  id: number;
  name: string;
  logoPath: string;
}
export interface WatchProviders {
  region: string;
  link: string;
  stream: Provider[];
  rent: Provider[];
  buy: Provider[];
}
export interface MoviePage {
  page: number;
  totalPages: number;
  results: Movie[];
}
export interface Genre {
  id: number;
  name: string;
}
export interface User {
  id: string;
  username: string;
  displayName: string;
}
export interface Post {
  id: string;
  body: string;
  createdAt: string;
  editedAt: string | null;
  author: { username: string; displayName: string };
  mine: boolean;
  movie: Movie | null;
}
export type ListName = 'favorites' | 'watchlist';

export const poster = (path: string | null, size: 'w185' | 'w342' | 'w500' = 'w342') =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : null;
export const backdrop = (path: string | null) => (path ? `https://image.tmdb.org/t/p/w1280${path}` : null);

/** Turns any failed request into a message a person can act on. */
export function errorMessage(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'Can’t reach the server. Is it running?';
    return err.error?.error ?? 'Something went wrong. Please try again.';
  }
  return 'Something went wrong. Please try again.';
}

@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);
  private get = <T>(url: string, params: Record<string, string | number> = {}) =>
    firstValueFrom(this.http.get<T>(`/api${url}`, { params }));

  trending = () => this.get<MoviePage>('/movies/trending');
  popular = (page = 1) => this.get<MoviePage>('/movies/popular', { page });
  topRated = (page = 1) => this.get<MoviePage>('/movies/top-rated', { page });
  search = (q: string, page = 1) => this.get<MoviePage>('/movies/search', { q, page });
  discover = (genre: number, page = 1) => this.get<MoviePage>('/movies/discover', { genre, page });
  movie = (id: number) => this.get<MovieDetails>(`/movies/${id}`);
  genres = () => this.get<Genre[]>('/genres');

  me = () => this.get<User | null>('/auth/me');
  login = (login: string, password: string) =>
    firstValueFrom(this.http.post<User>('/api/auth/login', { login, password }));
  signup = (body: { username: string; displayName: string; password: string }) =>
    firstValueFrom(this.http.post<User>('/api/auth/signup', body));
  logout = () => firstValueFrom(this.http.post<void>('/api/auth/logout', {}));
  deleteAccount = (password: string) => firstValueFrom(this.http.delete<void>('/api/auth/me', { body: { password } }));

  libraryIds = () => this.get<Record<ListName, number[]>>('/library');
  library = (list: ListName, page = 1) => this.get<MoviePage>(`/library/${list}`, { page });
  addToList = (list: ListName, id: number) => firstValueFrom(this.http.put<void>(`/api/library/${list}/${id}`, {}));
  removeFromList = (list: ListName, id: number) => firstValueFrom(this.http.delete<void>(`/api/library/${list}/${id}`));

  posts = (before?: string) =>
    this.get<{ posts: Post[]; nextCursor: string | null }>('/posts', before ? { before } : {});
  createPost = (movieId: number, body: string) => firstValueFrom(this.http.post<{ id: string }>('/api/posts', { movieId, body }));
  editPost = (id: string, body: string) => firstValueFrom(this.http.patch<void>(`/api/posts/${id}`, { body }));
  deletePost = (id: string) => firstValueFrom(this.http.delete<void>(`/api/posts/${id}`));
}
