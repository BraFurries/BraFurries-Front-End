import { CommonModule } from '@angular/common';
import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Meta } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { RecruitmentExamNoticesService } from '../../core/services/recruitment-exam-notices.service';
import { RecruitmentExamReviewService } from '../../core/services/recruitment-exam-review.service';
import { RecruitmentExamService } from '../../core/services/recruitment-exam.service';
import { UserService } from '../../core/services/user.service';
import { RecruitmentCandidateExamComponent } from '../dashboard/inscricoes/recruitment-candidate-exam.component';

/**
 * Isolated, minimal exam room. It reuses the attempt logic (server clock, drafts,
 * focus-loss signals) of the candidate exam component but renders without the
 * dashboard shell. Browser-side protections here are deterrents only: no web page
 * can prevent screenshots, screen sharing or photos from another device.
 */
@Component({
  selector: 'app-exam-room',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './exam-room.component.html',
  styles: [`
    :host { display: block; min-height: 100vh; }
    .exam-protected { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
    @media print { :host { display: none !important; } }
  `]
})
export class ExamRoomComponent extends RecruitmentCandidateExamComponent implements OnInit, OnDestroy {
  fullscreenLost = false;
  veil = false;
  watermark = '';
  private veilTimer: ReturnType<typeof setTimeout> | null = null;
  private fullscreenWanted = false;

  constructor(
    examApi: RecruitmentExamService,
    noticesApi: RecruitmentExamNoticesService,
    appealsApi: RecruitmentExamReviewService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly users: UserService,
    private readonly meta: Meta
  ) {
    super(examApi, noticesApi, appealsApi);
  }

  ngOnInit(): void {
    this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    const communityId = Number(this.route.snapshot.paramMap.get('communityId'));
    const applicationId = Number(this.route.snapshot.paramMap.get('applicationId'));
    if (!Number.isInteger(communityId) || !Number.isInteger(applicationId) || communityId <= 0 || applicationId <= 0) {
      this.leave();
      return;
    }
    this.communityId = communityId;
    this.applicationId = applicationId;
    const user = this.users.getUser();
    const label = `${user?.name ?? 'Candidato'} · #${user?.id ?? '?'} · Inscrição #${applicationId}`;
    this.watermark = this.buildWatermark(label);
    this.ngOnChanges();
  }

  override ngOnDestroy(): void {
    if (this.veilTimer !== null) clearTimeout(this.veilTimer);
    this.exitFullscreen();
    super.ngOnDestroy();
  }

  get running(): boolean { return !!this.session && this.secondsLeft > 0; }

  get stageTitle(): string { return this.exam?.publicName ?? 'Prova'; }

  get ended(): boolean { return !this.session && !!this.submitted; }

  get durationLabel(): string | null {
    const seconds = this.exam?.timeLimitSeconds;
    if (!seconds || seconds <= 0) return null;
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`;
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest ? `${hours} h ${rest} min` : `${hours} ${hours === 1 ? 'hora' : 'horas'}`;
  }

  get deadlineLabel(): string | null {
    const value = this.exam?.deadlineAt;
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  }

  /** Rules the candidate accepts by starting; only what the stage policy actually configures. */
  get rules(): string[] {
    const exam = this.exam;
    if (!exam) return [];
    const rules: string[] = [];
    rules.push(this.durationLabel
      ? 'O tempo começa a contar assim que você inicia e não pausa, mesmo se você sair da página.'
      : 'O tempo começa a contar assim que você inicia e não pausa.');
    if (exam.maxFocusLosses != null) rules.push(`Sair da janela da prova é registrado. Ao atingir ${exam.maxFocusLosses} saídas, a prova é bloqueada.`);
    if (exam.blockCopy) rules.push('Tentativas de copiar o conteúdo da prova são registradas.');
    rules.push('Suas respostas são salvas automaticamente, e o envio é definitivo.');
    return rules;
  }

  /** The router guard blocks navigation while an attempt is running. */
  canLeave(): boolean { return !this.running; }

  begin(): void {
    // Fullscreen needs the click's user gesture, so request it before the async start.
    this.fullscreenWanted = true;
    this.enterFullscreen();
    this.start();
  }

  enterFullscreen(): void {
    const element = document.documentElement;
    if (!element.requestFullscreen) { this.fullscreenLost = false; return; }
    element.requestFullscreen().then(() => { this.fullscreenLost = false; }).catch(() => { /* optional */ });
  }

  private exitFullscreen(): void {
    this.fullscreenWanted = false;
    this.fullscreenLost = false;
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => undefined);
  }

  leave(): void {
    this.exitFullscreen();
    void this.router.navigate(['/painel/inscricoes']);
  }

  @HostListener('document:fullscreenchange')
  onFullscreenChange(): void {
    if (document.fullscreenElement) { this.fullscreenLost = false; return; }
    if (this.running && this.fullscreenWanted && !!document.documentElement.requestFullscreen) this.fullscreenLost = true;
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.running) return;
    event.preventDefault();
    event.returnValue = '';
  }

  @HostListener('document:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (!this.session) return;
    const key = event.key.toLowerCase();
    const modifier = event.ctrlKey || event.metaKey;
    const blockedCombo = modifier && ['c', 'x', 'v', 'a', 'p', 's', 'u', 'f', 'g'].includes(key);
    const devtools = key === 'f12' || (modifier && event.shiftKey && ['i', 'j', 'c', 'k'].includes(key)) ||
      (event.metaKey && event.altKey && ['i', 'j', 'c', 'u'].includes(key));
    if (blockedCombo || devtools) {
      event.preventDefault();
      event.stopPropagation();
      this.preventCopy(event, 'COPY');
    }
  }

  @HostListener('document:keyup', ['$event'])
  onKeyUp(event: KeyboardEvent): void {
    if (!this.session || (event.key !== 'PrintScreen' && !(event.metaKey && event.shiftKey))) return;
    // Best effort only: clears the clipboard and hides the content briefly.
    void navigator.clipboard?.writeText('').catch(() => undefined);
    this.raiseVeil();
  }

  @HostListener('document:paste', ['$event'])
  @HostListener('document:dragstart', ['$event'])
  @HostListener('document:selectstart', ['$event'])
  onBlockedInteraction(event: Event): void {
    if (this.session) event.preventDefault();
  }

  @HostListener('document:copy', ['$event'])
  onCopy(event: Event): void { this.guard(event, 'COPY'); }

  @HostListener('document:cut', ['$event'])
  onCut(event: Event): void { this.guard(event, 'CUT'); }

  @HostListener('document:contextmenu', ['$event'])
  onContextMenu(event: Event): void { this.guard(event, 'CONTEXT_MENU'); }

  private guard(event: Event, source: 'COPY' | 'CUT' | 'CONTEXT_MENU'): void {
    if (!this.session) return;
    event.preventDefault();
    this.preventCopy(event, source);
  }

  private raiseVeil(): void {
    this.veil = true;
    if (this.veilTimer !== null) clearTimeout(this.veilTimer);
    this.veilTimer = setTimeout(() => { this.veil = false; this.veilTimer = null; }, 2500);
  }

  private buildWatermark(text: string): string {
    const safe = text.replace(/[<>&"']/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="200"><text x="20" y="110" transform="rotate(-24 180 100)" font-family="sans-serif" font-size="15" fill="#1f2937" fill-opacity="0.09">${safe}</text></svg>`;
    return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
  }
}
