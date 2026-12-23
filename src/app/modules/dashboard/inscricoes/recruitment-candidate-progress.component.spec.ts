import { CommonModule } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { OwnRecruitmentApplication, OwnRecruitmentStage } from '../../../core/services/recruitment-tracking.service';
import { RecruitmentCandidateProgressComponent } from './recruitment-candidate-progress.component';

describe('RecruitmentCandidateProgressComponent', () => {
  const stage = (position: number, publicName: string, stageType: string, status: OwnRecruitmentStage['status']): OwnRecruitmentStage =>
    ({ position, publicName, stageType, status, completedAt: status === 'APPROVED' ? '2026-12-20T12:00:00Z' : null });

  function render(publicStatus: OwnRecruitmentApplication['publicStatus'], ...stages: OwnRecruitmentStage[]) {
    TestBed.configureTestingModule({ declarations: [RecruitmentCandidateProgressComponent], imports: [CommonModule] });
    const fixture = TestBed.createComponent(RecruitmentCandidateProgressComponent);
    fixture.componentRef.setInput('application', { id: 1, processId: 2, processTitle: 'Staff', submittedAt: '2026-12-19T12:00:00Z', publicStatus, stages });
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows in which stage the application ended and which ones never happened', () => {
    const root = render('REJECTED', stage(1, 'Inscrição', 'APPLICATION', 'APPROVED'), stage(2, 'Conhecimentos gerais', 'AUTO_EVALUATION', 'REJECTED'),
      stage(3, 'Entrevista', 'INTERVIEW', 'NOT_REACHED'));
    const items = Array.from(root.querySelectorAll('li')).map(item => item.textContent);
    expect(root.textContent).toContain('encerrada na etapa 2 de 3: Conhecimentos gerais');
    expect(items[0]).toContain('Aprovado(a)');
    expect(items[0]).toContain('concluída em 20/12/2026');
    expect(items[1]).toContain('Prova');
    expect(items[1]).toContain('Não aprovado(a)');
    expect(items[2]).toContain('Não realizada');
  });

  it('marks the current stage and says whether there is something to do', () => {
    const root = render('RECEIVED', stage(1, 'Inscrição', 'APPLICATION', 'APPROVED'), stage(2, 'Avaliação', 'HUMAN_EVALUATION', 'IN_REVIEW'),
      stage(3, 'Entrevista', 'INTERVIEW', 'UPCOMING'));
    expect(root.querySelector('[aria-current=step]')?.textContent).toContain('Em análise');
    expect(root.textContent).toContain('Você está na etapa 2 de 3: Avaliação');
    expect(root.textContent).toContain('não precisa fazer nada agora');
  });

  it('stays out of the way with an API that sends no stages', () => {
    TestBed.configureTestingModule({ declarations: [RecruitmentCandidateProgressComponent], imports: [CommonModule] });
    const fixture = TestBed.createComponent(RecruitmentCandidateProgressComponent);
    fixture.componentRef.setInput('application', { id: 1, processId: 2, processTitle: 'Staff', submittedAt: '', publicStatus: 'RECEIVED' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent.trim()).toBe('');
  });
});
