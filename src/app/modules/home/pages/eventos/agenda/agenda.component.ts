import { isPlatformBrowser } from '@angular/common';
import { Component, Inject, OnInit, PLATFORM_ID } from '@angular/core';
import { PublicEvent, PublicEventsService } from '../../../../../core/services/public-events.service';
import { SeoService } from '../../../../../core/services/seo-service.service';
import {
  dayLabel, dayNumber, eventPath, isFree, isSingleDay, monthLabel, normalizeText, priceLabel, ticketStatus, timeLabel, weekday
} from '../public-event.format';

interface AgendaItem {
  path: string; day: string; weekday: string; name: string; place: string; when: string; price: string; status: string | null;
}

@Component({ selector: 'app-agenda', standalone: false, templateUrl: './agenda.component.html' })
export class AgendaComponent implements OnInit {
  state: 'loading' | 'error' | 'ready' = 'loading';
  query = '';
  uf = '';
  onlyFree = false;
  states: { abbrev: string; name: string }[] = [];
  months: { name: string; items: AgendaItem[] }[] = [];
  total = 0;
  events: PublicEvent[] = [];

  constructor(
    private readonly publicEvents: PublicEventsService,
    private readonly seoService: SeoService,
    @Inject(PLATFORM_ID) private readonly platformId: object
  ) {}

  ngOnInit(): void {
    this.seoService.updateMetaTags(
      'Eventos furry pelo Brasil | BraFurries',
      'Agenda de encontros e eventos furry no Brasil: veja datas, cidades e valores e encontre o próximo perto de você.'
    );
    // The page is prerendered at build time, when the agenda would go stale.
    if (isPlatformBrowser(this.platformId)) this.load();
  }

  load(): void {
    this.state = 'loading';
    this.publicEvents.getUpcoming().subscribe({
      next: (events) => {
        this.events = events;
        this.states = Array.from(new Map(events.map((event) => [event.localeAbbrev, event.localeName])))
          .map(([abbrev, name]) => ({ abbrev, name }))
          .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
        this.applyFilters();
        this.state = 'ready';
      },
      error: () => { this.state = 'error'; }
    });
  }

  applyFilters(): void {
    const query = normalizeText(this.query);
    const found = this.events.filter((event) =>
      (!this.uf || event.localeAbbrev === this.uf)
      && (!this.onlyFree || isFree(event))
      && normalizeText(`${event.eventName} ${event.city}`).includes(query));

    const months = new Map<string, AgendaItem[]>();
    found.forEach((event) => {
      const month = monthLabel(event);
      months.set(month, [...(months.get(month) ?? []), this.toItem(event)]);
    });
    this.months = Array.from(months, ([name, items]) => ({ name, items }));
    this.total = found.length;
  }

  clearFilters(): void {
    this.query = '';
    this.uf = '';
    this.onlyFree = false;
    this.applyFilters();
  }

  private toItem(event: PublicEvent): AgendaItem {
    return {
      path: eventPath(event),
      day: dayNumber(event),
      weekday: weekday(event),
      name: event.eventName,
      place: [event.pointName, `${event.city} (${event.localeAbbrev})`].filter(Boolean).join(', '),
      when: isSingleDay(event) ? timeLabel(event) : dayLabel(event),
      price: priceLabel(event),
      status: ticketStatus(event)
    };
  }
}
