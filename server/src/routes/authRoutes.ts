import { Router, Request, Response } from 'express';
import { getAuth as getClerkAuth, requireAuth } from '@clerk/express';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import '../config/firebaseAdmin';
import { provisionCurrentUser } from '../controllers/profileController';

const router = Router();

router.post('/provision', requireAuth(), provisionCurrentUser);

router.post('/firebase-token', requireAuth(), async (req: Request, res: Response) => {
  try {
    const { userId } = getClerkAuth(req);
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const token = await getAdminAuth().createCustomToken(userId);
    return res.json({ token });
  } catch (error) {
    console.error('Failed to mint Firebase custom token:', error);
    return res.status(500).json({ error: 'Failed to mint Firebase authentication token' });
  }
});

export default router;

