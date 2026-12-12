'use client';

import { createApiClient } from '@abarhost/api-client';

export const browserApi = createApiClient({ baseUrl: '/backend' });
