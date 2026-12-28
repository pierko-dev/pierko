import { Resolver } from 'pierko';

import { GetHealthAction } from './get-health.js';

export class HealthResolver extends Resolver() {
  getHealth = GetHealthAction;
}
