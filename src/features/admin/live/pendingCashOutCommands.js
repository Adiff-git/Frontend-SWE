const pendingCommands = new Map();
const settledDefiniteErrors = new Map();
const settledSuccesses = new Map();
const listeners = new Set();

function keyFor(generation, userId) {
  return `${generation}:${String(userId)}`;
}

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribePendingCashOutCommand(listener) {
  if (typeof listener !== 'function') return () => {};
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isUncertainCashOutError(err) {
  if (!err) return false;
  return err.status === 0 || err.status >= 500;
}

export function getPendingCashOutCommand(generation, userId) {
  if (userId === undefined || userId === null || userId === '') return null;
  return pendingCommands.get(keyFor(generation, userId)) || null;
}

export function getPendingCashOutDefiniteError(generation, userId) {
  if (userId === undefined || userId === null || userId === '') return null;
  return settledDefiniteErrors.get(keyFor(generation, userId)) || null;
}

export function clearPendingCashOutDefiniteError(generation, userId) {
  if (userId === undefined || userId === null || userId === '') return false;
  const key = keyFor(generation, userId);
  if (!settledDefiniteErrors.has(key)) return false;
  settledDefiniteErrors.delete(key);
  notifyListeners();
  return true;
}

export function getPendingCashOutSuccess(generation, userId) {
  if (userId === undefined || userId === null || userId === '') return null;
  return settledSuccesses.get(keyFor(generation, userId)) || null;
}

export function clearPendingCashOutSuccess(generation, userId, expectedKey) {
  if (userId === undefined || userId === null || userId === '') return false;
  const key = keyFor(generation, userId);
  const current = settledSuccesses.get(key);
  if (!current) return false;
  if (expectedKey !== undefined && current.idempotencyKey !== expectedKey) {
    return false;
  }
  settledSuccesses.delete(key);
  notifyListeners();
  return true;
}

export function abandonPendingCashOutCommand(generation, userId, expectedKey) {
  if (userId === undefined || userId === null || userId === '') return false;
  const key = keyFor(generation, userId);
  const current = pendingCommands.get(key);
  if (!current || current.status === 'pending') return false;
  if (expectedKey !== undefined && current.idempotencyKey !== expectedKey) {
    return false;
  }
  pendingCommands.delete(key);
  settledDefiniteErrors.delete(key);
  settledSuccesses.delete(key);
  notifyListeners();
  return true;
}

export async function executePendingCashOutCommand({ generation, userId, command, executor }) {
  if (userId === undefined || userId === null || !command || typeof executor !== 'function') {
    throw new Error('Thiếu thông tin thao tác rút tiền mặt.');
  }
  const key = keyFor(generation, userId);
  const current = pendingCommands.get(key);
  if (current?.status === 'pending') {
    throw new Error('Giao dịch rút tiền mặt trước đó vẫn đang được xử lý.');
  }
  if (current?.status === 'uncertain' && current.idempotencyKey !== command.idempotencyKey) {
    throw new Error('Cần thử lại giao dịch chưa rõ kết quả bằng cùng Idempotency-Key hoặc hủy thao tác cũ trước.');
  }

  settledDefiniteErrors.delete(key);
  settledSuccesses.delete(key);
  const snapshot = Object.freeze({
    idempotencyKey: command.idempotencyKey,
    amountVnd: command.amountVnd,
    note: command.note,
    status: 'pending',
    error: null,
  });
  pendingCommands.set(key, snapshot);
  notifyListeners();

  try {
    const result = await executor(snapshot);
    const live = pendingCommands.get(key);
    if (live && live.idempotencyKey === command.idempotencyKey) {
      pendingCommands.delete(key);
      settledDefiniteErrors.delete(key);
      settledSuccesses.set(
        key,
        Object.freeze({
          idempotencyKey: live.idempotencyKey,
          result,
        }),
      );
      notifyListeners();
    }
    return result;
  } catch (err) {
    const live = pendingCommands.get(key);
    if (live && live.idempotencyKey === command.idempotencyKey) {
      if (isUncertainCashOutError(err)) {
        pendingCommands.set(
          key,
          Object.freeze({
            idempotencyKey: live.idempotencyKey,
            amountVnd: live.amountVnd,
            note: live.note,
            status: 'uncertain',
            error: err,
          }),
        );
      } else {
        pendingCommands.delete(key);
        settledSuccesses.delete(key);
        settledDefiniteErrors.set(
          key,
          Object.freeze({
            idempotencyKey: live.idempotencyKey,
            amountVnd: live.amountVnd,
            note: live.note,
            error: err,
          }),
        );
      }
      notifyListeners();
    }
    throw err;
  }
}

export function clearPendingCashOutCommandsForOtherGenerations(activeGeneration) {
  const prefix = `${activeGeneration}:`;
  let changed = false;
  for (const key of pendingCommands.keys()) {
    if (!key.startsWith(prefix)) {
      pendingCommands.delete(key);
      changed = true;
    }
  }
  for (const key of settledDefiniteErrors.keys()) {
    if (!key.startsWith(prefix)) {
      settledDefiniteErrors.delete(key);
      changed = true;
    }
  }
  for (const key of settledSuccesses.keys()) {
    if (!key.startsWith(prefix)) {
      settledSuccesses.delete(key);
      changed = true;
    }
  }
  if (changed) notifyListeners();
}

export function resetAllPendingCashOutCommands() {
  if (
    pendingCommands.size === 0 &&
    settledDefiniteErrors.size === 0 &&
    settledSuccesses.size === 0
  ) {
    return;
  }
  pendingCommands.clear();
  settledDefiniteErrors.clear();
  settledSuccesses.clear();
  notifyListeners();
}
