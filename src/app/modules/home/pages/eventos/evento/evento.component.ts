import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, Inject, OnDestroy, OnInit, PLATFORM_ID } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { EMPTY, Subject, catchError, switchMap, takeUntil } from 'rxjs';
import { PublicEventDetail, PublicEventsService } from '../../../../../core/services/public-events.service';
import { SeoService } from '../../../../../core/services/seo-service.service';
import { UserService } from '../../../../../core/services/user.service';
import {
  buildCalendarFile, dayLabel, eventIdFromSlug, eventPath, priceLabel, safeExternalUrl, ticketStatus, timeLabel
} from '../public-event.format';

@Component({ selector: 'app-evento', standalone: false, templateUrl: './evento.component.html' })
export class EventoComponent implements OnInit, OnDestroy {
  state: 'loading' | 'missing' | 'error' | 'ready' = 'loading';
  event: PublicEventDetail | null = null;
  day = '';
  time = '';
  price = '';
  status: string | null = null;
  ticketUrl: string | null = null;
  website: string | null = null;
  loggedIn = false;
  copyMessage = '';

  private readonly reload = new Subject<void>();
  private readonly destroyed = new Subject<void>();

  constructor(
    private readonly route: ActivatedRoute,
    private readonly publicEvents: PublicEventsService,
    private readonly userService: UserService,
    private readonly seoService: SeoService,
    @Inject(DOCUMENT) private readonly document: Document,
    @Inject(PLATFORM_ID) private readonly platformId: object
  ) {}

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.reload.pipe(switchMap(() => this.fetch()), takeUntil(this.destroyed)).subscribe((event) => this.show(event));
    this.route.paramMap.pipe(takeUntil(this.destroyed)).subscribe(() => this.load());
  }

  ngOnDestroy(): void { this.destroyed.next(); }

  load(): void { this.reload.next(); }

  copyLink(): void {
    const copied = this.document.defaultView?.navigator.clipboard?.writeText(this.publicUrl());
    if (!copied) { this.copyMessage = 'Copie o endereço na barra do navegador.'; return; }
    copied.then(
      () => { this.copyMessage = 'Link copiado.'; },
      () => { this.copyMessage = 'Copie o endereço na barra do navegador.'; }
    );
  }

  addToCalendar(): void {
    if (!this.event?.startingDatetime) return;
    const file = new Blob([buildCalendarFile(this.event, this.publicUrl())], { type: 'text/calendar;charset=utf-8' });
    const link = this.document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = `evento-${this.event.id}.ics`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  private fetch() {
    this.state = 'loading';
    this.copyMessage = '';
    const id = eventIdFromSlug(this.route.snapshot.paramMap.get('slug'));
    if (id === null) { this.showMissing(); return EMPTY; }
    return this.publicEvents.getById(id).pipe(catchError((error: HttpErrorResponse) => {
      if (error.status === 404) this.showMissing();
      else this.state = 'error';
      return EMPTY;
    }));
  }

  private show(event: PublicEventDetail): void {
    this.event = event;
    this.day = dayLabel(event);
    this.time = timeLabel(event);
    this.price = priceLabel(event, 'full');
    this.status = event.ended ? null : ticketStatus(event);
    this.ticketUrl = event.ended || this.status ? null : safeExternalUrl(event.ticketUrl);
    this.website = safeExternalUrl(event.website);
    this.loggedIn = !!this.userService.getUser();
    this.state = 'ready';
    this.seoService.updateMetaTags(
      `${event.eventName} | BraFurries`,
      `${this.day}, em ${event.city} (${event.localeAbbrev}). ${event.description ?? ''}`.trim().slice(0, 160),
      { image: event.eventLogoUrl ?? undefined }
    );
  }

  private showMissing(): void {
    this.state = 'missing';
    this.seoService.updateMetaTags('Evento não encontrado | BraFurries', 'Veja a agenda de eventos furry pelo Brasil.', { indexable: false });
  }

  private publicUrl(): string { return `${this.document.location.origin}${eventPath(this.event!)}`; }
}
