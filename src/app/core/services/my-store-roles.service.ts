import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';

export type StoreRoleSyncStatus = 'PENDING' | 'PROCESSING' | 'APPLIED' | 'FAILED';

/** An equippable role bought in a Coddy store. Coddy applies the choice in Discord. */
export interface OwnedStoreRole {
  id: number;
  guildId: string;
  guildName: string | null;
  roleId: string;
  name: string;
  equipped: boolean;
  syncStatus: StoreRoleSyncStatus;
}

@Injectable({ providedIn: 'root' })
export class MyStoreRolesService {
  private readonly url = `${environment.apiBaseUrl}/user/me/economy/roles`;

  constructor(private readonly http: HttpClient) {}

  list(): Observable<{ roles: OwnedStoreRole[] }> {
    return this.http.get<{ roles: OwnedStoreRole[] }>(this.url);
  }

  setEquipped(id: number, equipped: boolean): Observable<OwnedStoreRole> {
    return this.http.put<OwnedStoreRole>(`${this.url}/${id}`, { equipped });
  }
}
