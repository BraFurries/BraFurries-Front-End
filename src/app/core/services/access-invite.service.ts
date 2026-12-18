import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** Mirrors PlatformAccessInviteService records in BraFurries-API. */
export type CreatorStudioInviteGrant = 'FREE' | 'PILOT_PRO';
export type AccessInviteStatus = 'ACTIVE' | 'EXPIRED' | 'REDEEMED' | 'REVOKED';
export type AccessInviteFilter = AccessInviteStatus | 'ALL';

export interface AccessInvitePermissionRef { code: string; label: string; }
export interface AccessInviteRoleRef { id: number; name: string; }
export interface AccessInvitePersonRef { userId: number; name: string; }

export interface AccessInvite {
  id: number;
  label: string;
  status: AccessInviteStatus;
  platformApproval: boolean;
  permissions: AccessInvitePermissionRef[];
  roles: AccessInviteRoleRef[];
  creatorStudio: CreatorStudioInviteGrant | null;
  createdAtUtc: string;
  expiresAtUtc: string;
  issuedBy: AccessInvitePersonRef;
  redeemedBy: AccessInvitePersonRef | null;
  redeemedAtUtc: string | null;
  revokedAtUtc: string | null;
  membershipCreated: boolean;
}

export interface AccessInvitePage {
  items: AccessInvite[];
  page: number;
  pageSize: number;
  total: number;
}

export interface CreateAccessInvite {
  label: string;
  expiresInDays: number;
  platformApproval: boolean;
  permissions: string[];
  roleIds: number[];
  creatorStudio: CreatorStudioInviteGrant | null;
}

/** The raw token is only returned on creation or link renewal. */
export interface IssuedAccessInvite {
  invite: AccessInvite;
  token: string;
}

export interface AccessInvitePreview {
  status: AccessInviteStatus;
  platformApproval: boolean;
  permissions: AccessInvitePermissionRef[];
  roles: AccessInviteRoleRef[];
  creatorStudio: CreatorStudioInviteGrant | null;
  expiresAtUtc: string;
}

export interface AccessInviteRedemption {
  platformApproved: boolean;
  permissions: AccessInvitePermissionRef[];
  roles: AccessInviteRoleRef[];
  creatorStudio: 'NONE' | 'GRANTED' | 'KEPT_EXISTING';
  membershipCreated: boolean;
  membershipActive: boolean;
}

/** Path of the public page; the token travels in the URL fragment only. */
export const ACCESS_INVITE_PATH = '/convite';
const PENDING_KEY = 'pending_access_invite';
const PROMPTED_KEY = 'pending_access_invite_prompted';
const TOKEN_PATTERN = /^[0-9a-f]{64}$/;

@Injectable({ providedIn: 'root' })
export class AccessInviteService {
  private readonly ownerUrl = `${environment.apiBaseUrl}/user/me/platform-access/invites`;

  constructor(private readonly http: HttpClient) {}

  list(status: AccessInviteFilter, page: number, pageSize = 25): Observable<AccessInvitePage> {
    const params = new HttpParams().set('status', status).set('page', String(page)).set('pageSize', String(pageSize));
    return this.http.get<AccessInvitePage>(this.ownerUrl, { params });
  }

  create(input: CreateAccessInvite): Observable<IssuedAccessInvite> {
    return this.http.post<IssuedAccessInvite>(this.ownerUrl, input);
  }

  revoke(id: number): Observable<void> {
    return this.http.post<void>(`${this.ownerUrl}/${id}/revoke`, {});
  }

  renewLink(id: number): Observable<IssuedAccessInvite> {
    return this.http.post<IssuedAccessInvite>(`${this.ownerUrl}/${id}/link`, {});
  }

  preview(token: string): Observable<AccessInvitePreview> {
    return this.http.post<AccessInvitePreview>(`${environment.apiBaseUrl}/public/access-invites/preview`, { token });
  }

  redeem(token: string): Observable<AccessInviteRedemption> {
    return this.http.post<AccessInviteRedemption>(`${environment.apiBaseUrl}/user/me/access-invites/redeem`, { token });
  }

  /** Link to share. The fragment never reaches servers, logs or Referer headers. */
  linkFor(token: string, origin = window.location.origin): string {
    return `${origin}${ACCESS_INVITE_PATH}#${token}`;
  }

  static isToken(value: string | null | undefined): value is string {
    return !!value && TOKEN_PATTERN.test(value);
  }

  /** Survives the e-mail confirmation round trip so the invite can resume after login. */
  rememberPending(token: string): void {
    try { localStorage.setItem(PENDING_KEY, token); } catch { /* optional */ }
  }

  pendingToken(): string | null {
    try {
      const value = localStorage.getItem(PENDING_KEY);
      return AccessInviteService.isToken(value) ? value : null;
    } catch {
      return null;
    }
  }

  clearPending(): void {
    try { localStorage.removeItem(PENDING_KEY); } catch { /* optional */ }
  }

  /**
   * After any login (e.g. e-mail sign-up lands on /login without a return URL),
   * the dashboard sends the person back to the invite once per browser session.
   */
  takeResumePrompt(): boolean {
    if (!this.pendingToken()) return false;
    try {
      if (sessionStorage.getItem(PROMPTED_KEY)) return false;
      sessionStorage.setItem(PROMPTED_KEY, '1');
    } catch {
      return false;
    }
    return true;
  }
}
