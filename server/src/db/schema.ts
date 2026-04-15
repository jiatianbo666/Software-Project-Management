import { pgTable, uuid, varchar, text, timestamp, pgEnum, jsonb, decimal, integer, date } from 'drizzle-orm/pg-core';

// 枚举定义
export const userRoleEnum = pgEnum('user_role', ['admin', 'pm', 'dev', 'agent']);
export const taskStatusEnum = pgEnum('task_status', ['todo', 'in_progress', 'blocked', 'in_review', 'done']);
export const taskPriorityEnum = pgEnum('task_priority', ['p0', 'p1', 'p2', 'p3']);
export const assigneeTypeEnum = pgEnum('assignee_type', ['human', 'agent']);

// 1. 用户表
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 100 }).notNull(),
  email: varchar('email', { length: 255 }).unique().notNull(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  avatarUrl: varchar('avatar_url', { length: 500 }),
  role: userRoleEnum('role').default('dev'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// 2. 会话表 (用于 Redis 之外的持久化备份或管理)
export const sessions = pgTable('sessions', {
  id: varchar('id', { length: 255 }).primaryKey(),
  userId: uuid('user_id').references(() => users.id).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// 3. 项目表
export const projects = pgTable('projects', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 200 }).notNull(),
  description: text('description'),
  ownerId: uuid('owner_id').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// 4. 任务表
export const tasks = pgTable('tasks', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').references(() => projects.id).notNull(),
  title: varchar('title', { length: 500 }).notNull(),
  descriptionMd: text('description_md'),
  status: taskStatusEnum('status').default('todo'),
  priority: taskPriorityEnum('priority').default('p2'),
  assigneeType: assigneeTypeEnum('assignee_type'),
  assigneeId: uuid('assignee_id'), // 关联 users 或 agents 的 ID
  labels: jsonb('labels').default('[]'),
  estimatedHours: decimal('estimated_hours', { precision: 5, scale: 1 }),
  dueDate: date('due_date'),
  sortOrder: integer('sort_order').default(0),
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 5. 智能体表
export const agents = pgTable('agents', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 100 }).notNull(),
  type: varchar('type', { length: 50 }).notNull(), // e.g., 'coder', 'reviewer'
  capabilities: jsonb('capabilities').default('[]'),
  mcpConfig: jsonb('mcp_config'), // MCP 协议配置
  status: varchar('status', { length: 20 }).default('idle'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// 6. 评论表
export const comments = pgTable('comments', {
  id: uuid('id').primaryKey().defaultRandom(),
  taskId: uuid('task_id').references(() => tasks.id).notNull(),
  userId: uuid('user_id').references(() => users.id).notNull(),
  content: text('content').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// 7. 活动记录表
export const activities = pgTable('activities', {
  id: uuid('id').primaryKey().defaultRandom(),
  taskId: uuid('task_id').references(() => tasks.id),
  actorId: uuid('actor_id').references(() => users.id),
  action: varchar('action', { length: 100 }).notNull(), // e.g., 'status_change'
  details: jsonb('details'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// 8. 工作流定义表
export const workflows = pgTable('workflows', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').references(() => projects.id).notNull(),
  name: varchar('name', { length: 200 }).notNull(),
  definitionYaml: text('definition_yaml').notNull(), // YAML 定义存为 text
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// 9. 工作流运行记录表
export const workflowRuns = pgTable('workflow_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  workflowId: uuid('workflow_id').references(() => workflows.id).notNull(),
  status: varchar('status', { length: 20 }).default('pending'),
  logs: text('logs'),
  startedAt: timestamp('started_at', { withTimezone: true }),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
});
