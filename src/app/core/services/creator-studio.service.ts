import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { TrackedOrder } from './creator-orders.service';

export type CreatorStudioPlan = 'FREE' | 'PRO';
export type CreatorCommissionStatus = 'QUEUED' | 'IN_PROGRESS' | 'WAITING' | 'PAUSED' | 'COMPLETED';

export interface CreatorStudioAccess {
  allowed: boolean;
  tier: CreatorStudioPlan | null;
  status: string;
  sourceKind: string | null;
  expiresAtUtc: string | null;
}

export interface CreatorCommissionInput {
  title: string;
  clientName: string;
  description: string | null;
  privateNotes: string | null;
  requestedOn: string; // Date-only; never convert into a timezone-sensitive timestamp.
  dueOn: string | null;
  artTypeId: number | null;
  queueId?: number | null; // Creation only; null is the main queue.
  workflowId?: number | null; // Optional for creation only; changing a model never rewrites steps.
}

export interface CreatorCommission extends CreatorCommissionInput {
  id: number;
  status: CreatorCommissionStatus;
  createdAtUtc: string;
  updatedAtUtc: string;
  completedAtUtc: string | null;
  currentStageName?: string | null;
  currentStageDefinitionId?: number | null;
  sourceWorkflowId?: number | null;
  currentStagePosition?: number | null;
  totalSteps?: number | null;
  completedSteps?: number | null;
  startedAtUtc?: string | null;
}

export interface CreatorCommissionPage {
  items: CreatorCommission[];
  page: number;
  pageSize: number;
  total: number;
}

export interface CreatorArtType {
  id: number;
  name: string;
  workflowId: number | null;
}
export interface CreatorStageDefinition { id: number; name: string; }
export interface CreatorStepDraft {
  name: string;
  stageDefinitionId: number | null;
  /** Opt into the artist's reusable library (resolved atomically by API). */
  reuse?: boolean;
}
export interface CreatorWorkflowDraft {
  name: string;
  isDefault: boolean;
  steps: CreatorStepDraft[];
}
export interface CreatorWorkflowStep extends CreatorStepDraft {
  id: number;
  position: number;
}
export interface CreatorWorkflow {
  id: number;
  name: string;
  isDefault: boolean;
  steps: CreatorWorkflowStep[];
}
/** Platform-published process: imported as a separate artist-owned snapshot. */
export interface CreatorGlobalWorkflowStep {
  id: number;
  name: string;
  position: number;
}
export interface CreatorGlobalWorkflow {
  id: number;
  name: string;
  description: string;
  active: boolean;
  steps: CreatorGlobalWorkflowStep[];
}
export interface CreatorGlobalWorkflowDraft {
  name: string;
  description: string;
  active: boolean;
  steps: string[];
}
export type CreatorStepStatus = 'PENDING' | 'IN_PROGRESS' | 'WAITING_APPROVAL' | 'DONE';
export interface CreatorCommissionStep extends CreatorStepDraft {
  id: number;
  commissionId: number;
  position: number;
  status: CreatorStepStatus;
  notes: string | null;
  completedAtUtc: string | null;
}
export interface CreatorStepUpdate extends CreatorStepDraft {
  status: CreatorStepStatus;
  notes: string | null;
}

export type CreatorCalendarKind = 'STEP' | 'PRODUCTION' | 'DELIVERY';
export interface CreatorCalendarItem {
  kind: CreatorCalendarKind;
  commissionId: number;
  stepId: number | null;
  title: string;
  clientName: string;
  stepName: string | null;
  commissionStatus: CreatorCommissionStatus;
  stepStatus: CreatorStepStatus | null;
  date: string | null; // Civil date YYYY-MM-DD, independent of timezone.
}
/** Finished = commission COMPLETED or step DONE; filtered by the API. */
export type CreatorCalendarStatusFilter = 'ACTIVE' | 'DONE' | 'ALL';
export interface CreatorCalendarPage {
  items: CreatorCalendarItem[];
  hasMore: boolean;
}

export interface CreatorReferenceDraft {
  label: string | null;
  url: string;
}
export interface CreatorReference extends CreatorReferenceDraft {
  id: number;
  commissionId: number;
  position: number;
}
export type CreatorActivityKind = 'NOTE' | 'REVISION_REQUEST' | 'CHANGE_RECORDED' |
  'CLIENT_FEEDBACK' | 'APPROVAL_REPORTED' | 'DELIVERY_RECORDED';
