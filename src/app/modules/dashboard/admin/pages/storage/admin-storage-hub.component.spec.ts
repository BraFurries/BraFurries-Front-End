import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AdminStorageHubComponent } from './admin-storage-hub.component';

@Component({ standalone: true, template: '<p id="r2-page">r2</p>' })
class R2Stub {}

@Component({ standalone: true, template: '<p id="drive-page">drive</p>' })
class DriveStub {}

describe('AdminStorageHubComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([
        {
          path: 'armazenamento', component: AdminStorageHubComponent, children: [
            { path: '', redirectTo: 'r2', pathMatch: 'full' },
            { path: 'r2', component: R2Stub },
            { path: 'google-drive', component: DriveStub }
          ]
        },
        { path: 'google-drive', redirectTo: 'armazenamento/google-drive', pathMatch: 'full' }
      ])]
    });
  });

  it('opens R2 by default and exposes both providers as sub-tabs', async () => {
    const harness = await RouterTestingHarness.create('/armazenamento');
    const root: HTMLElement = harness.routeNativeElement!;
    expect(TestBed.inject(Router).url).toBe('/armazenamento/r2');
    expect(root.querySelector('#r2-page')).toBeTruthy();
    expect(root.querySelector('a[href="/armazenamento/r2"]')?.getAttribute('aria-current')).toBe('page');
    expect(root.querySelector('a[href="/armazenamento/google-drive"]')).toBeTruthy();
  });

  it('keeps the legacy Google Drive link working', async () => {
    const harness = await RouterTestingHarness.create('/google-drive');
    expect(TestBed.inject(Router).url).toBe('/armazenamento/google-drive');
    expect(harness.routeNativeElement!.querySelector('#drive-page')).toBeTruthy();
  });
});
