import { Resolver, WithPath } from 'pierko';

import { ListPageViewsAction, RecordPageViewAction } from './actions.js';

export class AnalyticsResolver extends Resolver(WithPath('/analytics/page-views')) {
  listPageViews = ListPageViewsAction;
  recordPageView = RecordPageViewAction;
}
