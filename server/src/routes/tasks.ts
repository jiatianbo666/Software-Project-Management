import { Router } from 'express';
import { db } from '../db';
import { tasks, activities } from '../db/schema';
import { eq, and } from 'drizzle-orm';
import { requireAuth } from '../middleware/auth';
import { requireRole } from '../middleware/rbac';

const router = Router();

/**
 * 获取所有任务
 * GET /api/tasks
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const allTasks = await db.select().from(tasks);
    return res.json(allTasks);
  } catch (error) {
    console.error('Get tasks error:', error);
    return res.status(500).json({ error: '获取任务失败' });
  }
});

/**
 * 创建任务
 * POST /api/tasks
 */
router.post('/', requireAuth, async (req, res) => {
  const { projectId, title, descriptionMd, status, priority, assigneeType, assigneeId, estimatedHours, dueDate } = req.body;

  if (!projectId || !title) {
    return res.status(400).json({ error: '项目 ID 和标题为必填项' });
  }

  try {
    const [newTask] = await db.insert(tasks).values({
      projectId,
      title,
      descriptionMd,
      status: status || 'todo',
      priority: priority || 'p2',
      assigneeType,
      assigneeId,
      estimatedHours,
      dueDate,
      createdBy: req.user?.id,
    }).returning();

    // 记录活动
    await db.insert(activities).values({
      taskId: newTask.id,
      actorId: req.user?.id,
      action: 'task_created',
      details: { title: newTask.title },
    });

    return res.status(201).json(newTask);
  } catch (error) {
    console.error('Create task error:', error);
    return res.status(500).json({ error: '创建任务失败' });
  }
});

/**
 * 更新任务
 * PUT /api/tasks/:id
 */
router.put('/:id', requireAuth, async (req, res) => {
  const { id } = req.params;
  const updateData = req.body;

  try {
    // 检查权限：Dev 只能更新自己的任务（简化逻辑，实际应更严谨）
    if (req.user?.role === 'dev') {
      const [existingTask] = await db.select().from(tasks).where(eq(tasks.id, id));
      if (existingTask && existingTask.assigneeId !== req.user.id) {
        return res.status(403).json({ error: '权限不足，只能更新分配给自己的任务' });
      }
    }

    const [updatedTask] = await db.update(tasks)
      .set({ ...updateData, updatedAt: new Date() })
      .where(eq(tasks.id, id))
      .returning();

    if (!updatedTask) {
      return res.status(404).json({ error: '任务不存在' });
    }

    // 记录活动（如果状态变更）
    if (updateData.status) {
      await db.insert(activities).values({
        taskId: updatedTask.id,
        actorId: req.user?.id,
        action: 'status_change',
        details: { status: updatedTask.status },
      });
    }

    return res.json(updatedTask);
  } catch (error) {
    console.error('Update task error:', error);
    return res.status(500).json({ error: '更新任务失败' });
  }
});

/**
 * 删除任务
 * DELETE /api/tasks/:id
 */
router.delete('/:id', requireAuth, requireRole('admin', 'pm'), async (req, res) => {
  const { id } = req.params;

  try {
    const [deletedTask] = await db.delete(tasks).where(eq(tasks.id, id)).returning();
    if (!deletedTask) {
      return res.status(404).json({ error: '任务不存在' });
    }
    return res.json({ message: '任务已删除', id });
  } catch (error) {
    console.error('Delete task error:', error);
    return res.status(500).json({ error: '删除任务失败' });
  }
});

export default router;
