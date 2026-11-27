import { ChangeDetectorRef, Component, HostListener, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute } from '@angular/router';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { PostService } from '../../../core/services/post.service';
import { CategoryService } from '../../../core/services/category.service';
import { TripService } from '../../../core/services/trip.service';
import { UploadService } from '../../../core/services/upload.service';
import { Post, Category } from '../../../core/models/post.model';
import { Trip } from '../../../core/models/trip.model';
import { ImageUploadComponent } from '../../../shared/components/image-upload/image-upload.component';
import { RichTextEditorComponent } from '../../../shared/components/rich-text-editor/rich-text-editor.component';
import { SavingOverlayComponent } from '../../../shared/components/saving-overlay/saving-overlay.component';
import { UnsavedChangesModalComponent } from '../../../shared/components/unsaved-changes-modal/unsaved-changes-modal.component';
import { UnsavedFormBase } from '../../../shared/components/unsaved-changes-modal/unsaved-form.base';
import { BlogDetailComponent } from '../../blog/blog-detail.component';
import { DEFAULT_POST_AUTHOR, POST_AUTHOR_OPTIONS, isPlaceholderAuthor } from '../../../core/utils/post-author';
import { firstValueFrom, timeout } from 'rxjs';

@Component({
  selector: 'app-post-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, ImageUploadComponent, RichTextEditorComponent, SavingOverlayComponent, UnsavedChangesModalComponent, BlogDetailComponent],
  templateUrl: './post-form.component.html',
  styleUrl: './post-form.component.scss'
})
export class PostFormComponent extends UnsavedFormBase implements OnInit {
  postForm: FormGroup;

  protected fieldLabels: Record<string, string> = {
    title: 'Título',
    slug: 'Slug',
    excerpt: 'Resumo',
    content: 'Conteúdo',
    featuredImage: 'Imagem destacada',
    publishedAt: 'Data de publicação',
    categoryId: 'Categoria',
    authorName: 'Assinatura',
    tags: 'Tags',
    relatedTrips: 'Viagens relacionadas',
    status: 'Status',
    metaTitle: 'Meta título (SEO)',
    metaDescription: 'Meta descrição (SEO)',
    ogImage: 'Imagem de compartilhamento (SEO)'
  };

  protected getMainForm(): FormGroup { return this.postForm; }
  protected async triggerSave(): Promise<void> { await this.onSubmit(); }

  categories: Category[] = [];
  trips: Trip[] = [];
  /** Viagens relacionadas a este post que foram excluídas e saíram da seleção. */
  deletedRelatedTrips = 0;
  /** Ids de todas as viagens cadastradas (null até o Firestore responder). */
  private tripCatalogIds: Set<number> | null = null;
  private postLoaded = false;
  loading = false;
  saving = false;
  savingStep = '';
  error: string | null = null;
  isEditMode = false;
  postId: number | null = null;
  readonly draftMediaId = `draft-${Date.now()}`;
  mediaUploading = false;

  /** Assinaturas oferecidas no formulário (+ a atual do post, se for outra). */
  authorOptions: string[] = [...POST_AUTHOR_OPTIONS];
  private loadedAuthor: Post['author'] | null = null;
  private loadedOgImage = '';

  /** Post montado a partir do formulário para a pré-visualização (null = fechada). */
  previewPost: Post | null = null;
  private previewImageUrl: string | null = null;
  @ViewChild(BlogDetailComponent) private previewDetail?: BlogDetailComponent;

  constructor(
    private fb: FormBuilder,
    private postService: PostService,
    private categoryService: CategoryService,
    private tripService: TripService,
    private uploadService: UploadService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {
    super();
    this.postForm = this.fb.group({
      title: ['', [Validators.required, Validators.minLength(3)]],
      slug: ['', [Validators.required]],
      excerpt: ['', [Validators.required, Validators.maxLength(200)]],
      content: ['', [Validators.required, Validators.minLength(50)]],
      featuredImage: [''],
      contentImages: [[]],
      categoryId: ['', [Validators.required]],
      authorName: [DEFAULT_POST_AUTHOR, [Validators.required]],
      tags: [''],
      relatedTrips: [[]],
      status: ['draft', [Validators.required]],
      publishedAt: [''],
      // SEO (opcionais; vazio => fallback automático para title/excerpt/imagem)
      metaTitle: ['', [Validators.maxLength(70)]],
      metaDescription: ['', [Validators.maxLength(160)]],
      ogImage: ['']
    });
  }

  ngOnInit() {
    this.loadCategories();
    this.loadTrips();
    this.setupSlugGeneration();
    this.checkEditMode();
  }

  checkEditMode() {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.isEditMode = true;
      this.postId = parseInt(id, 10);
      this.loadPost(this.postId);
    }
  }

