import { z } from 'zod';

// Zod builds code from text for speed, which the page's security policy forbids. It decides
// when each schema is created, so this must be the first import in main.ts.
z.config({ jitless: true });
