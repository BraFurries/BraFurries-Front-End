import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { CreatorsRedirectComponent } from './creators-redirect.component';

describe('CreatorsRedirectComponent', () => {
  const targets: Record<string, string> = {
    '/painel/creators': '/estudio',
    '/painel/creators/producao/dados': '/estudio/producao/dados',
    '/painel/creators/pedido/11?x=1': '/estudio/pedido/11?x=1'
  };
  Object.entries(targets).forEach(([from, to]) => it(`sends ${from} to ${to} on the Creators site`, () => {
    TestBed.configureTestingModule({
      imports: [CreatorsRedirectComponent],
      providers: [{ provide: Router, useValue: { url: from } }]
    });
    const fixture = TestBed.createComponent(CreatorsRedirectComponent);
    const redirect = spyOn(fixture.componentInstance as any, 'redirect');
    fixture.detectChanges();
    expect(redirect).toHaveBeenCalledOnceWith(environment.creatorsSiteUrl + to);
  }));
});
