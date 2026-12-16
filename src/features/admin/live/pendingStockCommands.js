const pendingCommands = new Map();
const settledDefiniteErrors = new Map();
const settledSuccesses = new Map();
const listeners = new Set();

function keyFor(generation, variantId) {
  return `${generation}:${variantId}`;
}

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribePendingStockCommand(listener) {
  if (typeof listener !== 'function') return () => {};
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isUncertainInventoryError(err) {
  if (!err) return false;
  const code = err.code || err.data?.code;
  return err.status === 0 || err.status >= 500 || code === 'INVENTORY_CONCURRENT_CONFLICT';
}

export function getPendingStockCommand(generation, variantId) {
  if (!variantId) return null;
  return pendingCommands.get(keyFor(generation, variantId)) || null;
}

export function getPendingStockDefiniteError(generation, variantId) {
  if (!variantId) return null;
  return settledDefiniteErrors.get(keyFor(generation, variantId)) || null;
}

export function clearPendingStockDefiniteError(generation, variantId) {
  if (!variantId) return false;
  const key = keyFor(generation, variantId);
  if (!settledDefiniteErrors.has(key)) return false;
  settledDefiniteErrors.delete(key);
  notifyListeners();
  return true;
}

export function getPendingStockSuccess(generation, variantId) {
  if (!variantId) return null;
  return settledSuccesses.get(keyFor(generation, variantId)) || null;
}

export function clearPendingStockSuccess(generation, variantId, expectedOperationId) {
  if (!variantId) return false;
  const key = keyFor(generation, variantId);
  const current = settledSuccesses.get(key);
  if (!current) return false;
  if (expectedOperationId !== undefined && current.operationId !== expectedOperationId) {
    return false;
  }
  settledSuccesses.delete(key);
  notifyListeners();
  return true;
}

export function setPendingStockCommand(generation, variantId, command) {
  if (!variantId || !command) return;
  const key = keyFor(generation, variantId);
  settledDefiniteErrors.delete(key);
  settledSuccesses.delete(key);
  pendingCommands.set(key, { ...command });
  notifyListeners();
}

export function clearPendingStockCommand(generation, variantId, expectedOperationId) {
  if (!variantId) return false;
  const key = keyFor(generation, variantId);
  const current = pendingCommands.get(key);
  if (!current) return false;
  if (expectedOperationId !== undefined && current.operationId !== expectedOperationId) {
    return false;
  }
  pendingCommands.delete(key);
  notifyListeners();
  return true;
}

export function abandonPendingStockCommand(generation, variantId, expectedOperationId) {
  if (!variantId) return false;
  const key = keyFor(generation, variantId);
  const current = pendingCommands.get(key);
  if (!current || current.status === 'pending') return false;
  if (expectedOperationId !== undefined && current.operationId !== expectedOperationId) {
    return false;
  }
  pendingCommands.delete(key);
  settledDefiniteErrors.delete(key);
  settledSuccesses.delete(key);
  notifyListeners();
  return true;
}

export async function executePendingStockCommand({ generation, variantId, command, executor }) {
  if (!variantId || !command || typeof executor !== 'function') {
    throw new Error('Thiếu thông tin thao tác tồn kho.');
  }
  const key = keyFor(generation, variantId);
  const current = pendingCommands.get(key);
  if (current?.status === 'pending') {
    throw new Error('Thao tác tồn kho trước đó vẫn đang được xử lý.');
  }
  if (current?.status === 'uncertain' && current.operationId !== command.operationId) {
    throw new Error('Cần thử lại thao tác chưa rõ kết quả bằng cùng mã thao tác hoặc hủy thao tác cũ trước.');
  }

  settledDefiniteErrors.delete(key);
  settledSuccesses.delete(key);
  const snapshot = Object.freeze({
    operationId: command.operationId,
    mode: command.mode,
    delta: command.delta,
    reason: command.reason,
    status: 'pending',
    error: null,
  });
  pendingCommands.set(key, snapshot);
  notifyListeners();

  try {
    const result = await executor(snapshot);
    const live = pendingCommands.get(key);
    if (live && live.operationId === command.operationId) {
      pendingCommands.delete(key);
      settledDefiniteErrors.delete(key);
      settledSuccesses.set(
        key,
        Object.freeze({
          operationId: live.operationId,
          result,
        }),
      );
      notifyListeners();
    }
    return result;
  } catch (err) {
    const live = pendingCommands.get(key);
    if (live && live.operationId === command.operationId) {
      if (isUncertainInventoryError(err)) {
        pendingCommands.set(
          key,
          Object.freeze({
            operationId: live.operationId,
            mode: live.mode,
            delta: live.delta,
            reason: live.reason,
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
            operationId: live.operationId,
            mode: live.mode,
            delta: live.delta,
            reason: live.reason,
            error: err,
          }),
        );
      }
      notifyListeners();
    }
    throw err;
  }
}

export function clearPendingStockCommandsForOtherGenerations(activeGeneration) {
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

export function resetAllPendingStockCommands() {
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
