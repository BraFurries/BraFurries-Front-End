import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { PublicEventsService } from '../../../../../core/services/public-events.service';
import { publicEvent } from '../public-event.format.spec';
import { AgendaComponent } from './agenda.component';

registerLocaleData(localePt);

describe('AgendaComponent', () => {
  let fixture: ComponentFixture<AgendaComponent>;
  const service = { getUpcoming: jasmine.createSpy('getUpcoming') };

  const start = () => {
    fixture = TestBed.createComponent(AgendaComponent);
    fixture.detectChanges();
  };
  const names = () => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-event] .text-xl'))
    .map((element) => element.textContent?.trim());

  beforeEach(() => TestBed.configureTestingModule({
    declarations: [AgendaComponent],
    imports: [FormsModule, RouterTestingModule],
    providers: [{ provide: PublicEventsService, useValue: service }],
    schemas: [NO_ERRORS_SCHEMA]
  }));

  it('groups by month and filters by state, price and text without accents', () => {
    service.getUpcoming.and.returnValue(of([
      publicEvent(),
      publicEvent({ id: 8, eventName: 'Meet', city: 'São Paulo', localeAbbrev: 'SP', localeName: 'São Paulo', price: 0 }),
      publicEvent({ id: 9, eventName: 'Jogos', startingDatetime: '2027-02-20T14:00:00', endingDatetime: '2027-02-20T18:00:00' })
    ]));
    start();
    const component = fixture.componentInstance;
    expect(component.months.map((month) => [month.name, month.items.length])).toEqual([['Janeiro de 2027', 2], ['Fevereiro de 2027', 1]]);
    expect(component.states.map((state) => state.abbrev)).toEqual(['PR', 'SP']);

    component.query = 'sao';
    component.applyFilters();
    fixture.detectChanges();
    expect(names()).toEqual(['Meet']);

    component.uf = 'PR';
    component.applyFilters();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nenhum evento com esses filtros');

    component.clearFilters();
    component.onlyFree = true;
    component.applyFilters();
    fixture.detectChanges();
    expect(names()).toEqual(['Meet']);
  });

  it('tells an empty agenda from a failure and lets the visitor retry', () => {
    service.getUpcoming.and.returnValue(throwError(() => new Error('offline')));
    start();
    expect(fixture.nativeElement.textContent).toContain('Não conseguimos carregar a agenda');

    service.getUpcoming.and.returnValue(of([]));
    fixture.nativeElement.querySelector('[role=alert] button').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nenhum evento marcado por enquanto');
  });
});
