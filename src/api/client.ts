// UNIO API CLIENT
// The frontend communicates with the backend only through this file.
// Request format remains compatible with the existing Cloudflare Worker
// and Google Apps Script API.

import { toast } from '../lib/ui';

export class ApiError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

const API_URL = import.meta.env.VITE_API_URL as string;
const KEY = 'store.token';

export const session = {
  get: () => sessionStorage.getItem(KEY),
  set: (token: string) => sessionStorage.setItem(KEY, token),
  clear: () => sessionStorage.removeItem(KEY),
};

let onAuthLost: () => void = () => {};
let authLostNotified = false;

export const setAuthLostHandler = (handler: () => void) => {
  onAuthLost = handler;
};

const SAVED: Record<string, string> = {
  createProduct: 'Product added',
  updateProduct: 'Product saved',
  createCustomer: 'Customer added',
  createVendor: 'Vendor added',
  createUser: 'User added',
  reverseDocument: 'Reversed',
  updateSettings: 'Settings saved',
  createExpense: 'Expense saved',
  createExpenseCategory: 'Category added',
  createAccount: 'Account added',
  updateAccount: 'Account saved',
};

type ApiResponse<T> = {
  ok: boolean;
  code?: string;
  message?: string;
  data?: T;
};

// True when a write may already have been saved even though no success reply arrived.
// Keep the same requestKey in that case, so pressing Save again cannot record it twice.
const UNSURE = ['NETWORK', 'TIMEOUT', 'INVALID_RESPONSE', 'UPSTREAM_ERROR', 'UPSTREAM_NOT_JSON', 'SERVER_ERROR'];
export const mayHaveSaved = (e: unknown) =>
  e instanceof ApiError && (UNSURE.includes(e.code) || /^HTTP_5/.test(e.code));

function notifyAuthLost() {
  if (authLostNotified) return;

  authLostNotified = true;
  session.clear();
  onAuthLost();
}

export async function call<T = any>(
  action: string,
  payload: object = {},
  requestKey: string = crypto.randomUUID()
): Promise<T> {
  if (!API_URL) {
    throw new ApiError(
      'CONFIG',
      'The API address is not configured. Please contact your administrator.'
    );
  }

  const controller = new AbortController();
  const timeoutMs = 30000;

  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  let response: Response;
  let responseText: string;

  // 1. Send the request and receive the raw response.
  try {
    response = await fetch(API_URL, {
      method: 'POST',
      redirect: 'follow',
      credentials: 'omit',
      signal: controller.signal,
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action,
        payload,
        token: session.get(),
        requestKey,
        apiVersion: '1.0',
      }),
    });

    responseText = await response.text();
  } catch (error) {
    if (controller.signal.aborted) {
      throw new ApiError(
        'TIMEOUT',
        'The server took too long to respond. Check the transaction before trying again.'
      );
    }

    if (error instanceof TypeError) {
      throw new ApiError(
        'NETWORK',
        'Cannot reach the server. Check your internet connection and try again.'
      );
    }

    throw new ApiError(
      'NETWORK',
      'The request could not be completed. Check your connection and try again.'
    );
  } finally {
    clearTimeout(timer);
  }

  // 2. Parse JSON separately so invalid responses are not reported as network errors.
  let body: ApiResponse<T>;

  try {
    body = JSON.parse(responseText) as ApiResponse<T>;
  } catch {
    throw new ApiError(
      'INVALID_RESPONSE',
      'The server returned an unreadable response. Please contact your administrator.'
    );
  }

  // 3. Validate the response structure.
  if (!body || typeof body !== 'object' || typeof body.ok !== 'boolean') {
    throw new ApiError(
      'INVALID_RESPONSE',
      'The server response was incomplete or invalid.'
    );
  }

  // 4. Handle HTTP-level errors.
  if (!response.ok) {
    const code =
      typeof body.code === 'string'
        ? body.code
        : `HTTP_${response.status}`;

    const message =
      typeof body.message === 'string' && body.message.trim()
        ? body.message
        : `The server returned an HTTP ${response.status} error.`;

    throw new ApiError(code, message);
  }

  // 5. Handle application-level errors.
  if (!body.ok) {
    const code =
      typeof body.code === 'string' && body.code
        ? body.code
        : 'SERVER_ERROR';

    const message =
      typeof body.message === 'string' && body.message.trim()
        ? body.message
        : 'The server could not complete the request.';

    if (code === 'UNAUTHENTICATED' || code === 'SESSION_EXPIRED') {
      notifyAuthLost();
    }

    throw new ApiError(code, message);
  }

  // A successful authentication request can establish a new session.
  if (action === 'login') {
    authLostNotified = false;
  }

  // 6. Show success messages only after a confirmed successful response.
  if (SAVED[action]) {
    toast(SAVED[action]);
  }

  return body.data as T;
}
