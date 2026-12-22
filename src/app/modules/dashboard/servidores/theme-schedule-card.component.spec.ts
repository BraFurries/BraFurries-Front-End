import { FormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { ManagedServerThemesService, Theme, ThemeSchedule } from '../../../core/services/managed-server-themes.service';
import { ThemeScheduleCardComponent } from './theme-schedule-card.component';

describe('ThemeScheduleCardComponent', () => {
  const themes = [{ id: 1, name: 'Natal' }, { id: 2, name: 'Ano Novo' }] as Theme[];
  const applied: ThemeSchedule = {
    id: 7, themeId: 1, themeName: 'Natal', applyAt: '2026-12-24T21:00:00Z', restoreAt: '2026-12-26T12:00:00Z',
    status: 'APPLIED', problem: null, ownerName: 'Ana'
  };

  function create(activeThemeId: number | null = null, schedules: ThemeSchedule[] = []) {
    const service = jasmine.createSpyObj<ManagedServerThemesService>('ManagedServerThemesService',
      ['listSchedules', 'createSchedule', 'resumeSchedule', 'cancelSchedule']);
    service.listSchedules.and.returnValue(of(schedules));
    service.createSchedule.and.returnValue(of(applied));
    service.cancelSchedule.and.returnValue(of(undefined));
    TestBed.configureTestingModule({
      declarations: [ThemeScheduleCardComponent], imports: [FormsModule],
      providers: [{ provide: ManagedServerThemesService, useValue: service }]
    });
    const fixture = TestBed.createComponent(ThemeScheduleCardComponent);
    fixture.componentRef.setInput('themes', themes);
    fixture.componentRef.setInput('activeThemeId', activeThemeId);
    fixture.componentRef.setInput('guildId', '123');
    fixture.detectChanges();
    return { fixture, service, card: fixture.componentInstance, root: fixture.nativeElement as HTMLElement };
  }

  it('programs the application and the optional return', () => {
    const { service, card } = create();
    card.open();
    card.themeId = 2;
    expect(card.valid).toBeFalse();
    card.applyAt = '2026-12-30T18:00';
    card.restoreAt = '2026-12-30T17:00';
    expect(card.valid).toBeFalse();
    card.restoreAt = '';
    card.create();
    expect(service.createSchedule).toHaveBeenCalledOnceWith('123', { themeId: 2, applyAt: '2026-12-30T18:00', restoreAt: null });
    expect(card.adding).toBeFalse();
  });

  it('only asks for the return of the theme already applied', () => {
    const { fixture, service, card, root } = create(1);
    card.open();
    fixture.detectChanges();
    expect(root.querySelector('[name=applyAt]')).toBeNull();
    card.restoreAt = '2026-12-30T18:00';
    card.create();
    expect(service.createSchedule).toHaveBeenCalledOnceWith('123', { themeId: 1, applyAt: null, restoreAt: '2026-12-30T18:00' });
  });

  it('explains that cancelling the return keeps the theme applied', () => {
    const { fixture, service, card, root } = create(1, [applied]);
    expect(root.textContent).toContain('24/12/2026, 18:00');
    Array.from(root.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Cancelar volta')!.click();
    fixture.detectChanges();
    expect(service.cancelSchedule).not.toHaveBeenCalled();
    (root.querySelector('.danger-button') as HTMLButtonElement).click();
    expect(service.cancelSchedule).toHaveBeenCalledOnceWith('123', 7);
    expect(card.success).toContain('continua aplicado');
  });

  it('keeps the form and shows the reason when the period is refused', () => {
    const { service, card } = create();
    service.createSchedule.and.returnValue(throwError(() => ({ error: { message: 'O período coincide' } })));
    card.open();
    card.themeId = 2;
    card.applyAt = '2026-12-30T18:00';
    card.create();
    expect(card.error).toBe('O período coincide');
    expect(card.adding).toBeTrue();
  });
});
