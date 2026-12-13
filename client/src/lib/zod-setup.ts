import { z } from 'zod';

// zod tests whether eval is allowed, which our content security policy reports. Must be imported first.
z.config({ jitless: true });
