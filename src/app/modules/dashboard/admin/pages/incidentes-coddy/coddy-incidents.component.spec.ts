import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { CoddyIncidentsService, IncidentGroup, IncidentGroupDetail } from '../../../../../core/services/coddy-incidents.service';
import { GuildIncidentsPanelComponent } from '../../../servidores/incidents/guild-incidents-panel.component';
import { AdminCoddyIncidentsComponent } from './coddy-incidents.component';

const group = (overrides: Partial<IncidentGroup> = {}): IncidentGroup => ({
  fingerprint: 'a'.repeat(40), commandName: 'eventos', errorType: 'ProgrammingError',
  latestSummary: 'Unknown column', status: 'OPEN', occurrences: 4, affectedMembers: 3, communities: 2,
  firstAt: '2026-12-22T10:00:00Z', lastAt: '2026-12-22T12:00:00Z', openCount: 4,
  notificationPending: 0, notificationSent: 0, notificationFailed: 0, notifiableMembers: 0, ...overrides
});

const detail = (g: IncidentGroup): IncidentGroupDetail => ({
  group: g,
  incidents: [{
    id: 1, reference: 'C-000002', communityId: 7, communityName: 'Comunidade A', guildId: '1', channelId: null,
    discordUserId: '900', memberName: 'Ana', memberUsername: 'ana_discord', commandName: 'eventos',
    errorType: 'ProgrammingError', summary: 'Unknown column', occurredAt: '2026-12-22T12:00:00Z',
    status: g.status, resolvedAt: null, resolutionNote: null, notificationStatus: 'FAILED',
    notifiedAt: null, notificationError: 'DM_CLOSED'
  }]
});

describe('AdminCoddyIncidentsComponent', () => {
  let api: jasmine.SpyObj<CoddyIncidentsService>;

  beforeEach(async () => {
    api = jasmine.createSpyObj<CoddyIncidentsService>('CoddyIncidentsService',
      ['adminGroups', 'adminGroup', 'setStatus', 'notifyMembers', 'guildGroups', 'guildGroup']);
    api.adminGroups.and.returnValue(of({ groups: [group()] }));
    api.adminGroup.and.callFake(() => of(detail(group())));
    await TestBed.configureTestingModule({
      declarations: [AdminCoddyIncidentsComponent, GuildIncidentsPanelComponent],
      imports: [CommonModule, FormsModule],
      providers: [{ provide: CoddyIncidentsService, useValue: api }]
    }).compileComponents();
  });

  it('lists failures across servers and opens the affected members with their codes', () => {
    const fixture = TestBed.createComponent(AdminCoddyIncidentsComponent);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(api.adminGroups).toHaveBeenCalledWith('OPEN');
    expect(element.textContent).toContain('/eventos');
    expect(element.textContent).toContain('3 membros');
    expect(element.textContent).toContain('2 servidores');

    (element.querySelector('li button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(element.textContent).toContain('C-000002');
    expect(element.textContent).toContain('Ana');
    expect(element.textContent).toContain('Aviso não entregue (DM fechada)');
    expect(element.textContent).toContain('Marque como corrigido para poder avisar');
  });

  it('marks as fixed and only notifies after confirmation with a valid message', () => {
    api.setStatus.and.returnValue(of({ incidents: 4, members: 3 }));
    const fixture = TestBed.createComponent(AdminCoddyIncidentsComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    component.open(group());
    component.note = 'deploy';
    component.setStatus('RESOLVED');
    expect(api.setStatus).toHaveBeenCalledWith('a'.repeat(40), 'RESOLVED', 'deploy');
    expect(component.message).toContain('4 incidentes do /eventos marcados como corrigidos');

    const resolved = group({ status: 'RESOLVED', openCount: 0, notifiableMembers: 3 });
    component.selected = detail(resolved);
    api.notifyMembers.and.returnValue(of({ incidents: 4, members: 3 }));
    const confirm = spyOn(window, 'confirm').and.returnValue(false);
    component.notify();
    expect(api.notifyMembers).not.toHaveBeenCalled();

    confirm.and.returnValue(true);
    component.notifyText = 'curto';
    component.notify();
    expect(api.notifyMembers).not.toHaveBeenCalled();

    component.notifyText = 'Corrigimos o /eventos, pode tentar de novo!';
    component.notify();
    expect(api.notifyMembers).toHaveBeenCalledWith('a'.repeat(40), 'Corrigimos o /eventos, pode tentar de novo!');
    expect(component.message).toContain('3 membros');
  });

  it('shows the API reason when an action is refused', () => {
    api.setStatus.and.returnValue(throwError(() => ({ error: { message: 'Nada para atualizar.' } })));
    const fixture = TestBed.createComponent(AdminCoddyIncidentsComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    component.open(group());
    component.setStatus('IGNORED');
    expect(component.actionError).toBe('Nada para atualizar.');
  });

  it('server panel is read-only and scoped to the selected guild', () => {
    api.guildGroups.and.returnValue(of({ groups: [group({ communities: 1 })] }));
    api.guildGroup.and.callFake(() => of(detail(group())));
    const fixture = TestBed.createComponent(GuildIncidentsPanelComponent);
    fixture.componentInstance.guildId = '123';
    fixture.componentInstance.ngOnChanges({ guildId: {} as never });
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(api.guildGroups).toHaveBeenCalledWith('123', 'OPEN');
    expect(element.textContent).toContain('Em análise');
    (element.querySelector('li button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(api.guildGroup).toHaveBeenCalledWith('123', 'a'.repeat(40));
    expect(element.textContent).toContain('C-000002');
    expect(element.textContent).not.toContain('Marcar como corrigido');
    expect(element.querySelector('textarea')).toBeNull();
  });
});
