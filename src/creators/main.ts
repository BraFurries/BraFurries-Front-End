import { bootstrapApplication } from '@angular/platform-browser';
import { CreatorsAppComponent } from './app/creators-app.component';
import { creatorsAppConfig } from './app/creators-app.config';

bootstrapApplication(CreatorsAppComponent, creatorsAppConfig)
  .catch(err => console.error(err));
