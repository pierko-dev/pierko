import { Resolver } from 'pierko';

import {
  AddTaskAction,
  ArchiveTaskAction,
  FetchTaskAction,
  FetchTasksAction,
  ReplaceTaskAction,
  SearchTasksAction,
} from './task.actions.js';
import { Task } from './task.entity.js';

export class TaskResolver extends Resolver(() => Task) {
  fetchTasks = FetchTasksAction;
  searchTasks = SearchTasksAction;
  fetchTask = FetchTaskAction;
  addTask = AddTaskAction;
  replaceTask = ReplaceTaskAction;
  archiveTask = ArchiveTaskAction;
}