export interface CreatorActivityDraft {
  eventKind: CreatorActivityKind;
  description: string;
  occurredOn: string; // Civil date, not timestamp.
}
export interface CreatorActivity extends CreatorActivityDraft {
  id: number;
  commissionId: number;
  createdAtUtc: string;
}
export interface CreatorActivityPage {
  items: CreatorActivity[];
  page: number;
  pageSize: number;
  total: number;
}

export type CreatorRetentionWarning = 'ADVANCE_30_DAYS' | 'FINAL_7_DAYS' | 'OVERDUE';
export interface CreatorExpiringCommission {
  id: number;
  title: string;
  completedAtUtc: string;
  expiresAtUtc: string;
  warning: CreatorRetentionWarning;
}
export interface CreatorRetentionOverview {
  policy: string;
  retentionMonths: number;
  advanceNoticeDays: number;
  finalNoticeDays: number;
  automaticDeletionEnabled: boolean;
  commissions: CreatorExpiringCommission[];
}

/**
 * Backend is the authority for artist ownership and effective subscription.
 * Browser-side access checks only improve UX; they never grant access.
 */
/** orderId is the client's latest order; it stands for the client in links. */
export interface CreatorClient {
  orderId: number;
  name: string;
  totalOrders: number;
  openOrders: number;
  firstRequestedOn: string;
  lastRequestedOn: string;
  notes: string | null;
  /** The account that follows this client's orders, once it was linked. */
  accountName?: string | null;
}
/** What clients see besides the title, the situation and when it was ordered. */
export interface CreatorVisibility { showSteps: boolean; showDue: boolean; showQueue: boolean; }
export interface CreatorClientAccount { id: number; name: string; username: string; }
export interface CreatorSharing {
  linkToken: string | null;
  visibility: CreatorVisibility;
  hiddenFromAccount: boolean;
  /** Single-use; null once an account is linked or until one is created. */
  clientCode: string | null;
  account: CreatorClientAccount | null;
  preview: TrackedOrder;
  publicMode: CreatorPublicMode;
  /** The artist has a public queue or Discord notices, so publicMode has an effect. */
  shownPublicly: boolean;
}
export type CreatorPublicMode = 'NAME' | 'ANONYMOUS' | 'HIDDEN';
/** The main queue is not listed: it always exists and has no id. */
export interface CreatorQueue { id: number; name: string; openOrders: number; }
export interface CreatorPublicQueueInput { enabled: boolean; handle: string; message: string | null; }
export interface CreatorPublicQueueSettings extends CreatorPublicQueueInput { openOrders: number; }
export interface CreatorNoticeSettings {
  enabled: boolean;
  guildId: string;
  guildName: string;
  channelId: string;
  channelName: string;
  name: string;
  language: 'pt' | 'en';
  onStarted: boolean;
  onStep: boolean;
  onFinished: boolean;
  /** Why the notices stopped by themselves. */
  problem: string | null;
}
export interface CreatorImportOrder {
  title: string;
  clientName: string;
  description: string | null;
  requestedOn: string;
  dueOn: string | null;
  /** Empty: the artist's usual process. */
  steps: { name: string; done: boolean }[];
}
/** queue: null is the main one; a name not used yet creates the queue. */
export interface CreatorImportGroup { queue: string | null; status: CreatorCommissionStatus; orders: CreatorImportOrder[]; }
export type CreatorNoticeInput = Omit<CreatorNoticeSettings, 'channelName' | 'problem'> & { avatar: string | null };
export interface CreatorPage<T> { items: T[]; page: number; pageSize: number; total: number; }
export interface CreatorClientOrders { client: CreatorClient; orders: CreatorCommission[]; }
export interface CreatorReferenceItem {
  id: number;
  commissionId: number;
  commissionTitle: string;
  clientName: string;
  label: string | null;
  url: string;
}
export interface CreatorSearchResult { orders: CreatorCommission[]; clients: CreatorClient[]; }

/** Median days, from this many deliveries; null when there is none to measure. */
export interface CreatorDuration { days: number | null; deliveries: number; }
export interface CreatorTypePace {
  artTypeId: number | null;
  name: string | null;
  orders: number;
  deliveries: number;
  sinceRequest: CreatorDuration;
  sinceStart: CreatorDuration;
}
export interface CreatorPace {
  orders: number;
  deliveries: number;
  onTime: { deliveries: number; of: number };
  clients: { total: number; returning: number; top: { orderId: number; name: string; orders: number }[] };
  types: CreatorTypePace[];
  months: { month: string; orders: number; deliveries: number }[];
}