  loadPost(id: number) {
    this.loading = true;
    this.postService.getPost(id).subscribe({
      next: (post) => {
        // "Administrador" era um valor fixo do código, não uma assinatura real.
        const currentAuthor = String(post.author?.name || '').trim();
        const authorName = isPlaceholderAuthor(currentAuthor) ? DEFAULT_POST_AUTHOR : currentAuthor;
        if (!this.authorOptions.includes(authorName)) {
          this.authorOptions = [...POST_AUTHOR_OPTIONS, authorName];
        }
        this.loadedAuthor = post.author || null;

        this.postForm.patchValue({
          title: post.title,
          slug: post.slug,
          excerpt: post.excerpt,
          content: this.mergeLegacyImagesIntoContent(post.content || '', post.contentImages || []),
          featuredImage: post.featuredImage || '',
          contentImages: [],
          categoryId: post.categoryId,
          authorName,
          tags: (post.tags || []).join(', '),
          relatedTrips: (post.relatedTrips || []).map(id => Number(id)).filter(Boolean).slice(0, 3),
          status: post.status || 'draft',
          publishedAt: this.toDateTimeLocal(post.publishedAt),
          metaTitle: post.metaTitle || '',
          metaDescription: post.metaDescription || '',
          ogImage: post.ogImage || ''
        });
        this.loadedOgImage = post.ogImage || '';
        this.postForm.markAsPristine();
        this.postLoaded = true;
        this.dropDeletedRelatedTrips();
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.error = 'Erro ao carregar post';
        this.loading = false;
        this.cdr.markForCheck();
        console.error(err);
      }
    });
  }

  loadCategories() {
    this.categoryService.getAllCategories().subscribe({
      next: (categories) => {
        this.categories = categories.filter(c => c.type === 'blog' || c.type === 'both');
        this.cdr.markForCheck();
      },
      error: (err) => console.error('Erro ao carregar categorias', err)
    });
  }

  loadTrips() {
    // Índice leve (id, título...) e não as viagens inteiras: aqui só se escolhe
    // pelo título. O limite cobre o catálogo todo, senão uma viagem que ficasse
    // de fora seria tratada como excluída em dropDeletedRelatedTrips().
    let latest: Trip[] = [];
    this.tripService.getTrips({ light: true, limit: 1000 }).subscribe({
      next: (response) => {
        latest = response.data;
        this.trips = response.data;
        this.cdr.markForCheck();
      },
      error: (err) => console.error('Erro ao carregar viagens', err),
      complete: () => {
        // A última leitura é a do Firestore (a primeira é o cache local). Vazia
        // quer dizer que a leitura falhou (o serviço troca o erro por []): aí
        // não dá para afirmar que alguma viagem foi excluída.
        if (!latest.length) return;
        this.tripCatalogIds = new Set(latest.map(trip => Number(trip.id)));
        this.dropDeletedRelatedTrips();
      }
    });
  }

  /**
   * Tira da seleção as viagens relacionadas que foram excluídas do site.
   *
   * O post guarda só os ids. Quando uma viagem é excluída, o id continua no
   * post: contava nas 3 permitidas, mas não aparecia marcado na lista. O post
   * ficava com "3/3 selecionadas", uma viagem marcada e as demais bloqueadas.
   * A correção fica gravada quando o post é salvo. Até lá o blog já não as
   * exibe, porque só mostra viagens que existem.
   */
  private dropDeletedRelatedTrips() {
    if (!this.tripCatalogIds || (this.isEditMode && !this.postLoaded)) return;
    const catalog = this.tripCatalogIds;
    const selected = this.selectedRelatedTripIds;
    const kept = selected.filter(id => catalog.has(id));
    if (kept.length === selected.length) return;
    this.deletedRelatedTrips = selected.length - kept.length;
    // Sem markAsDirty: é uma limpeza, não uma alteração feita pela pessoa.
    this.postForm.get('relatedTrips')?.setValue(kept);
    this.cdr.markForCheck();
  }

  get selectedRelatedTripIds(): number[] {
    return (this.postForm.get('relatedTrips')?.value || [])
      .map((id: string | number) => Number(id))
      .filter(Boolean);
  }

