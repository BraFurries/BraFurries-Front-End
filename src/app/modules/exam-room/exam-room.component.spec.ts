import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';

import { RecruitmentExamNoticesService } from '../../core/services/recruitment-exam-notices.service';
import { RecruitmentExamReviewService } from '../../core/services/recruitment-exam-review.service';
import { CandidateExam, ExamSession, RecruitmentExamService } from '../../core/services/recruitment-exam.service';
import { UserService } from '../../core/services/user.service';
import { ExamRoomComponent } from './exam-room.component';

describe('ExamRoomComponent', () => {
  let fixture: ComponentFixture<ExamRoomComponent>;
  let component: ExamRoomComponent;
  let api: jasmine.SpyObj<RecruitmentExamService>;
  let router: jasmine.SpyObj<Router>;

  const exam: CandidateExam = { applicationId: 100, stageId: 501, publicName: 'Prova objetiva', blocked: false, availability: 'AVAILABLE', attemptsUsed: 0, maxAttempts: 1,
    processTitle: 'Seleção Staff 2026', timeLimitSeconds: 1800, deadlineAt: '2026-12-31T23:00:00Z', hardDeadline: false, maxFocusLosses: 3, blockCopy: true };
  const session: ExamSession = {
    attemptId: 800, applicationId: 100, stageId: 501, attemptNumber: 1,
    status: 'STARTED', expiresAt: new Date(Date.now() + 120000).toISOString(), serverNow: new Date().toISOString(),
    maxFocusLosses: 3, blockCopy: true, focusLosses: 0,
    form: { questions: [{ id: 'q1', label: 'Qual opção?', type: 'SINGLE_CHOICE', required: true, options: [{ id: 'a', label: 'A' }], minValue: null, maxValue: null }] }
  };

  beforeEach(async () => {
    api = jasmine.createSpyObj('RecruitmentExamService',
      ['currentExams', 'start', 'draft', 'saveDraft', 'submit', 'integrityEvent', 'acknowledgeFocusWarning', 'ownScores', 'releasedScores']);
    api.currentExams.and.returnValue(of([exam]));
    api.start.and.returnValue(of(session));
    api.draft.and.returnValue(of({ attemptId: 800, revision: 0, savedAt: null, answers: {} }));
    api.ownScores.and.returnValue(of([]));
    api.releasedScores.and.returnValue(of([]));
    api.integrityEvent.and.returnValue(of({ eventId: 'e', status: 'STARTED', focusLosses: 0, maxFocusLosses: 3, blocked: false }));
    router = jasmine.createSpyObj('Router', ['navigate']);
    const notices = jasmine.createSpyObj('RecruitmentExamNoticesService', ['candidate', 'candidateRead']);
    notices.candidate.and.returnValue(of([]));
    const appeals = jasmine.createSpyObj('RecruitmentExamReviewService', ['candidateAppeal', 'candidateAppealStatus']);

    await TestBed.configureTestingModule({
      imports: [ExamRoomComponent],
      providers: [
        { provide: RecruitmentExamService, useValue: api },
        { provide: RecruitmentExamNoticesService, useValue: notices },
        { provide: RecruitmentExamReviewService, useValue: appeals },
        { provide: Router, useValue: router },
        { provide: UserService, useValue: { getUser: () => ({ id: 9, name: 'Fox' }) } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: (key: string) => (key === 'communityId' ? '10' : '100') } } } }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(ExamRoomComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('opens on a minimal start screen without the dashboard shell', () => {
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Prova objetiva');
    expect(text).toContain('Iniciar prova');
    expect(fixture.nativeElement.querySelector('nav, aside')).toBeNull();
    expect(text).toContain('Seleção Staff 2026');
    expect(text).toContain('30 minutos');
    expect(text).toContain('Regras da prova');
    expect(text).toContain('Ao atingir 3 saídas');
    expect(text).not.toContain('desativados');
    expect(api.start).not.toHaveBeenCalled();
  });

  it('starts only after the candidate confirms, then shows timer and watermark', () => {
    component.begin();
    fixture.detectChanges();
    expect(api.start).toHaveBeenCalledWith(10, 100, 501);
    expect(fixture.nativeElement.querySelector('[role="timer"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[style*="background-image"]')).not.toBeNull();
    expect(decodeURIComponent(component.watermark)).toContain('Fox');
  });

  it('blocks copy, paste, shortcuts and navigation while the attempt runs', () => {
    component.begin();
    fixture.detectChanges();
    const copy = new Event('copy', { cancelable: true });
    document.dispatchEvent(copy);
    expect(copy.defaultPrevented).toBeTrue();
    const paste = new Event('paste', { cancelable: true });
    document.dispatchEvent(paste);
    expect(paste.defaultPrevented).toBeTrue();
    const shortcut = new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, cancelable: true });
    document.dispatchEvent(shortcut);
    expect(shortcut.defaultPrevented).toBeTrue();
    expect(api.integrityEvent).toHaveBeenCalled();
    expect(component.canLeave()).toBeFalse();
  });

  it('does not interfere with the page before an attempt starts', () => {
    const copy = new Event('copy', { cancelable: true });
    document.dispatchEvent(copy);
    expect(copy.defaultPrevented).toBeFalse();
    expect(component.canLeave()).toBeTrue();
  });
});
