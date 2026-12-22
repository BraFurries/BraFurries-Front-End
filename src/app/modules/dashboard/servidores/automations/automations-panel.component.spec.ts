import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { ManagedServersAutomationsService, ThreadAutomations } from '../../../../core/services/managed-servers-automations.service';
import { GuildResources } from '../../../../core/services/managed-servers.service';
import { AutomationsPanelComponent } from './automations-panel.component';

describe('AutomationsPanelComponent', () => {
  let api: jasmine.SpyObj<ManagedServersAutomationsService>;
  const threads = (): ThreadAutomations => ({
    hashtagMentions: { enabled: false, channelIds: [], authorRoleId: null, mappings: [] },
    threadOwnerOnly: { enabled: false, forumChannelIds: [] }
  });
  const resources = {
    guildId: '1',
    roles: [{ id: '501', name: 'Artistas', position: 3, managed: false, editableByBot: true }],
    channels: [
      { id: '300', name: 'galeria', type: 'forum', categoryId: null },
      { id: '40', name: 'geral', type: 'text', categoryId: null },
      { id: '9', name: 'voz', type: 'voice', categoryId: null }
    ],
    categories: [], botCapabilities: { canManageChannels: true, canManageRoles: true, canApply: true, missingPermissions: [] }
  } as unknown as GuildResources;

  function create() {
    const fixture = TestBed.createComponent(AutomationsPanelComponent);
    fixture.componentInstance.guildId = '1';
    fixture.componentInstance.resources = resources;
    fixture.componentInstance.ngOnChanges({ guildId: {} as never });
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(async () => {
    api = jasmine.createSpyObj<ManagedServersAutomationsService>('ManagedServersAutomationsService',
      ['getThreads', 'updateThreads', 'getBirthdayMessage', 'updateBirthdayMessage']);
    api.getThreads.and.returnValue(of(threads()));
    api.getBirthdayMessage.and.returnValue(of({ message: null, defaultMessage: 'Hoje é aniversário de {users}! Parabéns!' }));
    await TestBed.configureTestingModule({
      declarations: [AutomationsPanelComponent],
      imports: [CommonModule, FormsModule]
    }).overrideProvider(ManagedServersAutomationsService, { useValue: api }).compileComponents();
  });

  it('offers only channels with threads and saves just what changed', () => {
    const fixture = create();
    const panel = fixture.componentInstance;
    expect(panel.threadChannels.map(channel => channel.id)).toEqual(['300', '40']);
    expect(panel.dirty).toBeFalse();

    const d = panel.draft!;
    d.threads.hashtagMentions.enabled = true;
    panel.toggleChannel(d.threads.hashtagMentions.channelIds, '300');
    panel.toggleChannel(d.threads.hashtagMentions.channelIds, '40');
    panel.newWord = ' arte ';
    panel.newRoleId = '501';
    panel.addMapping();
    panel.newWord = '#Arte';
    panel.newRoleId = '501';
    panel.addMapping();
    expect(panel.error).toContain('já está na lista');
    expect(d.threads.hashtagMentions.mappings).toEqual([{ hashtag: '#arte', roleId: '501' }]);
    expect(panel.canSave).toBeTrue();

    api.updateThreads.and.callFake((_, value) => of(value));
    panel.save();
    const sent = api.updateThreads.calls.mostRecent().args[1];
    expect(sent.hashtagMentions.channelIds).toEqual(['40', '300']);
    expect(api.updateBirthdayMessage).not.toHaveBeenCalled();
    expect(panel.dirty).toBeFalse();
    expect(panel.saveMessage).toContain('salvas');
  });

  it('requires {users} in the birthday message and previews it', () => {
    const fixture = create();
    const panel = fixture.componentInstance;
    panel.draft!.birthday = 'Parabéns a todos!';
    panel.changed();
    expect(panel.validationError).toContain('{users}');
    expect(panel.canSave).toBeFalse();
    panel.draft!.birthday = 'Feliz dia, {users}! 🎂';
    expect(panel.birthdayPreview).toBe('Feliz dia, @Ana e @Leo! 🎂');
    api.updateBirthdayMessage.and.returnValue(of({ message: 'Feliz dia, {users}! 🎂', defaultMessage: 'x' }));
    panel.save();
    expect(api.updateBirthdayMessage).toHaveBeenCalledWith('1', 'Feliz dia, {users}! 🎂');
    expect(api.updateThreads).not.toHaveBeenCalled();
  });

  it('blocks turning features on without what they need and shows API errors', () => {
    const panel = create().componentInstance;
    panel.draft!.threads.threadOwnerOnly.enabled = true;
    expect(panel.validationError).toContain('fórum');
    panel.toggleChannel(panel.draft!.threads.threadOwnerOnly.forumChannelIds, '300');
    expect(panel.validationError).toBeNull();
    api.updateThreads.and.returnValue(throwError(() => ({ error: { message: 'Canal inválido' } })));
    panel.save();
    expect(panel.error).toBe('Canal inválido');
    expect(panel.saving).toBeFalse();
  });
});
