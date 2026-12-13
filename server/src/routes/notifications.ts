import { Router } from 'express';
import { notFound } from '../errors';
import { currentUser, idParam, requireAuth } from '../middleware';
import { Notification } from '../models';
import { pageParams, paginated } from '../services/common';
import { toNotification } from '../services/serializers';

export function notificationsRouter() {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res) => {
    const filter = { user: currentUser(req)._id };
    const { page, limit, skip } = pageParams(req, 15);
    const [items, total] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
      Notification.countDocuments(filter),
    ]);
    res.json(paginated(items.map(toNotification), total, page, limit));
  });

  router.get('/unread-count', async (req, res) => {
    const count = await Notification.countDocuments({ user: currentUser(req)._id, readAt: null });
    res.json({ count });
  });

  router.post('/read-all', async (req, res) => {
    await Notification.updateMany({ user: currentUser(req)._id, readAt: null }, { readAt: new Date() });
    res.status(204).end();
  });

  router.post('/:id/read', async (req, res) => {
    const result = await Notification.updateOne(
      { _id: idParam(req), user: currentUser(req)._id },
      { readAt: new Date() },
    );
    if (!result.matchedCount) throw notFound('That notification');
    res.status(204).end();
  });

  router.delete('/:id', async (req, res) => {
    const result = await Notification.deleteOne({ _id: idParam(req), user: currentUser(req)._id });
    if (!result.deletedCount) throw notFound('That notification');
    res.status(204).end();
  });

  router.delete('/', async (req, res) => {
    await Notification.deleteMany({ user: currentUser(req)._id });
    res.status(204).end();
  });

  return router;
}
