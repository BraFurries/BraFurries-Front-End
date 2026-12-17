import { BehaviorSubject, of, Subject, throwError } from 'rxjs';

import { CommunityAccess } from '../../../core/services/community-access.service';
import {
  CommunityContextService,
  CommunityContextState
} from '../../../core/services/community-context.service';
import {
  CommunityMemberDetail,
  CommunityMembersService,
  DirectoryMember,
  MemberDirectoryResponse,
  MemberDossier
} from '../../../core/services/community-members.service';
import {
  CommunityMemberNote,
  CommunityMemberNotesService
} from '../../../core/services/community-member-notes.service';
import { MembrosComponent } from './membros.component';

describe('MembrosComponent', () => {
  let context$: BehaviorSubject<CommunityContextState>;
  let context: CommunityContextService;
  let membersService: jasmine.SpyObj<CommunityMembersService>;
  let notesService: jasmine.SpyObj<CommunityMemberNotesService>;
  let component: MembrosComponent;

  const community = {
    communityId: 10,
    name: 'BraFurries',
    ownedByMe: false,
    ownerAssigned: true,
    member: true,
    networks: []
  };
  const access: CommunityAccess = {
    communityId: 10,
    owner: false,
    communityAdmin: false,
    activeMember: true,
    canManageCommunityAdmins: false,
    activeRoleIds: [],
    capabilities: ['MEMBERS_VIEW', 'MEMBER_DETAILS_VIEW'],
    teamScopes: []
  };
  const state: CommunityContextState = {
    status: 'ready',
    communities: [community],
    activeCommunity: community,
    activeAccess: access,
    managedDiscordServers: [],
    managedServersAvailable: true,
    errorMessage: ''
  };
  const summary: DirectoryMember = {
    userId: 7, displayName: 'Fox', localName: 'Fox', globalName: 'Fox Global', username: 'fox',
    discordId: 'discord-id-ficticio', profileImageUrl: null, status: 'active',
    activeWarnings: 1, totalWarnings: 2, activeBans: 0, totalBans: 0
  };
  const dossier: MemberDossier = {
    userId: 7, localName: 'Fox', globalName: 'Fox Global', username: 'fox', accounts: [], birthday: null,
    moderation: [{ id: 1, type: 'warn', status: 'active', date: '2026-10-01', reason: 'Spam', details: null,
      appliedBy: 'Admin', canAppeal: null, validUntil: null, registeredAt: null, revokedAt: null,
      revokedBy: null, revocationReason: null }],
    context: null, events: [], roles: null, applications: null
  };
  const detail: CommunityMemberDetail = {
    userId: 7,
    displayName: 'Fox',
    username: 'fox',
    profileImageUrl: null,
    membershipDataState: 'AVAILABLE',
    membershipRecordCount: 1,
    memberSince: '2026-01-01T00:00:00',
    lastJoinDate: '2026-09-30T20:00:00',
    status: 'active',
    approved: true,
    approvedAt: '2026-01-02T00:00:00',
    banned: false,
    present: true,
    leftAt: null,
    vip: false,
    partner: false,
    roleIds: [2]
  };
  const note: CommunityMemberNote = {
    id: 100,
    userId: 7,
    authorUserId: 1,
    authorDisplayName: 'Admin',
    updatedByUserId: 1,
    updatedByDisplayName: 'Admin',
    content: 'Contexto interno',
    createdAt: '2026-10-01T20:00:00',
    updatedAt: '2026-10-01T20:00:00',
    archivedAt: null
  };

  const response = (items: DirectoryMember[], page = 1): MemberDirectoryResponse => ({
    items,
    summary: { members: items.length, withActiveWarnings: 0, withActiveBans: 0 },
    page, pageSize: 20, totalElements: items.length, totalPages: items.length ? 1 : 0
  });

  beforeEach(() => {
    context$ = new BehaviorSubject<CommunityContextState>(state);
    context = {
      state$: context$.asObservable(),
      get snapshot() { return context$.value; }
    } as CommunityContextService;

    membersService = jasmine.createSpyObj('CommunityMembersService', [
      'directory',
      'dossier',
      'getCommunityDetail'
    ]);
    notesService = jasmine.createSpyObj('CommunityMemberNotesService', [
      'list',
      'create',
      'update',
      'archive'
    ]);

    membersService.directory.and.returnValue(of(response([])));
    membersService.dossier.and.returnValue(of(dossier));
    membersService.getCommunityDetail.and.returnValue(of(detail));
    notesService.list.and.returnValue(of([]));
    notesService.create.and.returnValue(of(note));
    notesService.update.and.returnValue(of(note));
    notesService.archive.and.returnValue(of({ ...note, archivedAt: '2026-10-01T21:00:00' }));

    component = new MembrosComponent(context, membersService, notesService);
    component.ngOnInit();
  });

  afterEach(() => component.ngOnDestroy());

  it('loads members from the already-authorized global Community context', () => {
    expect(membersService.directory).toHaveBeenCalledWith(10, 1, '', 'all');
  });

  it('switches tenant when the global context changes and clears local member state', () => {
    component.members = [summary];
    component.selectedMember = summary;
    component.selectedMemberDetail = detail;
    component.notes = [note];

    context$.next({
      ...state,
      activeCommunity: { ...community, communityId: 20, name: 'Outra' },
      activeAccess: { ...access, communityId: 20 }
    });

    expect(component.selectedCommunityId).toBe(20);
    expect(component.members).toEqual([]);
    expect(component.selectedMember).toBeUndefined();
    expect(component.notes).toEqual([]);
    expect(membersService.directory).toHaveBeenCalledWith(20, 1, '', 'all');
  });

  it('ignores a stale member response after context changes', () => {
    const first = new Subject<MemberDirectoryResponse>();
    const second = new Subject<MemberDirectoryResponse>();
    membersService.directory.calls.reset();
    membersService.directory.and.returnValues(first, second);

    context$.next({ ...state, activeCommunity: { ...community, communityId: 11 }, activeAccess: { ...access, communityId: 11 } });
    context$.next({ ...state, activeCommunity: { ...community, communityId: 12 }, activeAccess: { ...access, communityId: 12 } });

    second.next(response([{ ...summary, displayName: 'Atual' }]));
    first.next(response([{ ...summary, displayName: 'Obsoleto' }]));

    expect(component.members.map(item => item.displayName)).toEqual(['Atual']);
  });

  it('opens only the permitted sections with MEMBERS_VIEW alone', () => {
    context$.next({ ...state, activeAccess: { ...access, capabilities: ['MEMBERS_VIEW'] } });

    component.openMember(summary);
    component.setFilter('banned');

    expect(membersService.dossier).toHaveBeenCalledWith(10, 7);
    expect(membersService.getCommunityDetail).not.toHaveBeenCalled();
    expect(component.tabs.map(tab => tab.id)).toEqual(['overview']);
    expect(component.filter).toBe('all');
  });

  it('filters by moderation and separates warns from bans', () => {
    component.setFilter('warned');
    component.openMember(summary);

    expect(membersService.directory).toHaveBeenCalledWith(10, 1, '', 'warned');
    expect(component.records('warn').length).toBe(1);
    expect(component.records('ban')).toEqual([]);
    expect(component.recordStatusLabel(component.records('warn')[0])).toBe('Ativa');
  });

  it('discards a dossier that arrives after the member was closed', () => {
    const pending = new Subject<MemberDossier>();
    membersService.dossier.and.returnValue(pending);
    component.openMember(summary);
    component.closeMember();
    pending.next(dossier);

    expect(component.dossier).toBeUndefined();
  });

  it('loads detailed membership with MEMBER_DETAILS_VIEW', () => {
    component.openMember(summary);

    expect(membersService.getCommunityDetail).toHaveBeenCalledWith(10, 7);
    expect(component.selectedMemberDetail).toEqual(detail);
  });

  it('loads notes independently with MEMBER_NOTES_VIEW', () => {
    context$.next({
      ...state,
      activeAccess: {
        ...access,
        capabilities: ['MEMBERS_VIEW', 'MEMBER_NOTES_VIEW']
      }
    });
    notesService.list.and.returnValue(of([note]));

    component.openMember(summary);

    expect(membersService.getCommunityDetail).not.toHaveBeenCalled();
    expect(notesService.list).toHaveBeenCalledWith(10, 7, false);
    expect(component.notes).toEqual([note]);
  });

  it('creates, edits and archives notes only with MEMBER_NOTES_MANAGE', () => {
    context$.next({
      ...state,
      activeAccess: {
        ...access,
        capabilities: ['MEMBERS_VIEW', 'MEMBER_NOTES_VIEW', 'MEMBER_NOTES_MANAGE']
      }
    });
    component.selectedMember = summary;

    component.noteDraft = ' Nova nota ';
    component.saveNote();
    expect(notesService.create).toHaveBeenCalledWith(10, 7, 'Nova nota');

    component.startEditNote(note);
    component.noteDraft = 'Atualizada';
    component.saveNote();
    expect(notesService.update).toHaveBeenCalledWith(10, 7, 100, 'Atualizada');

    component.archiveNote(note);
    expect(notesService.archive).toHaveBeenCalledWith(10, 7, 100);
  });

  it('keeps summary visible when detail loading fails', () => {
    membersService.getCommunityDetail.and.returnValue(
      throwError(() => ({ error: { message: 'Falha no detalhe' } }))
    );

    component.openMember(summary);

    expect(component.selectedMember).toEqual(summary);
    expect(component.selectedMemberDetail).toBeUndefined();
    expect(component.detailErrorMessage).toBe('Falha no detalhe');
  });

  it('labels ambiguous membership without guessing state', () => {
    expect(component.statusLabel({ status: 'ambiguous' })).toBe('Dados ambíguos');
  });
});
