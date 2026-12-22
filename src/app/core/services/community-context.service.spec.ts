import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { environment as productionEnvironment } from '../../../environments/environment.production';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { UserService } from './user.service';
import { User } from '../../shared/models/user';

import {
  CommunityAccess,
  CommunityAccessService,
  CommunitySummary
} from './community-access.service';
import {
  COMMUNITY_CONTEXT_STORAGE_KEY,
  CommunityContextService
} from './community-context.service';
import {
  ManagedServer,
  ManagedServersService
} from './managed-servers.service';

describe('CommunityContextService', () => {
  let service: CommunityContextService;
  let access: jasmine.SpyObj<CommunityAccessService>;
  let managed: jasmine.SpyObj<ManagedServersService>;
  let auth: jasmine.SpyObj<UserService>;
  let user$: BehaviorSubject<User | null>;
  const account: User = {id: 1, name: 'A', email: 'a@example.com', roles: [], permissions: [], profileImageUrl: null};

  function changeSession(identity: string | null, user: User | null): void {
    auth.getSessionIdentity.and.returnValue(identity);
    user$.next(user);
  }

  const communities: CommunitySummary[] = [
    {
      communityId: 1,
      name: 'BraFurries',
      ownedByMe: true,
      ownerAssigned: true,
      member: true,
      networks: [{ type: 'DISCORD', externalId: '100', name: 'BraFurries', active: true }]
    },
    {
      communityId: 2,
      name: 'Outra',
      ownedByMe: false,
      ownerAssigned: true,
      member: true,
      networks: [{ type: 'DISCORD', externalId: '200', name: 'Outra', active: true }]
    }
  ];

  const accesses: Record<number, CommunityAccess> = {
    1: {
      communityId: 1,
      owner: true,
      communityAdmin: false,
      activeMember: true,
      canManageCommunityAdmins: true,
      activeRoleIds: [],
      capabilities: ['MEMBERS_VIEW', 'TEAM_VIEW'],
      teamScopes: []
    },
    2: {
      communityId: 2,
      owner: false,
      communityAdmin: false,
      activeMember: true,
      canManageCommunityAdmins: false,
      activeRoleIds: [9],
      capabilities: ['TEAM_VIEW'],
      teamScopes: []
    }
  };

  const servers: ManagedServer[] = [
    { guildId: '100', name: 'BraFurries', botOnline: true, iconUrl: 'https://cdn.example/brafurries.webp' },
    { guildId: '999', name: 'Outra guild', botOnline: true }
  ];

  beforeEach(() => {
    localStorage.removeItem(COMMUNITY_CONTEXT_STORAGE_KEY);
    access = jasmine.createSpyObj('CommunityAccessService', ['listCommunities', 'getAccess']);
    managed = jasmine.createSpyObj('ManagedServersService', ['getManagedServers']);
    access.listCommunities.and.returnValue(of(communities));
    access.getAccess.and.callFake(id => of(accesses[id]));
    managed.getManagedServers.and.returnValue(of(servers));

    user$ = new BehaviorSubject<User | null>(account);
    auth = jasmine.createSpyObj<UserService>('UserService', ['getSessionIdentity'], {user$: user$.asObservable()});
    auth.getSessionIdentity.and.returnValue('login:1:first');

    TestBed.configureTestingModule({
      providers: [
        CommunityContextService,
        { provide: CommunityAccessService, useValue: access },
        { provide: ManagedServersService, useValue: managed },
        { provide: UserService, useValue: auth }
      ]
    });
    service = TestBed.inject(CommunityContextService);
  });

  afterEach(() => localStorage.removeItem(COMMUNITY_CONTEXT_STORAGE_KEY));

  it('lists managed servers with the Community behind each one (Coddy site)', () => {
    managed.getManagedServers.and.returnValue(of([
      ...servers,
      { guildId: '200', name: 'Outra', botOnline: false }
    ]));
    let result: { available: boolean; targets: { community: CommunitySummary; server: ManagedServer }[] } | undefined;
    service.listManagedServerTargets().subscribe(value => result = value);

    expect(result?.available).toBeTrue();
    expect(result?.targets.map(target => [target.community.communityId, target.server.guildId]))
      .toEqual([[1, '100'], [2, '200']]);
  });

  it('discards a cached empty list on logout and loads the next account without F5', () => {
    access.listCommunities.and.returnValue(of([]));
    service.initialize().subscribe();
    expect(service.snapshot.communities).toEqual([]);
    const authenticated: boolean[] = [];
    service.sessionChanged$.subscribe(value => authenticated.push(value));

    changeSession(null, null);
    expect(service.snapshot.status).toBe('idle');
    service.initialize().subscribe();
    expect(access.listCommunities).toHaveBeenCalledTimes(1);
    access.listCommunities.and.returnValue(of(communities));
    changeSession('login:2:second', {...account, id: 2});
    service.initialize().subscribe();

    expect(access.listCommunities).toHaveBeenCalledTimes(2);
    expect(service.snapshot.activeCommunity?.communityId).toBe(1);
    expect(authenticated).toEqual([false, true]);
  });

  it('never reuses ownership, guilds, or selection on a new session of a common Community', () => {
    service.initialize(1).subscribe();
    expect(service.snapshot.activeAccess?.owner).toBeTrue();
    expect(service.snapshot.managedDiscordServers.length).toBe(1);
    expect(localStorage.getItem(COMMUNITY_CONTEXT_STORAGE_KEY)).toBe('1');

    changeSession('login:2:second', {...account, id: 2});
    expect(service.snapshot.communities).toEqual([]);
    expect(service.snapshot.activeAccess).toBeNull();
    expect(service.snapshot.managedDiscordServers).toEqual([]);
    expect(service.communityImageUrl(communities[0])).toBeNull();
    expect(localStorage.getItem(COMMUNITY_CONTEXT_STORAGE_KEY)).toBeNull();
    managed.getManagedServers.and.returnValue(of([]));
    access.listCommunities.and.returnValue(of([{...communities[0], ownedByMe: false}]));
    access.getAccess.and.returnValue(of({...accesses[1], owner: false, capabilities: []}));
    service.initialize(1).subscribe();

    expect(service.snapshot.activeAccess?.owner).toBeFalse();
    expect(service.canAccessFeature('membros')).toBeFalse();
    expect(service.canAccessFeature('coddy')).toBeFalse();
  });

  it('cancels a shared in-flight base lookup before starting another login', () => {
    const oldList = new Subject<CommunitySummary[]>();
    access.listCommunities.and.returnValue(oldList);
    const first = jasmine.createSpy('old resolution');
    service.initialize().subscribe(first);
    service.initialize().subscribe(first);
    expect(access.listCommunities).toHaveBeenCalledTimes(1);

    changeSession('login:2:second', {...account, id: 2});
    access.listCommunities.and.returnValue(of([]));
    service.initialize().subscribe();
    oldList.next(communities);
    oldList.complete();

    expect(first).not.toHaveBeenCalled();
    expect(service.snapshot.communities).toEqual([]);
    expect(access.listCommunities).toHaveBeenCalledTimes(2);
  });

  it('cancels late access resolutions and refreshes even for the same Community id', () => {
    const oldAccess = new Subject<CommunityAccess>();
    access.getAccess.and.callFake(id => id === 1 ? oldAccess : of(accesses[id]));
    const oldResult = jasmine.createSpy('old access');
    service.initialize(1).subscribe(oldResult);

    changeSession('login:2:second', {...account, id: 2});
    const current = {...accesses[1], owner: false, capabilities: []};
    access.getAccess.and.callFake(id => of(id === 1 ? current : accesses[id]));
    service.initialize(1).subscribe();
    oldAccess.next(accesses[1]);
    oldAccess.complete();
    expect(oldResult).not.toHaveBeenCalled();
    expect(service.snapshot.activeAccess).toEqual(current);

    const oldRefresh = new Subject<CommunityAccess>();
    access.getAccess.and.returnValue(oldRefresh);
    service.refreshActiveAccess().subscribe(oldResult);
    changeSession('login:2:third', {...account, id: 2});
    access.getAccess.and.callFake(id => of(id === 1 ? current : accesses[id]));
    service.initialize(1).subscribe();
    oldRefresh.next(accesses[1]);
    oldRefresh.complete();
    expect(oldResult).not.toHaveBeenCalled();
    expect(service.snapshot.activeAccess).toEqual(current);
  });

  it('retains context on profile or token updates within the same login', () => {
    service.initialize(1).subscribe();
    const changed = jasmine.createSpy('session changed');
    service.sessionChanged$.subscribe(changed);
    user$.next({...account, name: 'New name'});
    service.initialize(1).subscribe();
    expect(changed).not.toHaveBeenCalled();
    expect(access.listCommunities).toHaveBeenCalledTimes(1);
    expect(service.snapshot.activeAccess?.owner).toBeTrue();
  });

  it('orders Communities as BraFurries, owned, administered and others', () => {
    const shuffled: CommunitySummary[] = [
      {
        communityId: 10,
        name: 'Outra A',
        ownedByMe: false,
        ownerAssigned: true,
        member: true,
        networks: [{ type: 'DISCORD', externalId: '10', name: 'Outra A', active: true }]
      },
      {
        communityId: 11,
        name: 'Admin A',
        ownedByMe: false,
        ownerAssigned: true,
        member: true,
        networks: [{ type: 'DISCORD', externalId: '11', name: 'Admin A', active: true }]
      },
      {
        communityId: 12,
        name: 'Dono A',
        ownedByMe: true,
        ownerAssigned: true,
        member: true,
        networks: [{ type: 'DISCORD', externalId: '12', name: 'Dono A', active: true }]
      },
      {
        communityId: 13,
        name: 'BraFurries renomeada',
        ownedByMe: false,
        ownerAssigned: true,
        member: true,
        networks: [{
          type: 'DISCORD',
          externalId: '753321055682035712',
          name: 'Servidor principal',
          active: true
        }]
      },
      {
        communityId: 14,
        name: 'Dono B',
        ownedByMe: true,
        ownerAssigned: true,
        member: true,
        networks: [{ type: 'DISCORD', externalId: '14', name: 'Dono B', active: true }]
      },
      {
        communityId: 15,
        name: 'Admin B',
        ownedByMe: false,
        ownerAssigned: true,
        member: true,
        networks: [{ type: 'DISCORD', externalId: '15', name: 'Admin B', active: true }]
      },
      {
        communityId: 16,
        name: 'Outra B',
        ownedByMe: false,
        ownerAssigned: true,
        member: true,
        networks: [{ type: 'DISCORD', externalId: '16', name: 'Outra B', active: true }]
      }
    ];

    access.listCommunities.and.returnValue(of(shuffled));
    access.getAccess.and.callFake(communityId => of({
      communityId,
      owner: false,
      communityAdmin: communityId === 11 || communityId === 15,
      activeMember: true,
      canManageCommunityAdmins: false,
      activeRoleIds: [],
      capabilities: [],
      teamScopes: []
    }));

    service.initialize().subscribe();

    expect(service.snapshot.communities.map(item => item.communityId)).toEqual([
      13, 12, 14, 11, 15, 10, 16
    ]);
    expect(service.snapshot.activeCommunity?.communityId).toBe(13);
  });

  it('restores the last visible Community from browser storage', () => {
    localStorage.setItem(COMMUNITY_CONTEXT_STORAGE_KEY, '2');

    service.initialize().subscribe();

    expect(service.snapshot.activeCommunity?.communityId).toBe(2);
    expect(access.getAccess).toHaveBeenCalledWith(2);
  });

  it('lets the URL preference win over stored Community', () => {
    localStorage.setItem(COMMUNITY_CONTEXT_STORAGE_KEY, '1');

    service.initialize(2).subscribe();

    expect(service.snapshot.activeCommunity?.communityId).toBe(2);
    expect(localStorage.getItem(COMMUNITY_CONTEXT_STORAGE_KEY)).toBe('2');
  });

  it('discards invalid storage and follows API order', () => {
    localStorage.setItem(COMMUNITY_CONTEXT_STORAGE_KEY, '999');

    service.initialize().subscribe();

    expect(service.snapshot.activeCommunity?.communityId).toBe(1);
    expect(localStorage.getItem(COMMUNITY_CONTEXT_STORAGE_KEY)).toBe('1');
  });

  it('never loads access for a Community absent from the visible list', () => {
    let kind = '';

    service.resolveCommunity(999).subscribe(result => kind = result.kind);

    expect(kind).toBe('not-visible');
    expect(access.getAccess).not.toHaveBeenCalledWith(999);
  });

  it('intersects Discord networks with actually managed guilds', () => {
    service.initialize(1).subscribe();

    expect(service.snapshot.managedDiscordServers.map(server => server.guildId)).toEqual(['100']);
    expect(service.canAccessFeature('coddy')).toBeTrue();

    service.resolveCommunity(2).subscribe();

    expect(service.snapshot.managedDiscordServers).toEqual([]);
    expect(service.canAccessFeature('coddy')).toBeFalse();
  });

  it('resolves the Community photo from its managed Discord network', () => {
    service.initialize(1).subscribe();

    expect(service.communityImageUrl(communities[0])).toBe('https://cdn.example/brafurries.webp');
    expect(service.communityImageUrl(communities[1])).toBeNull();
  });

  it('does not infer Coddy access from Community Admin', () => {
    access.getAccess.and.callFake(id => of({
      ...accesses[id],
      communityAdmin: true,
      capabilities: ['TEAM_VIEW', 'MEMBERS_VIEW']
    }));

    service.initialize(2).subscribe();

    expect(service.snapshot.activeAccess?.communityAdmin).toBeTrue();
    expect(service.canAccessFeature('coddy')).toBeFalse();
  });

  it('keeps Community features usable when managed-server discovery fails', () => {
    managed.getManagedServers.and.returnValue(throwError(() => new Error('offline')));

    service.initialize(1).subscribe();

    expect(service.snapshot.managedServersAvailable).toBeFalse();
    expect(service.canAccessFeature('membros')).toBeTrue();
    expect(service.canAccessFeature('coddy')).toBeFalse();
  });

  it('restricts recruitment navigation to actual BraFurries guild AND explicit capability', () => {
    const allowedAccess = {
      ...accesses[1],
      capabilities: ['RECRUITMENT_MANAGE_PROCESSES']
    };
    const braFurries = {
      ...communities[0],
      networks: [{
        type: 'DISCORD', externalId: '753321055682035712',
        name: 'Servidor principal', active: true
      }]
    };
    const state = {
      ...service.snapshot,
      activeCommunity: braFurries,
      activeAccess: allowedAccess
    };

    expect(service.canAccessFeature('inscricoes', state)).toBeTrue();
    expect(service.canAccessFeature('inscricoes', {
      ...state, activeAccess: {
        ...allowedAccess, activeMember: false
      }
    })).toBeFalse();
    expect(service.canAccessFeature('inscricoes', {
      ...state, activeCommunity: communities[1]
    })).toBeFalse();
    expect(service.canAccessFeature('triagem', state)).toBeFalse();
    expect(service.canAccessFeature('triagem', {
      ...state, activeAccess: {
        ...allowedAccess, capabilities: ['RECRUITMENT_REVIEW_APPLICATIONS']
      }
    })).toBeTrue();
    expect(service.canAccessFeature('triagem', {
      ...state, activeCommunity: communities[1],
      activeAccess: {
        ...allowedAccess, capabilities: ['RECRUITMENT_REVIEW_APPLICATIONS']
      }
    })).toBeFalse();
    expect(service.canAccessFeature('recrutamento', state)).toBeTrue();
    expect(service.canAccessFeature('recrutamento', {
      ...state, activeAccess: {
        ...allowedAccess, capabilities: ['RECRUITMENT_PUBLISH_PROCESSES']
      }
    })).toBeTrue();
    expect(service.canAccessFeature('recrutamento', {
      ...state, activeCommunity: communities[1]
    })).toBeFalse();
    expect(service.canAccessFeature('recrutamento', {
      ...state, activeAccess: {
        ...allowedAccess, capabilities: ['TEAM_VIEW']
      }
    })).toBeFalse();
    expect(service.scopedLocation('/painel/comunidades/7/recrutamento')).toEqual({
      communityId: 7,
      feature: 'recrutamento'
    });
  });

  it('keeps recruitment UI hidden when the deployment gate is disabled', () => {
    expect(productionEnvironment.recruitmentUiEnabled).toBeTrue();
    const previous = environment.recruitmentUiEnabled;
    environment.recruitmentUiEnabled = false;
    try {
      const state = {
        ...service.snapshot,
        activeCommunity: {
          ...communities[0],
          networks: [{ type: 'DISCORD', externalId: '753321055682035712', name: 'BraFurries', active: true }]
        },
        activeAccess: {
          ...accesses[1],
          activeMember: true,
          capabilities: ['MEMBERS_VIEW', 'RECRUITMENT_MANAGE_PROCESSES',
            'RECRUITMENT_REVIEW_APPLICATIONS', 'RECRUITMENT_PUBLISH_PROCESSES']
        }
      };
      expect(service.canAccessFeature('inscricoes', state)).toBeFalse();
      expect(service.canAccessFeature('triagem', state)).toBeFalse();
      expect(service.canAccessFeature('recrutamento', state)).toBeFalse();
      expect(service.canAccessFeature('membros', state)).toBeTrue();
    } finally {
      environment.recruitmentUiEnabled = previous;
    }
  });

  it('parses only canonical scoped URLs', () => {
    expect(service.scopedLocation('/painel/comunidades/7/membros')).toEqual({
      communityId: 7,
      feature: 'membros'
    });
    expect(service.scopedLocation('/painel/membros')).toBeNull();
    expect(service.scopedLocation('/painel/comunidades')).toBeNull();
  });
});
