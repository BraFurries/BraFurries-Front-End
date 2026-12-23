import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { of, throwError } from 'rxjs';

import { GuildResources } from '../../../core/services/managed-servers.service';
import { RolePanel, RolePanelsService } from '../../../core/services/role-panels.service';
import { RolePanelsPanelComponent } from './role-panels-panel.component';

describe('RolePanelsPanelComponent', () => {
  let fixture: ComponentFixture<RolePanelsPanelComponent>;
  let component: RolePanelsPanelComponent;
  let service: jasmine.SpyObj<RolePanelsService>;

  const role = (id: string, name: string, position: number, extra = {}) =>
    ({ id, name, position, managed: false, editableByBot: true, sensitive: false, editableByActor: true, ...extra });
  const resources = {
    guildId: '1',
    roles: [role('1', '@everyone', 0), role('10', 'Ele/dele', 5), role('11', 'Ela/dela', 4), role('12', 'Admin', 9, { sensitive: true }),
      role('13', 'Booster', 3, { managed: true }), role('14', 'Membro', 2)],
    channels: [{ id: '601', name: 'cargos', type: 'text' }, { id: '602', name: 'voz', type: 'voice' }],
    categories: [],
    botCapabilities: { canManageChannels: true, canManageRoles: true, canApply: true, missingPermissions: [] }
  } as unknown as GuildResources;
  const published: RolePanel = {
    id: 7, channelId: '601', messageId: '900', title: 'Pronomes', description: null, style: 'BUTTONS', maxChoices: 1,
    requiredRoleId: '14', requiredRoleName: 'Membro', requiredMinLevel: 3,
    options: [{ roleId: '10', roleName: 'Ele/dele', label: 'Ele', description: null, emoji: '💙' }],
    status: 'PUBLISHED', lastError: null, updatedAt: null
  };

  beforeEach(async () => {
    service = jasmine.createSpyObj('RolePanelsService', ['list', 'create', 'update', 'republish', 'remove']);
    service.list.and.returnValue(of([published, { ...published, id: 8, title: 'Cores', messageId: null, status: 'FAILED', lastError: 'Canal não encontrado' }]));
    await TestBed.configureTestingModule({
      declarations: [RolePanelsPanelComponent],
      imports: [FormsModule],
      providers: [{ provide: RolePanelsService, useValue: service }]
    }).compileComponents();
    fixture = TestBed.createComponent(RolePanelsPanelComponent);
    component = fixture.componentInstance;
    component.guildId = '1';
    component.resources = resources;
    component.ngOnChanges({ guildId: { currentValue: '1', previousValue: '', firstChange: true, isFirstChange: () => true } });
    fixture.detectChanges();
  });

  it('lists panels with their status, rule and requirements', () => {
    const text = fixture.nativeElement.textContent;
    expect(fixture.nativeElement.querySelectorAll('[data-testid="role-panel-card"]').length).toBe(2);
    expect(text).toContain('#cargos · Botões · Só um por pessoa');
    expect(text).toContain('Membro e nível 3');
    expect(text).toContain('Publicado');
    expect(text).toContain('Canal não encontrado');
    expect(text).toContain('Tentar publicar de novo');
  });

  it('offers only roles Coddy can give and text channels', () => {
    component.newPanel();
    expect(component.grantableRoles.map(r => r.id)).toEqual(['10', '11', '14']);
    expect(component.textChannels.map(c => c.id)).toEqual(['601']);
    component.addRoleId = '10';
    component.addOption();
    expect(component.addableRoles.map(r => r.id)).toEqual(['11', '14']);
    expect(component.form!.options[0].label).toBe('Ele/dele');
  });

  it('validates and sends the choice rule, requirements and menu descriptions', () => {
    component.newPanel();
    component.save();
    expect(component.formError).toBe('Dê um título ao painel.');
    Object.assign(component.form!, { title: ' Pronomes ', channelId: '601', style: 'SELECT', choice: 'limit', limit: 3 });
    component.save();
    expect(component.formError).toBe('Adicione pelo menos um cargo.');
    component.addRoleId = '10'; component.addOption();
    component.addRoleId = '11'; component.addOption();
    component.save();
    expect(component.formError).toBe('O limite deve ficar entre 1 e 2.');
    Object.assign(component.form!, { limit: 2, requireRole: true, requiredRoleId: '10' });
    component.save();
    expect(component.formError).toContain('não pode ser uma das opções');
    Object.assign(component.form!, { requiredRoleId: '14', requireLevel: true, requiredMinLevel: 5 });
    component.form!.options[0].description = ' Para quem usa ele ';
    component.form!.options[1].emoji = '💗';
    service.create.and.returnValue(of({ ...published, id: 9, title: 'Pronomes', status: 'PENDING' }));

    component.save();

    expect(service.create).toHaveBeenCalledWith('1', {
      channelId: '601', title: 'Pronomes', description: null, style: 'SELECT', maxChoices: 2,
      requiredRoleId: '14', requiredMinLevel: 5,
      options: [
        { roleId: '10', label: 'Ele/dele', description: 'Para quem usa ele', emoji: null },
        { roleId: '11', label: 'Ela/dela', description: null, emoji: '💗' }
      ]
    });
    expect(component.form).toBeNull();
    expect(component.message).toContain('O Coddy publica em #cargos');
  });

  it('edits a published panel without moving its channel and shows API errors', async () => {
    component.edit(published);
    expect(component.form!.published).toBeTrue();
    expect(component.form!.choice).toBe('one');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const channel = fixture.nativeElement.querySelector('select[name="channelId"]') as HTMLSelectElement;
    expect(channel.disabled).toBeTrue();
    service.update.and.returnValue(throwError(() => ({ error: { message: 'O cargo Ele/dele já é usado por um item da loja' } })));
    component.save();
    expect(component.formError).toContain('item da loja');
    expect(service.update.calls.mostRecent().args[2].maxChoices).toBe(1);
  });

  it('asks again to publish and removes after confirmation', () => {
    service.republish.and.returnValue(of({ ...published, id: 8, status: 'PENDING' }));
    component.republish(component.panels[1]);
    expect(component.panels[1].status).toBe('PENDING');
    spyOn(window, 'confirm').and.returnValue(true);
    service.remove.and.returnValue(of(void 0));
    component.remove(component.panels[0]);
    expect(component.panels.map(p => p.id)).toEqual([8]);
  });

  it('shows an empty state that starts a panel', () => {
    service.list.and.returnValue(of([]));
    component.load();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="role-panels-empty"]')).not.toBeNull();
  });
});
