import { Router } from 'express';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { Redis } from 'ioredis';
import { db } from '../db';
import { users } from '../db/schema';
import { eq } from 'drizzle-orm';

const router = Router();
const redis = new Redis(process.env.REDIS_URL!);
const SESSION_TTL = 60 * 60 * 24 * 7; // 7 天

/**
 * 用户注册
 * POST /api/auth/register
 */
router.post('/register', async (req, res) => {
  const { email, password, name } = req.body;

  if (!email || !password || !name) {
    return res.status(400).json({ error: '请填写完整注册信息' });
  }

  try {
    // 检查邮箱是否已存在
    const existing = await db.select().from(users).where(eq(users.email, email));
    if (existing.length > 0) {
      return res.status(409).json({ error: '该邮箱已被注册' });
    }

    // 密码哈希
    const passwordHash = await bcrypt.hash(password, 12);

    // 插入新用户
    const [user] = await db.insert(users).values({
      email,
      passwordHash,
      name,
      role: 'dev', // 默认角色为开发者
    }).returning({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
    });

    return res.status(201).json(user);
  } catch (error) {
    console.error('Register error:', error);
    return res.status(500).json({ error: '注册失败' });
  }
});

/**
 * 用户登录
 * POST /api/auth/login
 */
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: '请输入邮箱和密码' });
  }

  try {
    // 查找用户
    const [user] = await db.select().from(users).where(eq(users.email, email));
    if (!user) {
      return res.status(401).json({ error: '邮箱或密码错误' });
    }

    // 验证密码
    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: '邮箱或密码错误' });
    }

    // 生成 Session ID
    const sessionId = crypto.randomUUID();

    // 存入 Redis
    await redis.set(
      `session:${sessionId}`,
      JSON.stringify({ userId: user.id, role: user.role }),
      'EX',
      SESSION_TTL
    );

    // 设置 Cookie
    res.cookie('session', sessionId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: SESSION_TTL * 1000,
      path: '/',
    });

    // 返回用户信息（不含密码哈希）
    const { passwordHash, ...safeUser } = user;
    return res.json(safeUser);
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: '登录失败' });
  }
});

/**
 * 用户登出
 * POST /api/auth/logout
 */
router.post('/logout', async (req, res) => {
  const sessionId = req.cookies?.session;
  if (sessionId) {
    await redis.del(`session:${sessionId}`);
  }
  res.clearCookie('session');
  return res.json({ message: '登出成功' });
});

/**
 * 获取当前用户信息
 * GET /api/auth/me
 */
router.get('/me', async (req, res) => {
  const sessionId = req.cookies?.session;
  if (!sessionId) {
    return res.status(401).json({ error: '未登录' });
  }

  const sessionData = await redis.get(`session:${sessionId}`);
  if (!sessionData) {
    return res.status(401).json({ error: '会话已过期' });
  }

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

  return res.json(user);
});

export default router;
