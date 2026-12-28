import { Action, Property, WithMethod, WithStatusCode } from 'pierko';

import { PageView } from '../../entities/analytics/page-view.js';

export class ListPageViewsAction extends Action.Returning(() => [PageView]) {
  @Property(() => String, { nullable: true })
  postId?: string | null;

  handle() {
    if (this.postId) {
      return PageView.find({ where: { postId: this.postId }, order: { createdAt: 'DESC' } });
    }

    return PageView.find({ order: { createdAt: 'DESC' } });
  }
}

export class RecordPageViewAction extends Action.Returning(() => PageView, WithMethod('POST'), WithStatusCode(201)) {
  @Property(() => String)
  postId!: string;

  @Property(() => String)
  path!: string;

  @Property(() => String, { nullable: true })
  referrer?: string | null;

  handle() {
    const view = PageView.create({
      postId: this.postId,
      path: this.path,
      referrer: this.referrer ?? null,
    });

    return view.save();
  }
}
