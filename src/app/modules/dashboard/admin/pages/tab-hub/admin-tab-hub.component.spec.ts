import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AdminTabHubComponent, AdminTabHubData } from './admin-tab-hub.component';

@Component({ standalone: true, template: '<p id="first-page">first</p>' })
class FirstStub {}

@Component({ standalone: true, template: '<p id="second-page">second</p>' })
class SecondStub {}

const hub: AdminTabHubData = {
  title: 'Seção', subtitle: 'Descrição da seção', navLabel: 'Sub-abas',
  tabs: [{ path: 'primeira', label: 'Primeira', icon: '1' }, { path: 'segunda', label: 'Segunda', icon: '2' }]
};

describe('AdminTabHubComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([
        {
          path: 'secao', component: AdminTabHubComponent, data: { hub }, children: [
            { path: '', redirectTo: 'primeira', pathMatch: 'full' },
            { path: 'primeira', component: FirstStub },
            { path: 'segunda', component: SecondStub }
          ]
        },
        { path: 'legado', redirectTo: 'secao/segunda', pathMatch: 'full' }
      ])]
    });
  });

  it('renders the configured header and opens the first tab by default', async () => {
    const harness = await RouterTestingHarness.create('/secao');
    const root: HTMLElement = harness.routeNativeElement!;
    expect(TestBed.inject(Router).url).toBe('/secao/primeira');
    expect(root.textContent).toContain('Seção');
    expect(root.textContent).toContain('Descrição da seção');
    expect(root.querySelector('#first-page')).toBeTruthy();
    expect(root.querySelector('a[href="/secao/primeira"]')?.getAttribute('aria-current')).toBe('page');
    expect(root.querySelector('a[href="/secao/segunda"]')).toBeTruthy();
  });

  it('keeps legacy links working through redirects', async () => {
    const harness = await RouterTestingHarness.create('/legado');
    expect(TestBed.inject(Router).url).toBe('/secao/segunda');
    expect(harness.routeNativeElement!.querySelector('#second-page')).toBeTruthy();
  });
});
