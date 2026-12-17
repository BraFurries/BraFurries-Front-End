import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export type CommunityMemberDataState = 'AVAILABLE' | 'NOT_FOUND' | 'AMBIGUOUS';
export type CommunityMemberStatus = 'active' | 'left' | 'banned' | 'pending' | 'unknown' | 'ambiguous';

export interface CommunityMember {
  userId: number;
  displayName: string;
  username: string | null;
  profileImageUrl: string | null;
  membershipDataState: CommunityMemberDataState;
  membershipRecordCount: number;
  memberSince: string | null;
  status: CommunityMemberStatus;
  approved: boolean | null;
  banned: boolean | null;
  present: boolean | null;
  vip: boolean | null;
  partner: boolean | null;
}

export interface CommunityMemberSummary {
  userId: number;
  displayName: string;
  username: string | null;
  profileImageUrl: string | null;
  status: CommunityMemberStatus;
  roleIds: number[];
}

export interface CommunityMemberDetail {
  userId: number;
  displayName: string;
  username: string | null;
  profileImageUrl: string | null;
  membershipDataState: CommunityMemberDataState;
  membershipRecordCount: number;
  memberSince: string | null;
  lastJoinDate: string | null;
  status: CommunityMemberStatus;
  approved: boolean | null;
  approvedAt: string | null;
  banned: boolean | null;
  present: boolean | null;
  leftAt: string | null;
  vip: boolean | null;
  partner: boolean | null;
  roleIds: number[];
}

export interface CommunityMembersPagination {
  page: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
}

export interface CommunityMembersResponse {
  items: CommunityMember[];
  pagination: CommunityMembersPagination;
}

export interface CommunityMemberSummaryResponse {
  items: CommunityMemberSummary[];
  pagination: CommunityMembersPagination;
}

export type MemberDirectoryFilter = 'all' | 'warned' | 'banned';

/** Moderation counters are null when the viewer lacks MEMBER_DETAILS_VIEW. */
export interface DirectoryMember {
  userId: number;
  displayName: string;
  localName: string | null;
  globalName: string | null;
  username: string | null;
  discordId: string | null;
  profileImageUrl: string | null;
  status: CommunityMemberStatus;
  activeWarnings: number | null;
  totalWarnings: number | null;
  activeBans: number | null;
  totalBans: number | null;
}

export interface MemberDirectoryResponse {
  items: DirectoryMember[];
  summary: { members: number; withActiveWarnings: number | null; withActiveBans: number | null };
  page: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
}

export interface MemberModerationRecord {
  id: number;
  type: 'warn' | 'ban';
  status: 'active' | 'expired' | 'revoked';
  date: string | null;
  reason: string;
  details: string | null;
  appliedBy: string | null;
  canAppeal: boolean | null;
  validUntil: string | null;
  registeredAt: string | null;
  revokedAt: string | null;
  revokedBy: string | null;
  revocationReason: string | null;
}

/** Sections the viewer is not allowed to see come as null. */
export interface MemberDossier {
  userId: number;
  localName: string | null;
  globalName: string | null;
  username: string | null;
  accounts: { network: 'discord' | 'telegram'; externalId: string | null; username: string | null; displayName: string | null }[];
  birthday: { day: number | null; month: number | null; adult: boolean } | null;
  moderation: MemberModerationRecord[] | null;
  context: {
    progression: { state: string; level: number | null; totalXp: number | null };
    economy: { state: string; records: { id: number; balance: number }[] };
    inventory: { id: number; name: string; quantity: number }[];
    vip: { membershipVip: boolean | null; customRoles: { id: number; color: string | null; roleId: string | null }[] };
    temporaryRoles: { id: number; roleId: string | null; expiringAt: string | null; reason: string | null }[];
    memberships: { invitedBy: string | null; inviteLinkUsed: string | null }[];
  } | null;
  events: { type: string; network: string; source: string; occurredAt: string }[] | null;
  roles: string[] | null;
  applications: { id: number; processTitle: string; status: string; submittedAt: string }[] | null;
}

@Injectable({ providedIn: 'root' })
export class CommunityMembersService {
  constructor(private readonly http: HttpClient) {}

  // Legacy guild-scoped contracts stay available during the rollout window.
  list(guildId: string, page = 1, pageSize = 20, search?: string): Observable<CommunityMembersResponse> {
    let params = this.params(page, pageSize, search);
    return this.http.get<CommunityMembersResponse>(this.guildUrl(guildId), { params });
  }

  get(guildId: string, userId: number): Observable<CommunityMember> {
    return this.http.get<CommunityMember>(`${this.guildUrl(guildId)}/${userId}`);
  }

  // Canonical Community contracts.
  listCommunity(
    communityId: number,
    page = 1,
    pageSize = 20,
    search?: string
  ): Observable<CommunityMemberSummaryResponse> {
    return this.http.get<CommunityMemberSummaryResponse>(
      this.communityUrl(communityId),
      { params: this.params(page, pageSize, search) }
    );
  }

  getCommunityDetail(
    communityId: number,
    userId: number
  ): Observable<CommunityMemberDetail> {
    return this.http.get<CommunityMemberDetail>(
      `${this.communityUrl(communityId)}/${userId}`
    );
  }

  directory(
    communityId: number,
    page = 1,
    search = '',
    filter: MemberDirectoryFilter = 'all'
  ): Observable<MemberDirectoryResponse> {
    let params = this.params(page, 20, search);
    if (filter !== 'all') params = params.set('filter', filter);
    return this.http.get<MemberDirectoryResponse>(this.directoryUrl(communityId), { params });
  }

  dossier(communityId: number, userId: number): Observable<MemberDossier> {
    return this.http.get<MemberDossier>(`${this.directoryUrl(communityId)}/${userId}`);
  }

  private directoryUrl(communityId: number): string {
    return `${environment.apiBaseUrl}/user/me/communities/${communityId}/directory`;
  }

  private params(page: number, pageSize: number, search?: string): HttpParams {
    let params = new HttpParams()
      .set('page', page)
      .set('pageSize', pageSize);
    const normalizedSearch = search?.trim();
    if (normalizedSearch) params = params.set('search', normalizedSearch);
    return params;
  }

  private guildUrl(guildId: string): string {
    return `${environment.apiBaseUrl}/user/me/guilds/${encodeURIComponent(guildId)}/members`;
  }

  private communityUrl(communityId: number): string {
    return `${environment.apiBaseUrl}/user/me/communities/${communityId}/members`;
  }
}
