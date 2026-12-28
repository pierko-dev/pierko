import { Action, NotFoundError, Property, WithPath, WithStatusCode } from 'pierko';

import { Task } from './task.entity.js';

/**
 * Recognized as a query (`GET /api/v1/task`) because `defaults.conventions.queryKeywords`
 * includes `'fetch'`.
 */
export class FetchTasksAction extends Action.Returning(() => [Task]) {
  @Property(() => Boolean, { nullable: true })
  includeArchived?: boolean | null;

  handle() {
    if (this.includeArchived) {
      return Task.find({ order: { createdAt: 'ASC' } });
    }

    return Task.find({ where: { archived: false }, order: { createdAt: 'ASC' } });
  }
}

/**
 * Recognized as a query (`GET /api/v1/task/search?q=...`) because `queryKeywords` includes `'search'`.
 */
export class SearchTasksAction extends Action.Returning(() => [Task], WithPath('/search')) {
  @Property(() => String)
  q!: string;

  async handle() {
    const tasks = await Task.find({ order: { createdAt: 'ASC' } });
    const term = this.q.toLowerCase();

    return tasks.filter((task) => task.title.toLowerCase().includes(term));
  }
}

/**
 * Because `defaults.conventions.inferIdPath` is `false`, declaring `id` does NOT
 * automatically infer `/:id` — instead this route mounts at `GET /api/v1/task/by-id?id=...`.
 */
export class FetchTaskAction extends Action.Returning(() => Task, WithPath('/by-id')) {
  @Property(() => String)
  id!: string;

  async handle() {
    const task = await Task.findOneBy({ id: this.id });

    if (!task) {
      throw new NotFoundError(`Task "${this.id}" not found`);
    }

    return task;
  }
}

/**
 * Recognized as `POST /api/v1/task` (`Mutation.addTask`) via custom `mutationMethods: { add: 'POST' }`.
 */
export class AddTaskAction extends Action.Returning(() => Task, WithStatusCode(201)) {
  @Property(() => String)
  title!: string;

  handle() {
    const task = Task.create({ title: this.title, done: false, archived: false });

    return task.save();
  }
}

/**
 * Recognized as `PUT /api/v1/task/:id` (`Mutation.replaceTask`) via `mutationMethods: { replace: 'PUT' }`.
 * Explicit `WithPath('/:id')` is required because `inferIdPath` is `false`.
 */
export class ReplaceTaskAction extends Action.Returning(() => Task, WithPath('/:id')) {
  @Property(() => String)
  id!: string;

  @Property(() => String)
  title!: string;

  @Property(() => Boolean, { defaultValue: false })
  done!: boolean;

  async handle() {
    const task = await Task.findOneBy({ id: this.id });

    if (!task) {
      throw new NotFoundError(`Task "${this.id}" not found`);
    }

    task.title = this.title;
    task.done = this.done;
    return task.save();
  }
}

/**
 * Recognized as `POST /api/v1/task/:id/archive` via `mutationMethods: { archive: 'POST' }`.
 */
export class ArchiveTaskAction extends Action.Returning(() => Task, WithPath('/:id/archive')) {
  @Property(() => String)
  id!: string;

  async handle() {
    const task = await Task.findOneBy({ id: this.id });

    if (!task) {
      throw new NotFoundError(`Task "${this.id}" not found`);
    }

    task.archived = true;
    return task.save();
  }
}
