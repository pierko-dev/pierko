import { Action, WithCacheControl } from 'pierko';

import { HealthStatus } from '../../objects/health-status.js';
import { users } from '../../store/users.js';

export class GetHealthAction extends Action.Returning(() => HealthStatus, WithCacheControl({ noStore: true })) {
  handle() {
    return HealthStatus.create({ ok: true, userCount: users.size });
  }
}
