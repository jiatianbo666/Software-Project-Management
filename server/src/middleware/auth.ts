import { Request, Response, NextFunction } from 'express';
import { Redis } from 'ioredis';
import { db } from '../db';
import { users } from '../db/schema';
import { eq } from 'drizzle-orm';

const redis = new Redis(process.env.REDIS_URL!);

// 扩展 Express Request 类型以包含用户信息
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        name: string;
        email: string;
        role: 'admin' | 'pm' | 'dev' | 'agent';
        avatarUrl?: string | null;
      };
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const sessionId = req.cookies?.session;

  if (!sessionId) {
    return res.status(401).json({ error: '未登录，请先登录' });
  }

  const sessionData = await redis.get(`session:${sessionId}`);

  if (!sessionData) {
    return res.status(401).json({ error: '会话已过期，请重新登录' });
  }

  try {
    const { userId } = JSON.parse(sessionData);
    const [user] = await db.select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      avatarUrl: users.avatarUrl,
    }).from(users).where(eq(users.id, userId));

    if (!user) {
      return res.status(401).json({ error: '用户不存在' });
    }

    // 将用户信息挂载到请求对象
    req.user = user as any;
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    return res.status(500).json({ error: '服务器内部错误' });
  }
}