@Injectable({ providedIn: 'root' })
export class CreatorStudioService {
  private readonly base = `${environment.apiBaseUrl}/user/me/creator-studio`;

  constructor(private readonly http: HttpClient) {}

  myAccess(): Observable<CreatorStudioAccess> {
    return this.http.get<CreatorStudioAccess>(`${this.base}/access`);
  }

  /** queueId 0 is the main queue; without it, every queue. */
  commissions(status: CreatorCommissionStatus | null, page = 1, pageSize = 25, queueId?: number):
    Observable<CreatorCommissionPage> {
    let params = new HttpParams()
      .set('page', String(page))
      .set('pageSize', String(pageSize));
    if (status) params = params.set('status', status);
    if (queueId !== undefined) params = params.set('queueId', String(queueId));
    return this.http.get<CreatorCommissionPage>(`${this.base}/commissions`, { params });
  }

  commissionsForBoard(filter: {
    workflowId?: number;
    stageDefinitionId?: number;
    unlinked?: boolean;
    queueId?: number;
  }, page = 1, pageSize = 12): Observable<CreatorCommissionPage> {
    let params = new HttpParams().set('page', String(page)).set('pageSize', String(pageSize));
    if (filter.workflowId != null) params = params.set('workflowId', String(filter.workflowId));
    if (filter.stageDefinitionId != null)
      params = params.set('stageDefinitionId', String(filter.stageDefinitionId));
    if (filter.queueId != null) params = params.set('queueId', String(filter.queueId));
    if (filter.unlinked) params = params.set('unlinked', 'true');
    return this.http.get<CreatorCommissionPage>(`${this.base}/commissions`, {params});
  }

  moveCommissionToStep(commissionId: number, stepId: number):
    Observable<CreatorCommissionStep[]> {
    return this.http.patch<CreatorCommissionStep[]>(
      `${this.base}/commissions/${commissionId}/current-step`, {stepId});
  }

  create(input: CreatorCommissionInput): Observable<CreatorCommission> {
    return this.http.post<CreatorCommission>(`${this.base}/commissions`, input);
  }

  update(id: number, input: CreatorCommissionInput): Observable<CreatorCommission> {
    return this.http.put<CreatorCommission>(`${this.base}/commissions/${id}`, input);
  }

  changeStatus(id: number, status: CreatorCommissionStatus): Observable<CreatorCommission> {
    return this.http.patch<CreatorCommission>(`${this.base}/commissions/${id}/status`, { status });
  }

  artTypes(): Observable<CreatorArtType[]> {
    return this.http.get<CreatorArtType[]>(`${this.base}/art-types`);
  }

  createArtType(name: string, workflowId: number | null): Observable<CreatorArtType> {
    return this.http.post<CreatorArtType>(`${this.base}/art-types`, { name, workflowId });
  }

  updateArtType(id: number, name: string, workflowId: number | null): Observable<CreatorArtType> {
    return this.http.put<CreatorArtType>(`${this.base}/art-types/${id}`, { name, workflowId });
  }

  stageDefinitions(): Observable<CreatorStageDefinition[]> {
    return this.http.get<CreatorStageDefinition[]>(`${this.base}/stage-definitions`);
  }

  createStageDefinition(name: string): Observable<CreatorStageDefinition> {
    return this.http.post<CreatorStageDefinition>(`${this.base}/stage-definitions`, { name });
  }

  workflows(): Observable<CreatorWorkflow[]> {
    return this.http.get<CreatorWorkflow[]>(`${this.base}/workflows`);
  }

  globalWorkflows(): Observable<CreatorGlobalWorkflow[]> {
    return this.http.get<CreatorGlobalWorkflow[]>(`${this.base}/global-workflows`);
  }

  importGlobalWorkflow(id: number, setAsDefault: boolean): Observable<CreatorWorkflow> {
    return this.http.post<CreatorWorkflow>(
      `${this.base}/workflows/from-global/${id}`, {setAsDefault});
  }

  createWorkflow(input: CreatorWorkflowDraft): Observable<CreatorWorkflow> {
    return this.http.post<CreatorWorkflow>(`${this.base}/workflows`, input);
  }

  updateWorkflow(id: number, input: CreatorWorkflowDraft): Observable<CreatorWorkflow> {
    return this.http.put<CreatorWorkflow>(`${this.base}/workflows/${id}`, input);
  }

