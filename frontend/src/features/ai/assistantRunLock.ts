// SPDX-License-Identifier: GPL-3.0-only

import { createContext } from 'react';

// The reason Execute is unavailable in this chat, or null. The panel sets it
// when the project is on another environment than the one the chat started in.
export const RunLockContext = createContext<string | null>(null);
