import { FormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';

import { MessageTiming } from '../../../core/services/guild-messages.service';
import { MessageScheduleFormComponent } from './message-schedule-form.component';
import { formatSaoPaulo, saoPauloInput } from './sao-paulo-time';

describe('MessageScheduleFormComponent', () => {
  function create(value: MessageTiming | null = null) {
    TestBed.configureTestingModule({ declarations: [MessageScheduleFormComponent], imports: [FormsModule] });
    const fixture = TestBed.createComponent(MessageScheduleFormComponent);
    fixture.componentRef.setInput('value', value);
    fixture.detectChanges();
    const saved: MessageTiming[] = [];
    fixture.componentInstance.save.subscribe(item => saved.push(item));
    return { form: fixture.componentInstance, saved };
  }

  it('requires what each repetition needs and sends only that', () => {
    const { form, saved } = create();
    form.timing = { ...form.timing, name: ' Aviso ', localTime: '10:00', recurrence: 'WEEKLY' };
    expect(form.valid).toBeFalse();
    form.toggleDay(5);
    form.toggleDay(1);
    form.submit();
    expect(saved).toEqual([{ name: 'Aviso', recurrence: 'WEEKLY', localDate: null, localTime: '10:00', weekdays: [1, 5], dayOfMonth: null }]);
    form.timing.recurrence = 'MONTHLY';
    form.timing.dayOfMonth = 32;
    expect(form.valid).toBeFalse();
    form.blocked = true;
    form.timing.dayOfMonth = 31;
    form.submit();
    expect(saved.length).toBe(1);
  });

  it('starts from the schedule being edited', () => {
    const { form } = create({ name: 'X', recurrence: 'ONCE', localDate: '2027-01-02', localTime: '10:00:00', weekdays: [], dayOfMonth: null });
    expect(form.timing.localTime).toBe('10:00');
    expect(form.timing.localDate).toBe('2027-01-02');
  });

  it('shows and suggests Brasília time regardless of the browser', () => {
    expect(formatSaoPaulo('2026-12-23T02:30:00Z')).toContain('22/12/2026, 23:30');
    expect(saoPauloInput(new Date('2026-12-23T02:30:00Z'))).toBe('2026-12-22T23:30');
  });
});
