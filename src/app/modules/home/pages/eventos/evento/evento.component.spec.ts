import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { HttpErrorResponse } from '@angular/common/http';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { PublicEventDetail, PublicEventsService } from '../../../../../core/services/public-events.service';
import { UserService } from '../../../../../core/services/user.service';
import { publicEvent } from '../public-event.format.spec';
import { EventoComponent } from './evento.component';

registerLocaleData(localePt);

describe('EventoComponent', () => {
  let fixture: ComponentFixture<EventoComponent>;
  const service = { getById: jasmine.createSpy('getById') };
  const users = { getUser: jasmine.createSpy('getUser') };
  const text = () => fixture.nativeElement.textContent as string;

  const detail = (changes: Partial<PublicEventDetail> = {}): PublicEventDetail => ({
    ...publicEvent(), description: 'Venha!', hostName: 'Fulano', website: null, ticketUrl: 'https://ingresso.exemplo',
    hasGroupChat: true, ended: false, ...changes
  });

  const start = (slug = '7-boliche') => {
    const paramMap = convertToParamMap({ slug });
    TestBed.configureTestingModule({
      declarations: [EventoComponent],
      imports: [RouterTestingModule],
      providers: [
        { provide: PublicEventsService, useValue: service },
        { provide: UserService, useValue: users },
        { provide: ActivatedRoute, useValue: { paramMap: of(paramMap), snapshot: { paramMap } } }
      ],
      schemas: [NO_ERRORS_SCHEMA]
    });
    fixture = TestBed.createComponent(EventoComponent);
    fixture.detectChanges();
  };

  beforeEach(() => { service.getById.calls.reset(); users.getUser.and.returnValue(null); });

  it('invites visitors to sign in for the address and the group', () => {
    service.getById.and.returnValue(of(detail()));
    start();
    expect(service.getById).toHaveBeenCalledOnceWith(7);
    expect(text()).toContain('Entre para ver o endereço completo');
    expect(text()).toContain('Entre para ver o grupo dos participantes');
    expect(text()).toContain('Comprar ingresso');
  });

  it('does not sell tickets for an event that is over or sold out', () => {
    service.getById.and.returnValue(of(detail({ ended: true })));
    start();
    expect(text()).toContain('Este evento já aconteceu.');
    expect(text()).not.toContain('Comprar ingresso');
    expect(text()).not.toContain('Adicionar ao calendário');

    service.getById.and.returnValue(of(detail({ outOfTickets: true })));
    fixture.componentInstance.load();
    fixture.detectChanges();
    expect(text()).toContain('Ingressos esgotados');
    expect(text()).not.toContain('Comprar ingresso');
  });

  it('separates a missing event from a failure that can be retried', () => {
    service.getById.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    start();
    expect(text()).toContain('Não conseguimos carregar o evento');

    service.getById.and.returnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    fixture.componentInstance.load();
    fixture.detectChanges();
    expect(text()).toContain('Evento não encontrado');
  });

  it('does not call the API for an invalid link', () => {
    start('qualquer-coisa');
    expect(service.getById).not.toHaveBeenCalled();
    expect(text()).toContain('Evento não encontrado');
  });
});
