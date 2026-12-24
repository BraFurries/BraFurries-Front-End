import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { of, throwError } from 'rxjs';

import { AntiSpam, AntiSpamService } from '../../../core/services/anti-spam.service';
import { GuildResources } from '../../../core/services/managed-servers.service';
import { AntiSpamPanelComponent } from './anti-spam-panel.component';

describe('AntiSpamPanelComponent', () => {
  let fixture: ComponentFixture<AntiSpamPanelComponent>;
  let component: AntiSpamPanelComponent;
  let service: jasmine.SpyObj<AntiSpamService>;
  let dirty: boolean[];

  const resources = {
    guildId: '1',
    roles: [
      { id: '1', name: '@everyone', position: 0, managed: false },
      { id: '10', name: 'Parceiros', position: 5, managed: false },
      { id: '11', name: 'Booster', position: 6, managed: true }
    ],
    channels: [{ id: '601', name: 'geral', type: 'text' }, { id: '602', name: 'divulgação', type: 'text' }],
    categories: [{ id: '650', name: 'Staff' }],
    botCapabilities: { canManageChannels: true, canManageRoles: true, canApply: true, missingPermissions: [] }
  } as unknown as GuildResources;

  const fresh = (): AntiSpam => ({
    configured: false,
    updatedAt: null,
    incidents: [],
    settings: {
      enabled: false, floodEnabled: true, floodMessages: 6, floodSeconds: 5, repeatEnabled: true, repeatMessages: 3,
      repeatSeconds: 60, mentionsEnabled: true, mentionsMax: 6, invitesEnabled: false, timeoutMinutes: 10, escalate: true,
      exemptRoleIds: [], exemptChannelIds: [], allowedInvites: []
    }
  });

  function create(data: AntiSpam): void {
    service.get.and.returnValue(of(data));
    fixture = TestBed.createComponent(AntiSpamPanelComponent);
    component = fixture.componentInstance;
    dirty = [];
    component.dirtyChange.subscribe(value => dirty.push(value));
    component.guildId = '1';
    component.resources = resources;
    component.ngOnChanges({ guildId: { currentValue: '1', previousValue: '', firstChange: true, isFirstChange: () => true } });
    fixture.detectChanges();
  }

  beforeEach(async () => {
    service = jasmine.createSpyObj('AntiSpamService', ['get', 'update']);
    await TestBed.configureTestingModule({
      declarations: [AntiSpamPanelComponent],
      imports: [FormsModule],
      providers: [{ provide: AntiSpamService, useValue: service }]
    }).compileComponents();
  });

  it('shows only the switch while off, and the detections once turned on', () => {
    create(fresh());
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Desligado');
    expect(el.querySelector('[data-testid="antispam-detections"]')).toBeNull();
    expect(el.querySelector('[data-testid="antispam-incidents"]')).toBeNull();

    component.draft!.enabled = true;
    component.changed();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="antispam-detections"]')).not.toBeNull();
    expect(dirty).toEqual([true]);
  });

  it('accepts invite links or codes, without duplicates, and refuses anything else', () => {
    create(fresh());
    component.inviteInput = 'https://discord.gg/Parceiro';
    component.addInvite();
    component.inviteInput = 'discord.com/invite/Parceiro';
    component.addInvite();
    component.inviteInput = 'abc-1';
    component.addInvite();
    expect(component.draft!.allowedInvites).toEqual(['Parceiro', 'abc-1']);
    component.inviteInput = 'https://evil.example/x';
    component.addInvite();
    expect(component.saveError).toContain('convite');
    expect(component.draft!.allowedInvites.length).toBe(2);
  });

  it('offers roles except @everyone and bot roles, and categories before channels', () => {
    create(fresh());
    expect(component.roles.map(role => role.id)).toEqual(['10']);
    expect(component.places.map(place => place.id)).toEqual(['650', '601', '602']);
    component.addChannelId = '650';
    component.addPlace();
    expect(component.places.map(place => place.id)).toEqual(['601', '602']);
    expect(component.placeName('650')).toBe('📁 Staff');
  });

  it('blocks saving when on without any detection', () => {
    create(fresh());
    Object.assign(component.draft!, { enabled: true, floodEnabled: false, repeatEnabled: false, mentionsEnabled: false });
    component.changed();
    fixture.detectChanges();
    const save: HTMLButtonElement = fixture.nativeElement.querySelector('[data-testid="antispam-save"]');
    expect(component.noDetection).toBeTrue();
    expect(save.disabled).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Ligue pelo menos uma detecção');
  });

  it('saves, resets the dirty state and shows the API error when refused', () => {
    create(fresh());
    const saved = fresh();
    saved.configured = true;
    saved.settings.enabled = true;
    service.update.and.returnValue(of(saved));
    component.draft!.enabled = true;
    component.changed();
    component.save();
    expect(service.update).toHaveBeenCalledWith('1', jasmine.objectContaining({ enabled: true }));
    expect(component.dirty).toBeFalse();
    expect(dirty).toEqual([true, false]);
    expect(component.message).toContain('1 minuto');

    component.draft!.timeoutMinutes = 60;
    component.changed();
    service.update.and.returnValue(throwError(() => ({ error: { message: 'Canal não encontrado no servidor' } })));
    component.save();
    expect(component.saveError).toBe('Canal não encontrado no servidor');
    expect(component.dirty).toBeTrue();
  });

  it('lists recent incidents with outcome and problems', () => {
    const data = fresh();
    data.configured = true;
    data.incidents = [
      { id: 2, userId: '9', userName: 'Bia', kind: 'INVITE', channelId: '601', deletedCount: 1, timeoutMinutes: null,
        error: 'O cargo da pessoa está acima do Coddy', createdAt: '2026-12-24T12:00:00Z' },
      { id: 1, userId: '9', userName: null, kind: 'FLOOD', channelId: '602', deletedCount: 6, timeoutMinutes: 1440,
        error: null, createdAt: '2026-12-24T11:00:00Z' }
    ];
    create(data);
    const text = fixture.nativeElement.querySelector('[data-testid="antispam-incidents"]').textContent;
    expect(text).toContain('Bia · Convite de outro servidor');
    expect(text).toContain('1 mensagem apagada · sem castigo');
    expect(text).toContain('O cargo da pessoa está acima do Coddy');
    expect(text).toContain('9 · Flood');
    expect(text).toContain('6 mensagens apagadas · castigo de 1 dia');
  });

  it('keeps an unusual timeout in the list', () => {
    const data = fresh();
    data.settings.timeoutMinutes = 90;
    create(data);
    expect(component.timeoutOptions.some(option => option.minutes === 90 && option.label === '90 minutos')).toBeTrue();
  });
});