  isTripSelected(tripId: number): boolean {
    return this.selectedRelatedTripIds.includes(Number(tripId));
  }

  canSelectRelatedTrip(tripId: number): boolean {
    return this.isTripSelected(tripId) || this.selectedRelatedTripIds.length < 3;
  }

  toggleRelatedTrip(tripId: number) {
    const id = Number(tripId);
    const selected = this.selectedRelatedTripIds;
    const next = selected.includes(id)
      ? selected.filter(selectedId => selectedId !== id)
      : selected.length < 3
        ? [...selected, id]
        : selected;

    this.postForm.get('relatedTrips')?.setValue(next);
    this.postForm.get('relatedTrips')?.markAsDirty();
  }

  setupSlugGeneration() {
    this.postForm.get('title')?.valueChanges.subscribe(title => {
      if (title && !this.isEditMode) {
        const slug = this.postService.generateSlug(title);
        this.postForm.patchValue({ slug }, { emitEvent: false });
      }
    });
  }

  async onSubmit() {
    if (this.saving) return;
    if (this.mediaUploading) {
      this.error = 'Aguarde o envio da imagem do conteúdo terminar antes de salvar.';
      return;
    }
    if (this.postForm.invalid) {
      this.markFormGroupTouched(this.postForm);
      return;
    }

    this.saving = true;
    this.markSaving(true);
    this.error = null;
    this.savingStep = 'Salvando informações...';

    try {
      const formValue = this.postForm.value;
      const { featuredImage, ogImage, authorName, ...baseValue } = formValue;

      const featuredFile = featuredImage instanceof File ? featuredImage : null;
      const existingFeatured = featuredImage instanceof File ? '' : String(featuredImage || '');
      const ogImageFile = ogImage instanceof File ? ogImage : null;
      const existingOgImage = ogImageFile ? this.loadedOgImage : String(ogImage || '');

      const basePostData: Partial<Post> = {
        ...baseValue,
        featuredImage: existingFeatured,
        ogImage: existingOgImage,
        // Cópia da categoria junto do post, como nos posts migrados do WordPress:
        // é o que o site exibe sem precisar consultar a coleção de categorias.
        category: this.categorySnapshot(formValue.categoryId),
        author: this.buildAuthor(authorName),
        tags: this.parseTags(formValue.tags),
        relatedTrips: (formValue.relatedTrips || []).map((id: string | number) => Number(id)).filter(Boolean).slice(0, 3),
        contentImages: [],
        publishedAt: this.fromDateTimeLocal(formValue.publishedAt)
      };

      const saved = this.isEditMode && this.postId
        ? await firstValueFrom(this.postService.updatePost(this.postId, basePostData))
        : await firstValueFrom(this.postService.createPost(basePostData));

      const postIdToUse = saved?.id || this.postId;
      if (postIdToUse) {
        this.postId = postIdToUse;
        this.isEditMode = true;
      }

      if ((featuredFile || ogImageFile) && postIdToUse) {
        this.savingStep = 'Enviando imagens para o Firebase Storage...';
        this.cdr.markForCheck();
        const updates: Partial<Post> = {};

        try {
          if (ogImageFile) {
            const uploaded = await firstValueFrom(
              this.uploadService.uploadToEntity(ogImageFile, 'posts', postIdToUse).pipe(timeout(45000))
            );
            updates.ogImage = uploaded.url;
          }

          if (featuredFile) {
            const uploaded = await firstValueFrom(
              this.uploadService.uploadToEntity(featuredFile, 'posts', postIdToUse).pipe(timeout(45000))
            );
            updates.featuredImage = uploaded.url;
          }

          if (Object.keys(updates).length > 0) {
            await firstValueFrom(this.postService.updatePost(postIdToUse, updates));
          }
        } catch (uploadErr: any) {
          this.error = `Post salvo, mas falhou o upload da imagem: ${uploadErr?.message || 'erro desconhecido'}. Edite o post novamente para tentar enviar a imagem.`;
          console.error('Upload error', uploadErr);
          this.saving = false;
          this.savingStep = '';
          this.markSaving(false, false);
          throw uploadErr;
        }
      }

      this.postForm.markAsPristine();
      this.markSaving(false, true);
      this.router.navigate(['/admin/posts']);
    } catch (err) {
      this.error ||= err instanceof Error ? err.message : 'Erro ao salvar post';
      console.error(err);
      this.markSaving(false, false);
      throw err;
    } finally {
      this.saving = false;
      this.savingStep = '';
      this.cdr.markForCheck();
    }
  }

