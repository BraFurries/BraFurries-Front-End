import { TestBed } from '@angular/core/testing';
import { UnsavedChangesDialogComponent } from './unsaved-changes-dialog.component';

describe('UnsavedChangesDialogComponent', () => {
  function create() {
    TestBed.configureTestingModule({ declarations: [UnsavedChangesDialogComponent] });
    const fixture = TestBed.createComponent(UnsavedChangesDialogComponent);
    const events: string[] = [];
    fixture.componentInstance.keep.subscribe(() => events.push('keep'));
    fixture.componentInstance.discard.subscribe(() => events.push('discard'));
    fixture.detectChanges();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    return { fixture, events, dialog };
  }

  it('opens as a modal and offers both choices', () => {
    const { events, dialog, fixture } = create();
    expect(dialog.matches(':modal')).toBeTrue();
    dialog.querySelectorAll('button').forEach(button => button.click());
    expect(events).toEqual(['discard', 'keep']);
    fixture.destroy();
    expect(dialog.open).toBeFalse();
  });

  it('keeps the draft on Esc, and waits while something is being saved', () => {
    const { fixture, events, dialog } = create();
    const cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBeTrue();
    expect(events).toEqual(['keep']);
    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(events).toEqual(['keep']);
    expect(Array.from(dialog.querySelectorAll('button')).every(button => button.disabled)).toBeTrue();
  });
});
