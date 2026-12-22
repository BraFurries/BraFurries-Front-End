import { environment as baseEnv } from './environment.common';

export const environment = {
  ...baseEnv,
  production: false,
  apiBaseUrl: 'http://localhost:8080',
  brafurriesSiteUrl: 'http://localhost:4200',
  coddySiteUrl: 'http://localhost:4300',
};
