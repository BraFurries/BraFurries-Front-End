import { bootstrapApplication } from '@angular/platform-browser';
import { CoddyAppComponent } from './app/coddy-app.component';
import { coddyAppConfig } from './app/coddy-app.config';

bootstrapApplication(CoddyAppComponent, coddyAppConfig)
  .catch(err => console.error(err));
