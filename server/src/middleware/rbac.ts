import { Request, Response, NextFunction } from 'express';

type Role = 'admin' | 'pm' | 'dev' | 'agent';

/**
 * 角色鉴权中间件
 * @param allowedRoles 允许访问的角色列表
 */
export function requireRole(...allowedRoles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const userRole = req.user?.role;

    if (!userRole || !allowedRoles.includes(userRole as Role)) {
      return res.status(403).json({
        error: '权限不足',
        message: `此操作需要以下角色之一：${allowedRoles.join(', ')}`,
      });
    }

    next();
  };
}