  onCancel() {
    this.router.navigate(['/admin/posts']);
  }

  /** Abre o post como ficará no site, com o que está no formulário (nada é salvo). */
  openPreview() {
    const value = this.postForm.getRawValue();
    const now = new Date();
    this.revokePreviewImage();
    if (value.featuredImage instanceof File) {
      this.previewImageUrl = URL.createObjectURL(value.featuredImage);
    }

    this.previewPost = {
      id: this.postId ?? 0,
      title: value.title || 'Post sem título',
      slug: value.slug || '',
      content: value.content || '',
      excerpt: value.excerpt || '',
      featuredImage: this.previewImageUrl || (value.featuredImage ? String(value.featuredImage) : undefined),
      categoryId: Number(value.categoryId) || 0,
      category: this.findCategory(value.categoryId),
      tags: this.parseTags(value.tags),
      relatedTrips: this.selectedRelatedTripIds.slice(0, 3),
      status: 'published',
      publishedAt: this.fromDateTimeLocal(value.publishedAt) || now,
      createdAt: now,
      updatedAt: now,
      author: { id: 1, name: value.authorName || DEFAULT_POST_AUTHOR }
    };
  }

  closePreview() {
    this.previewPost = null;
    this.revokePreviewImage();
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    // O primeiro Esc fecha o lightbox da galeria (se aberto); o seguinte, a prévia.
    if (this.previewPost && !this.previewDetail?.lightboxOpen) {
      this.closePreview();
    }
  }

  override ngOnDestroy() {
    this.revokePreviewImage();
    super.ngOnDestroy();
  }

  private revokePreviewImage() {
    if (this.previewImageUrl) {
      URL.revokeObjectURL(this.previewImageUrl);
      this.previewImageUrl = null;
    }
  }

  private findCategory(categoryId: unknown): Category | undefined {
    return this.categories.find(category => Number(category.id) === Number(categoryId));
  }

  /** Categoria sem campos `undefined` (o Firestore rejeita undefined aninhado). */
  private categorySnapshot(categoryId: unknown): Category | undefined {
    const category = this.findCategory(categoryId);
    return category
      ? Object.fromEntries(Object.entries(category).filter(([, value]) => value !== undefined)) as unknown as Category
      : undefined;
  }

  private buildAuthor(name: string): Post['author'] {
    const authorName = String(name || '').trim() || DEFAULT_POST_AUTHOR;
    return this.loadedAuthor?.name === authorName ? this.loadedAuthor : { id: 1, name: authorName };
  }

  private parseTags(value: unknown): string[] {
    return String(value || '').split(',').map(tag => tag.trim()).filter(Boolean);
  }

  markFormGroupTouched(formGroup: FormGroup) {
    Object.keys(formGroup.controls).forEach(key => {
      const control = formGroup.get(key);
      control?.markAsTouched();
    });
  }

  isFieldInvalid(fieldName: string): boolean {
    const field = this.postForm.get(fieldName);
    return !!(field && field.invalid && field.touched);
  }

  getFieldError(fieldName: string): string {
    const field = this.postForm.get(fieldName);
    if (field?.errors) {
      if (field.errors['required']) return 'Campo obrigatório';
      if (field.errors['minlength']) return `Mínimo de ${field.errors['minlength'].requiredLength} caracteres`;
      if (field.errors['maxlength']) return `Máximo de ${field.errors['maxlength'].requiredLength} caracteres`;
    }
    return '';
  }

  private toDateTimeLocal(value?: Date | string): string {
    if (!value) return '';
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  }

  onMediaBusyChange(busy: boolean) {
    this.mediaUploading = busy;
  }

  override canSubmit(): boolean {
    return !this.mediaUploading && this.postForm.valid;
  }

  private fromDateTimeLocal(value?: string): Date | undefined {
    if (!value) return undefined;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
  }

  private mergeLegacyImagesIntoContent(content: string, images: string[]): string {
    const missingImages = images.filter(url => url && !content.includes(url));
    if (!missingImages.length) return content;
    const gallery = missingImages
      .map(url => `<figure><img src="${url.replace(/"/g, '&quot;')}" alt=""><figcaption></figcaption></figure>`)
      .join('');
    return `${content}${gallery}`;
  }
}