  commissionSteps(id: number): Observable<CreatorCommissionStep[]> {
    return this.http.get<CreatorCommissionStep[]>(`${this.base}/commissions/${id}/steps`);
  }

  addCommissionStep(id: number, input: CreatorStepDraft): Observable<CreatorCommissionStep> {
    return this.http.post<CreatorCommissionStep>(`${this.base}/commissions/${id}/steps`, input);
  }

  copyWorkflowToCommission(id: number, workflowId: number): Observable<CreatorCommissionStep[]> {
    return this.http.post<CreatorCommissionStep[]>(
      `${this.base}/commissions/${id}/steps/from-workflow/${workflowId}`, {}
    );
  }

  updateCommissionStep(commissionId: number, id: number, input: CreatorStepUpdate):
    Observable<CreatorCommissionStep> {
    return this.http.put<CreatorCommissionStep>(
      `${this.base}/commissions/${commissionId}/steps/${id}`, input
    );
  }

  deleteCommissionStep(commissionId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/commissions/${commissionId}/steps/${id}`);
  }

  calendar(start: string, end: string, page = 1, pageSize = 100,
           status: CreatorCalendarStatusFilter = 'ALL'): Observable<CreatorCalendarPage> {
    const params = new HttpParams().set('start', start).set('end', end)
      .set('page', String(page)).set('pageSize', String(pageSize)).set('status', status);
    return this.http.get<CreatorCalendarPage>(`${this.base}/calendar`, {params});
  }

  unplannedCalendar(page = 1, pageSize = 40): Observable<CreatorCalendarPage> {
    const params = new HttpParams().set('page', String(page)).set('pageSize', String(pageSize));
    return this.http.get<CreatorCalendarPage>(`${this.base}/calendar/unplanned`, {params});
  }

  commissionPlanning(id: number): Observable<CreatorCalendarItem[]> {
    return this.http.get<CreatorCalendarItem[]>(`${this.base}/commissions/${id}/planning`);
  }

  setPlanningDate(commissionId: number, stepId: number | null, plannedOn: string | null): Observable<void> {
    const target = stepId === null ? '' : `/steps/${stepId}`;
    return this.http.put<void>(`${this.base}/commissions/${commissionId}${target}/planning`, {plannedOn});
  }

  findCommission(id: number): Observable<CreatorCommission> {
    return this.http.get<CreatorCommission>(`${this.base}/commissions/${id}`);
  }

  references(commissionId: number): Observable<CreatorReference[]> {
    return this.http.get<CreatorReference[]>(`${this.base}/commissions/${commissionId}/references`);
  }

  createReference(commissionId: number, input: CreatorReferenceDraft): Observable<CreatorReference> {
    return this.http.post<CreatorReference>(
      `${this.base}/commissions/${commissionId}/references`, input);
  }

  updateReference(commissionId: number, id: number, input: CreatorReferenceDraft):
    Observable<CreatorReference> {
    return this.http.put<CreatorReference>(
      `${this.base}/commissions/${commissionId}/references/${id}`, input);
  }

  deleteReference(commissionId: number, id: number): Observable<void> {
    return this.http.delete<void>(
      `${this.base}/commissions/${commissionId}/references/${id}`);
  }

  activity(commissionId: number, page = 1, pageSize = 20): Observable<CreatorActivityPage> {
    const params = new HttpParams().set('page', String(page)).set('pageSize', String(pageSize));
    return this.http.get<CreatorActivityPage>(
      `${this.base}/commissions/${commissionId}/activity`, { params });
  }

  createActivity(commissionId: number, input: CreatorActivityDraft):
    Observable<CreatorActivity> {
    return this.http.post<CreatorActivity>(
      `${this.base}/commissions/${commissionId}/activity`, input);
  }

  // Both methods work for the account owner even after Pro is revoked.
  clients(q: string, page: number, pageSize: number, sort: 'RECENT' | 'FREQUENT' = 'RECENT'): Observable<CreatorPage<CreatorClient>> {
    return this.http.get<CreatorPage<CreatorClient>>(`${this.base}/clients`, { params: { q, sort, page, pageSize } });
  }

  client(orderId: number): Observable<CreatorClientOrders> {
    return this.http.get<CreatorClientOrders>(`${this.base}/clients/${orderId}`);
  }

  saveClientNotes(orderId: number, notes: string): Observable<CreatorClientOrders> {
    return this.http.put<CreatorClientOrders>(`${this.base}/clients/${orderId}/notes`, { notes });
  }

  allReferences(q: string, page: number, pageSize: number): Observable<CreatorPage<CreatorReferenceItem>> {
    return this.http.get<CreatorPage<CreatorReferenceItem>>(`${this.base}/references`, { params: { q, page, pageSize } });
  }

  pace(months: number): Observable<CreatorPace> {
    return this.http.get<CreatorPace>(`${this.base}/pace`, { params: { months } });
  }

  search(q: string): Observable<CreatorSearchResult> {
    return this.http.get<CreatorSearchResult>(`${this.base}/search`, { params: { q } });
  }

  retention(): Observable<CreatorRetentionOverview> {
    return this.http.get<CreatorRetentionOverview>(`${this.base}/retention`);
  }

  sharingDefaults(): Observable<CreatorVisibility> {
    return this.http.get<CreatorVisibility>(`${this.base}/sharing-defaults`);
  }

  saveSharingDefaults(input: CreatorVisibility): Observable<CreatorVisibility> {
    return this.http.put<CreatorVisibility>(`${this.base}/sharing-defaults`, input);
  }

  sharing(orderId: number): Observable<CreatorSharing> {
    return this.http.get<CreatorSharing>(`${this.base}/commissions/${orderId}/sharing`);
  }

  saveSharing(orderId: number, input: CreatorVisibility & { hiddenFromAccount: boolean }): Observable<CreatorSharing> {
    return this.http.put<CreatorSharing>(`${this.base}/commissions/${orderId}/sharing`, input);
  }

  createOrderLink(orderId: number): Observable<CreatorSharing> {
    return this.http.post<CreatorSharing>(`${this.base}/commissions/${orderId}/sharing/link`, {});
  }

  cancelOrderLink(orderId: number): Observable<CreatorSharing> {
    return this.http.delete<CreatorSharing>(`${this.base}/commissions/${orderId}/sharing/link`);
  }

  newClientCode(orderId: number): Observable<CreatorSharing> {
    return this.http.post<CreatorSharing>(`${this.base}/commissions/${orderId}/sharing/code`, {});
  }

  setPublicMode(orderId: number, mode: CreatorPublicMode): Observable<void> {
    return this.http.put<void>(`${this.base}/commissions/${orderId}/public-mode`, { mode });
  }

  queues(): Observable<CreatorQueue[]> { return this.http.get<CreatorQueue[]>(`${this.base}/queues`); }
  addQueue(name: string): Observable<CreatorQueue[]> { return this.http.post<CreatorQueue[]>(`${this.base}/queues`, { name }); }
  renameQueue(id: number, name: string): Observable<CreatorQueue[]> { return this.http.put<CreatorQueue[]>(`${this.base}/queues/${id}`, { name }); }
  reorderQueues(ids: number[]): Observable<CreatorQueue[]> { return this.http.put<CreatorQueue[]>(`${this.base}/queues/order`, { ids }); }
  removeQueue(id: number): Observable<CreatorQueue[]> { return this.http.delete<CreatorQueue[]>(`${this.base}/queues/${id}`); }

  moveToQueue(orderId: number, queueId: number | null): Observable<void> {
    return this.http.put<void>(`${this.base}/commissions/${orderId}/queue`, { queueId });
  }

  importOrders(groups: CreatorImportGroup[]): Observable<{ created: number; skipped: number }> {
    return this.http.post<{ created: number; skipped: number }>(`${this.base}/imports`, { groups });
  }

  publicQueue(): Observable<CreatorPublicQueueSettings> {
    return this.http.get<CreatorPublicQueueSettings>(`${this.base}/public-queue`);
  }

  savePublicQueue(input: CreatorPublicQueueInput): Observable<CreatorPublicQueueSettings> {
    return this.http.put<CreatorPublicQueueSettings>(`${this.base}/public-queue`, input);
  }

  discordNotices(): Observable<{ settings: CreatorNoticeSettings | null }> {
    return this.http.get<{ settings: CreatorNoticeSettings | null }>(`${this.base}/discord-notices`);
  }

  saveDiscordNotices(input: CreatorNoticeInput): Observable<{ settings: CreatorNoticeSettings | null }> {
    return this.http.put<{ settings: CreatorNoticeSettings | null }>(`${this.base}/discord-notices`, input);
  }

  disconnectDiscordNotices(): Observable<void> { return this.http.delete<void>(`${this.base}/discord-notices`); }

  removeAccount(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/client-accounts/${id}`);
  }

  exportMyData(): Observable<Blob> {
    return this.http.get(`${this.base}/export`, { responseType: 'blob' });
  }
}
