import { Component, OnInit, PendingTasks, RESPONSE_INIT, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, of, timeout } from 'rxjs';
import { SeoService } from '../../core/services/seo.service';
import { PostService } from '../../core/services/post.service';
import { ServerResponseService } from '../../core/services/server-response.service';
import { legacyPostSlug } from '../../core/utils/legacy-url';

@Component({
  selector: 'app-not-found',
  standalone: true,
  imports: [RouterLink],
  template: `
    @if (!resolving()) {
      <main class="notfound">
        <div class="notfound__box">
          <p class="notfound__code">404</p>
          <h1 class="notfound__title">Página não encontrada</h1>
          <p class="notfound__text">
            A página que você procura não existe ou foi movida. Que tal conhecer
            nossas viagens?
          </p>
          <div class="notfound__actions">
            <a routerLink="/" class="notfound__btn notfound__btn--primary">Ir para a Home</a>
            <a routerLink="/viagens" class="notfound__btn">Ver viagens</a>
          </div>
        </div>
      </main>
    } @else {
      <main class="notfound" aria-busy="true"></main>
    }
  `,
  styles: [`
    .notfound { display: flex; align-items: center; justify-content: center; min-height: 60vh; padding: 4rem 1.5rem; }
    .notfound__box { text-align: center; max-width: 520px; }
    .notfound__code { font-size: 5rem; font-weight: 800; color: #0a3d62; margin: 0; line-height: 1; }
    .notfound__title { font-size: 1.75rem; margin: 0.5rem 0 1rem; color: #1b1b1b; }
    .notfound__text { color: #555; margin-bottom: 2rem; }
    .notfound__actions { display: flex; gap: 1rem; justify-content: center; flex-wrap: wrap; }
    .notfound__btn { padding: 0.75rem 1.5rem; border-radius: 8px; text-decoration: none; border: 1px solid #0a3d62; color: #0a3d62; font-weight: 600; }
    .notfound__btn--primary { background: #0a3d62; color: #fff; }
  `]
})
export class NotFoundComponent implements OnInit {
  // No SSR, define o status HTTP 404 real (no browser o token é null).
  private readonly responseInit = inject(RESPONSE_INIT, { optional: true });
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly postService = inject(PostService);
  private readonly serverResponse = inject(ServerResponseService);
  private readonly pendingTasks = inject(PendingTasks);

  /** Conferindo se o endereço é de um post antigo (a página fica vazia nesse meio-tempo). */
  readonly resolving = signal(false);

  constructor(private seo: SeoService) {
    if (this.responseInit) {
      this.responseInit.status = 404;
    }
  }

  ngOnInit(): void {
    this.seo.setMeta({
      title: 'Página não encontrada',
      description: 'A página que você procura não existe ou foi movida.',
      noindex: true
    });
    this.redirectLegacyPost();
  }

  /**
   * Endereço de post do WordPress antigo (na raiz do site ou página de anexo
   * de foto, ver legacy-url.ts): se o post existe, redireciona para
   * /blog/<post>/ com 301, como o WordPress fazia. Senão, segue o 404.
   */
  private redirectLegacyPost(): void {
    // Só como página do endereço (rota '**'): a listagem do blog também usa
    // este componente para categoria ou página que não existe.
    if (!this.route.snapshot.data['legacyRedirect']) return;
    // No navegador, a primeira página já veio resolvida do servidor (SSR).
    if (!this.serverResponse.isServer && !this.router.navigated) return;

    const slug = legacyPostSlug(this.router.url);
    if (!slug) return;

    this.resolving.set(true);
    // Segura a renderização no servidor até a consulta terminar.
    const done = this.pendingTasks.add();
    this.postService.findPublishedSlug(slug).pipe(
      timeout(8000),
      catchError(() => of(null)),
      finalize(done)
    ).subscribe(postSlug => {
      if (postSlug) {
        this.serverResponse.permanentRedirect();
        this.router.navigateByUrl(`/blog/${postSlug}/`, { replaceUrl: true });
        return;
      }
      this.resolving.set(false);
    });
  }
}
