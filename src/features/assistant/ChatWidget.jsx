import { useCallback, useContext, useEffect, useId, useRef, useState } from 'react'
import { QueryClientContext } from '@tanstack/react-query'
import { IconArrowDown, IconArrowsMaximize, IconArrowsMinimize, IconRefresh, IconSparkles, IconX } from '@tabler/icons-react'
import { Link, useNavigate } from 'react-router-dom'
import Button from '../../components/Button'
import ProductLink from '../customer/products/ProductLink'
import useAuth from '../../hooks/useAuth'
import {
  executePendingAction,
  formatVndPrice,
  isMockAssistantEnabled,
  MAX_CHAT_HISTORY_MESSAGES,
  MAX_CHAT_MESSAGE_LENGTH,
  sendAssistantMessage,
} from './assistantApi'
import { renderFormattedMessage } from './formatMessage'
import './ChatWidget.css'

const STORAGE_PREFIX = 'chamtech:assistant:'

function getStorageKey(userId) {
  return `${STORAGE_PREFIX}${userId ?? 'guest'}`
}

function loadStoredConversation(userId) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    const raw = window.localStorage.getItem(getStorageKey(userId))
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || !Array.isArray(parsed.messages) || !Array.isArray(parsed.history)) return null
    return {
      messages: parsed.messages,
      history: parsed.history,
      sessionId: typeof parsed.sessionId === 'string' ? parsed.sessionId : null,
    }
  } catch {
    return null
  }
}

function saveStoredConversation(userId, state) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    if (state.messages.length === 0 && !state.sessionId) {
      window.localStorage.removeItem(getStorageKey(userId))
      return
    }
    window.localStorage.setItem(getStorageKey(userId), JSON.stringify(state))
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

const QUICK_PROMPTS = [
  'Laptop lập trình dưới 15 triệu',
  'Tìm sạc nhanh Samsung 45W',
  'Tư vấn tai nghe chống ồn',
]

function getAvailabilityLabel(availability) {
  if (!availability || !availability.status) return null
  if (availability.status === 'IN_STOCK') return 'Còn hàng'
  if (availability.status === 'OUT_OF_STOCK') return 'Hết hàng'
  return availability.status
}

function getPlaceOrderLabel(action) {
  const payload = action?.payload
  if (!payload?.items?.length) return 'Đi tới thanh toán'
  return payload.paymentMethodCode === 'VNPAY' ? 'Thanh toán qua VNPAY' : 'Đặt hàng'
}

const vnd = (value) => {
  if (value === null || value === undefined || value === '') return null
  const amount = Number(value)
  return Number.isFinite(amount) ? `${amount.toLocaleString('vi-VN')}₫` : null
}

// Everything the order will use, so the customer can check it before confirming.
function OrderDetails({ details }) {
  if (!details || typeof details !== 'object') return null
  const rows = [
    ['Giao tới', details.address, details.addressIsNew ? 'Địa chỉ mới' : null],
    ['Thanh toán', details.paymentMethod],
    ['Điểm', Number(details.pointsToUse) > 0 ? `Dùng ${Number(details.pointsToUse).toLocaleString('vi-VN')} điểm` : 'Không dùng'],
    ['Voucher', details.voucher ? `${details.voucher}${vnd(details.voucherDiscountVnd) ? ` (−${vnd(details.voucherDiscountVnd)})` : ''}` : 'Không dùng'],
    ['Tạm tính', vnd(details.subtotalVnd)],
    ['Phí vận chuyển', vnd(details.shippingFeeVnd)],
  ].filter(([, value]) => value)
  const total = vnd(details.estimatedTotalVnd)
  return (
    <div className="chat-widget__order-details">
      <dl>
        {rows.map(([label, value, badge]) => (
          <div key={label} className="chat-widget__order-row">
            <dt>{label}</dt>
            <dd>
              {value}
              {badge && <span className="chat-widget__order-badge">{badge}</span>}
            </dd>
          </div>
        ))}
        {total && (
          <div className="chat-widget__order-row chat-widget__order-row--total">
            <dt>Tổng dự kiến</dt>
            <dd>{total}</dd>
          </div>
        )}
      </dl>
      <p className="chat-widget__order-hint">
        Kiểm tra lại thông tin. Muốn đổi địa chỉ, thanh toán, điểm hay voucher, hãy nhắn cho trợ lý trước khi xác nhận.
      </p>
    </div>
  )
}

function getActionLabel(actionType) {
  if (actionType === 'ADD_TO_CART') return 'Thêm vào giỏ'
  if (actionType === 'APPLY_VOUCHER') return 'Áp dụng voucher'
  if (actionType === 'PLACE_ORDER') return 'Đặt hàng & Thanh toán'
  return 'Xác nhận'
}

// Firefox/Safari lack `field-sizing: content`, so grow the textarea by hand there.
function growInput(element) {
  if (!element || (typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content'))) return
  element.style.height = 'auto'
  element.style.height = `${Math.min(element.scrollHeight, 120)}px`
}

function ChatWidget() {
  const { user, generation } = useAuth()
  const navigate = useNavigate()
  const queryClient = useContext(QueryClientContext)
  const mockMode = isMockAssistantEnabled()

  const initialStored = loadStoredConversation(user?.id)

  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState(() => initialStored?.messages ?? [])
  const [history, setHistory] = useState(() => initialStored?.history ?? [])
  const [sessionId, setSessionId] = useState(() => initialStored?.sessionId ?? null)
  const [draft, setDraft] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [streamingDraft, setStreamingDraft] = useState('')
  const [failedTurn, setFailedTurn] = useState(null)
  const [actionStates, setActionStates] = useState({})
  const [batchRunningId, setBatchRunningId] = useState(null)
  const [isNearBottom, setIsNearBottom] = useState(true)
  const [isExpanded, setIsExpanded] = useState(false)
  const [checkoutOnlyNewItem, setCheckoutOnlyNewItem] = useState(true)

  const panelId = useId()
  const headingId = useId()
  const inputId = useId()
  const hintId = useId()
  const launcherRef = useRef(null)
  const dialogRef = useRef(null)
  const headingRef = useRef(null)
  const hasOpenedRef = useRef(false)
  const messagesRef = useRef(null)
  const inputRef = useRef(null)
  const pinnedRef = useRef(true)
  const pendingRef = useRef(false)
  const requestRef = useRef(null)
  const nextIdRef = useRef(
    initialStored?.messages?.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) ?? 0,
  )
  const sessionKeyRef = useRef(`${user?.id ?? 'guest'}:${generation}`)

  function scrollToLatest() {
    const container = messagesRef.current
    if (container) container.scrollTop = container.scrollHeight
    pinnedRef.current = true
    setIsNearBottom(true)
  }

  function handleScroll() {
    const container = messagesRef.current
    const nearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 48
    pinnedRef.current = nearBottom
    setIsNearBottom(nearBottom)
  }

  const resetConversation = useCallback((targetUserId = user?.id) => {
    requestRef.current?.abort()
    requestRef.current = null
    pendingRef.current = false
    setIsLoading(false)
    setStreamingDraft('')
    setFailedTurn(null)
    setMessages([])
    setHistory([])
    setSessionId(null)
    setActionStates({})
    setBatchRunningId(null)
    saveStoredConversation(targetUserId, { messages: [], history: [], sessionId: null })
    pinnedRef.current = true
    setIsNearBottom(true)
  }, [user?.id])

  useEffect(() => {
    const nextKey = `${user?.id ?? 'guest'}:${generation}`
    if (sessionKeyRef.current !== nextKey) {
      const prevUserId = sessionKeyRef.current.split(':')[0]
      sessionKeyRef.current = nextKey
      resetConversation(prevUserId === 'guest' ? undefined : prevUserId)
    }
  }, [user?.id, generation, resetConversation])

  useEffect(() => {
    saveStoredConversation(user?.id, { messages, history, sessionId })
  }, [user?.id, messages, history, sessionId])

  async function requestResponse(turn, attempt = 0) {
    pendingRef.current = true
    setIsLoading(true)
    setStreamingDraft('')
    setFailedTurn(null)
    const controller = new AbortController()
    requestRef.current = controller
    const turnHistory = turn.historySnapshot ?? history
    const turnSessionId = turn.sessionIdSnapshot ?? sessionId

    try {
      const result = await sendAssistantMessage(
        {
          message: turn.content,
          sessionId: turnSessionId,
          history: turnHistory,
        },
        {
          signal: controller.signal,
          attempt,
          onDelta: (partialText) => setStreamingDraft(partialText),
        },
      )

      const response = {
        id: ++nextIdRef.current,
        role: 'assistant',
        content: result.answer,
        catalogVerified: result.catalogVerified,
        products: result.products,
        pendingActions: result.pendingActions,
        quickReplies: result.quickReplies,
      }

      setMessages((previous) => [...previous, response])
      if (result.sessionId) setSessionId(result.sessionId)
      // The AI only *requests* auto-placing (COD + customer said "đặt luôn"); the executor re-checks COD.
      const autoIndex = (result.pendingActions ?? []).findIndex(
        (item) => item.actionType === 'PLACE_ORDER' && item.payload?.autoExecute === true,
      )
      if (autoIndex >= 0) {
        void handleConfirmAction(`${response.id}-${autoIndex}`, result.pendingActions[autoIndex], {
          auto: true,
        })
      }
      const productSummary =
        result.products?.length > 0
          ? `\n[Sản phẩm đã gợi ý: ${result.products
              .map((p) => `#${p.id} ${p.name}`)
              .join('; ')}]`
          : ''
      setHistory((previous) => [
        ...previous.slice(-(MAX_CHAT_HISTORY_MESSAGES - 2)),
        { role: 'user', content: turn.content },
        { role: 'assistant', content: `${result.answer}${productSummary}` },
      ])
    } catch (error) {
      if (error.name !== 'AbortError') {
        setFailedTurn({
          ...turn,
          attempt,
          errorMessage: error.message || 'Không thể kết nối trợ lý AI. Vui lòng thử lại.',
          historySnapshot: turnHistory,
          sessionIdSnapshot: turnSessionId,
        })
      }
    } finally {
      if (!controller.signal.aborted) {
        pendingRef.current = false
        setIsLoading(false)
        setStreamingDraft('')
        requestRef.current = null
      }
    }
  }

  function submitText(rawText) {
    const content = rawText.trim()
    if (!content || pendingRef.current) return

    const turn = {
      id: ++nextIdRef.current,
      role: 'user',
      content,
      historySnapshot: history,
      sessionIdSnapshot: sessionId,
    }
    pinnedRef.current = true
    setIsNearBottom(true)
    setMessages((previous) => [...previous, turn])
    setDraft('')
    if (inputRef.current) inputRef.current.style.height = ''
    inputRef.current?.focus({ preventScroll: true })
    void requestResponse(turn)
  }

  function formatActionError(error, action) {
    let message = error?.message || 'Không thể thực hiện thao tác. Vui lòng thử lại.'
    const actionType = action?.actionType || action?.type
    if (error?.status === 401) {
      message = 'Vui lòng đăng nhập để thực hiện thao tác này.'
    } else if (error?.status === 409) {
      message = 'Sản phẩm đã hết hàng hoặc không đủ số lượng trong kho.'
    } else if (error?.status === 422 && actionType === 'APPLY_VOUCHER') {
      message = 'Voucher không hợp lệ, đã hết hạn hoặc chưa đủ điều kiện áp dụng.'
    }
    return message
  }

  function closeOnMobile() {
    if (window.matchMedia('(max-width: 767px)').matches) closeWidget()
  }

  // Shows what the action really did: order link, VNPAY redirect, or plain navigation.
  function applyOutcome(outcome) {
    if (outcome?.order) {
      const order = outcome.order
      setMessages((previous) => [
        ...previous,
        {
          id: ++nextIdRef.current,
          role: 'assistant',
          content: 'Đã đặt hàng thành công.',
          orderResult: {
            id: order.id,
            number: order.orderNumber ?? `#${order.id}`,
            total: order.cashPayableVnd != null
              ? { amount: order.cashPayableVnd, currency: 'VND' }
              : order.payableTotal ?? null,
          },
        },
      ])
      return
    }
    if (outcome?.paymentId) {
      closeOnMobile()
      navigate(`/checkout/payments/${outcome.paymentId}`, { replace: true })
      if (outcome.paymentUrl) window.location.assign(outcome.paymentUrl)
      return
    }
    if (outcome?.navigateTo) {
      closeOnMobile()
      navigate(outcome.navigateTo, { state: outcome.state })
    }
  }

  async function handleConfirmAction(actionKey, action, { auto = false } = {}) {
    if (!user && !mockMode) {
      setActionStates((prev) => ({
        ...prev,
        [actionKey]: { status: 'error', message: 'Vui lòng đăng nhập để thực hiện thao tác này.' },
      }))
      return
    }
    setActionStates((prev) => ({ ...prev, [actionKey]: { status: 'loading' } }))
    try {
      const outcome = await executePendingAction(action, { auto })
      const actionType = action?.actionType || action?.type
      if (['ADD_TO_CART', 'APPLY_VOUCHER', 'PLACE_ORDER'].includes(actionType)) {
        void queryClient?.invalidateQueries({ queryKey: ['cart'] })
      }
      setActionStates((prev) => ({ ...prev, [actionKey]: { status: 'confirmed' } }))
      applyOutcome(outcome)
    } catch (error) {
      setActionStates((prev) => ({
        ...prev,
        [actionKey]: {
          status: 'error',
          message: formatActionError(error, action),
        },
      }))
    }
  }

  async function handleConfirmAllActions(message) {
    const actions = message.pendingActions || []
    if (actions.length < 2 || batchRunningId !== null) return
    const firstPendingIdx = actions.findIndex((_, idx) => {
      const st = actionStates[`${message.id}-${idx}`]?.status
      return st !== 'confirmed' && st !== 'cancelled'
    })
    if (firstPendingIdx === -1) return

    if (!user && !mockMode) {
      setActionStates((prev) => ({
        ...prev,
        [`${message.id}-${firstPendingIdx}`]: {
          status: 'error',
          message: 'Vui lòng đăng nhập để thực hiện thao tác này.',
        },
      }))
      return
    }

    setBatchRunningId(message.id)
    let finalNavigation = null
    let failed = false
    try {
      for (let idx = 0; idx < actions.length; idx += 1) {
        const actionKey = `${message.id}-${idx}`
        const currentStatus = actionStates[actionKey]?.status
        if (currentStatus === 'confirmed' || currentStatus === 'cancelled') continue

        const action = actions[idx]
        const actionType = action?.actionType || action?.type
        const hasCheckoutInBatch = actions.some(
          (item) => (item.actionType || item.type) === 'PLACE_ORDER',
        )
        setActionStates((prev) => ({ ...prev, [actionKey]: { status: 'loading' } }))
        try {
          const outcome = await executePendingAction(action, {
            selectOnlyThisItem:
              actionType === 'ADD_TO_CART' && hasCheckoutInBatch && checkoutOnlyNewItem,
          })
          if (['ADD_TO_CART', 'APPLY_VOUCHER', 'PLACE_ORDER'].includes(actionType)) {
            void queryClient?.invalidateQueries({ queryKey: ['cart'] })
          }
          setActionStates((prev) => ({ ...prev, [actionKey]: { status: 'confirmed' } }))
          if (outcome?.navigateTo || outcome?.order || outcome?.paymentId) {
            finalNavigation = outcome
          }
        } catch (error) {
          failed = true
          setActionStates((prev) => ({
            ...prev,
            [actionKey]: {
              status: 'error',
              message: formatActionError(error, action),
            },
          }))
          break
        }
      }
      if (!failed && finalNavigation) applyOutcome(finalNavigation)
    } finally {
      setBatchRunningId(null)
    }
  }

  function handleCancelAction(actionKey) {
    setActionStates((prev) => ({ ...prev, [actionKey]: { status: 'cancelled' } }))
  }

  function submitMessage(event) {
    event.preventDefault()
    submitText(draft)
  }

  function retryResponse() {
    if (!failedTurn || pendingRef.current) return
    scrollToLatest()
    void requestResponse(failedTurn, failedTurn.attempt + 1)
  }

  function handleComposerKeyDown(event) {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing &&
      event.keyCode !== 229 &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      event.preventDefault()
      if (!event.repeat) submitMessage(event)
    }
  }

  useEffect(() => () => requestRef.current?.abort(), [])

  useEffect(() => {
    if (isOpen && pinnedRef.current && messagesRef.current) {
      messagesRef.current.scrollTop = messagesRef.current.scrollHeight
    }
  }, [isOpen, messages, isLoading, streamingDraft, failedTurn])

  function closeWidget() {
    pinnedRef.current = true
    setIsNearBottom(true)
    setIsOpen(false)
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      closeWidget()
    }

    if (event.key === 'Tab' && window.matchMedia('(max-width: 767px)').matches) {
      const controls = dialogRef.current.querySelectorAll(
        'button:not(:disabled), a[href], textarea:not(:disabled), [tabindex="0"]',
      )
      const first = controls[0]
      const last = controls[controls.length - 1]
      if (event.shiftKey && (event.target === first || event.target === headingRef.current)) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && event.target === last) {
        event.preventDefault()
        first?.focus()
      }
    }
  }

  useEffect(() => {
    if (!isOpen) {
      if (hasOpenedRef.current) launcherRef.current?.focus({ preventScroll: true })
      return
    }
    hasOpenedRef.current = true

    const dialog = dialogRef.current
    const mobile = window.matchMedia('(max-width: 767px)')
    let restoreScrolling = () => {}

    function updateDialog() {
      const focusedElement = dialog.contains(document.activeElement)
        ? document.activeElement
        : headingRef.current

      dialog.close()
      restoreScrolling()

      if (mobile.matches) {
        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        restoreScrolling = () => {
          document.body.style.overflow = previousOverflow
        }
        dialog.setAttribute('aria-modal', 'true')
        dialog.showModal()
      } else {
        restoreScrolling = () => {}
        dialog.removeAttribute('aria-modal')
        dialog.show()
      }

      focusedElement?.focus({ preventScroll: true })
      if (pinnedRef.current && messagesRef.current) {
        messagesRef.current.scrollTop = messagesRef.current.scrollHeight
      }
    }

    updateDialog()
    mobile.addEventListener('change', updateDialog)

    return () => {
      mobile.removeEventListener('change', updateDialog)
      restoreScrolling()
      dialog.close()
    }
  }, [isOpen])

  return (
    <div className="chat-widget" lang="vi">
      <button
        ref={launcherRef}
        type="button"
        className="chat-widget__launcher"
        hidden={isOpen}
        aria-label="Mở trợ lý mua sắm AI"
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-haspopup="dialog"
        title="Trợ lý mua sắm AI"
        onClick={() => setIsOpen(true)}
      >
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M20 11.5a8 8 0 0 1-8 8H4l-2 2v-10a9 9 0 0 1 18 0Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M7 10h8M7 14h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>

      <dialog
        ref={dialogRef}
        id={panelId}
        className={`chat-widget__panel${isExpanded ? ' chat-widget__panel--expanded' : ''}`}
        aria-labelledby={headingId}
        onCancel={(event) => {
          event.preventDefault()
          closeWidget()
        }}
        onKeyDown={handleKeyDown}
      >
        <header className="chat-widget__header">
          <span className="chat-widget__avatar" aria-hidden="true"><IconSparkles size={20} /></span>
          <div className="chat-widget__identity">
            <h2 ref={headingRef} id={headingId} tabIndex={-1} className="chat-widget__title">
              Trợ lý Chạm Tech
            </h2>
            <p className="chat-widget__subtitle">
              {mockMode ? 'Tư vấn sản phẩm · Chế độ Demo' : 'Tư vấn sản phẩm AI'}
            </p>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              className="chat-widget__icon-btn"
              aria-label="Cuộc trò chuyện mới"
              title="Cuộc trò chuyện mới"
              onClick={resetConversation}
            >
              <IconRefresh size={18} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className="chat-widget__icon-btn chat-widget__expand"
            aria-label={isExpanded ? 'Thu gọn khung trò chuyện' : 'Mở rộng khung trò chuyện'}
            title={isExpanded ? 'Thu gọn' : 'Mở rộng'}
            onClick={() => setIsExpanded((prev) => !prev)}
          >
            {isExpanded ? <IconArrowsMinimize size={18} aria-hidden="true" /> : <IconArrowsMaximize size={18} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="chat-widget__icon-btn chat-widget__close"
            aria-label="Đóng trợ lý mua sắm"
            title="Đóng"
            onClick={closeWidget}
          >
            <IconX size={18} aria-hidden="true" />
          </button>
        </header>

        <section
          ref={messagesRef}
          className="chat-widget__messages"
          aria-label="Nội dung hội thoại"
          tabIndex={0}
          onScroll={handleScroll}
        >
          {messages.length === 0 && (
            <div className="chat-widget__welcome">
              <div className="chat-widget__message chat-widget__message--assistant">
                <p>Xin chào! Bạn đang cần tìm laptop, phụ kiện hay thiết bị điện tử nào hôm nay?</p>
              </div>
              <div className="chat-widget__suggestions" aria-label="Gợi ý câu hỏi">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className="chat-widget__chip"
                    onClick={() => submitText(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
              <Link className="chat-widget__browse" to="/products">
                Xem tất cả sản phẩm →
              </Link>
            </div>
          )}

          <div
            role="log"
            aria-label="Lịch sử tin nhắn"
            aria-live={isOpen ? 'polite' : 'off'}
            aria-relevant="additions"
            className="chat-widget__history"
          >
            {messages.map((message) => (
              <div key={message.id} className={`chat-widget__message chat-widget__message--${message.role}`}>
                <span className="chat-widget__sr-only">
                  {message.role === 'user' ? 'Bạn: ' : 'Trợ lý Chạm Tech: '}
                </span>
                {message.role === 'assistant' && !message.orderResult && (
                  <div className="chat-widget__message-head">
                    <span
                      className={`chat-widget__verified-badge ${
                        message.catalogVerified
                          ? 'chat-widget__verified-badge--yes'
                          : 'chat-widget__verified-badge--no'
                      }`}
                    >
                      {message.catalogVerified ? '✓ Thông tin từ cửa hàng' : 'Tư vấn chung'}
                    </span>
                  </div>
                )}
                <div className="chat-widget__content">
                  {message.role === 'assistant' ? renderFormattedMessage(message.content) : message.content}
                </div>
                {message.orderResult && (
                  <div className="chat-widget__order-result">
                    <strong>✓ Đơn {message.orderResult.number}</strong>
                    {message.orderResult.total && (
                      <span>Cần thanh toán {formatVndPrice(message.orderResult.total)}</span>
                    )}
                    <Link to={`/orders/${message.orderResult.id}`} onClick={closeOnMobile}>
                      Xem chi tiết đơn hàng
                    </Link>
                  </div>
                )}

                {message.role === 'assistant' && message.products?.length > 0 && (
                  <ul className="chat-widget__products" aria-label="Sản phẩm gợi ý">
                    {message.products.map((product) => {
                      const stockLabel = getAvailabilityLabel(product.availability)
                      return (
                        <li key={product.id} className="chat-widget__product-item">
                          <ProductLink
                            className="chat-widget__product-card"
                            productId={product.id}
                            onClick={() => {
                              if (window.matchMedia('(max-width: 767px)').matches) closeWidget()
                            }}
                          >
                            <div className="chat-widget__product-thumb">
                              {product.primaryImageUrl ? (
                                <img src={product.primaryImageUrl} alt={product.name} loading="lazy" />
                              ) : (
                                <span aria-hidden="true" className="chat-widget__product-placeholder">
                                  CT
                                </span>
                              )}
                            </div>
                            <div className="chat-widget__product-info">
                              <span className="chat-widget__product-name">{product.name}</span>
                              <span className="chat-widget__product-meta">
                                <strong className="chat-widget__product-price">
                                  {formatVndPrice(product.displayPrice)}
                                </strong>
                                {stockLabel && (
                                  <span className="chat-widget__product-stock">{stockLabel}</span>
                                )}
                              </span>
                            </div>
                          </ProductLink>
                        </li>
                      )
                    })}
                  </ul>
                )}
                {message.role === 'assistant' && message.pendingActions?.length > 0 && (() => {
                  const unsettledActions = message.pendingActions.filter((_, idx) => {
                    const st = actionStates[`${message.id}-${idx}`]?.status
                    return st !== 'confirmed' && st !== 'cancelled'
                  })
                  const hasCheckoutStep = message.pendingActions.some(
                    (item) => (item.actionType || item.type) === 'PLACE_ORDER',
                  )
                  const isBatchRunning = batchRunningId === message.id
                  return (
                    <div className="chat-widget__actions-wrap">
                      {unsettledActions.length >= 2 && (
                        <div className="chat-widget__express-bar">
                          {hasCheckoutStep &&
                            message.pendingActions.some(
                              (item) => (item.actionType || item.type) === 'ADD_TO_CART',
                            ) && (
                              <label className="chat-widget__express-scope">
                                <input
                                  type="checkbox"
                                  checked={checkoutOnlyNewItem}
                                  disabled={isBatchRunning}
                                  onChange={(e) => setCheckoutOnlyNewItem(e.target.checked)}
                                />
                                <span>
                                  Chỉ thanh toán sản phẩm này (bỏ chọn các món cũ trong giỏ)
                                </span>
                              </label>
                            )}
                          <Button
                            type="button"
                            className="chat-widget__express-btn"
                            loading={isBatchRunning}
                            onClick={() => handleConfirmAllActions(message)}
                          >
                            {hasCheckoutStep
                              ? `Xác nhận tất cả & ${getPlaceOrderLabel(
                                  message.pendingActions.find(
                                    (item) => (item.actionType || item.type) === 'PLACE_ORDER',
                                  ),
                                )}`
                              : 'Xác nhận tất cả'}
                          </Button>
                        </div>
                      )}
                      <ul className="chat-widget__actions" aria-label="Hành động cần xác nhận">
                        {message.pendingActions.map((action, idx) => {
                          const actionKey = `${message.id}-${idx}`
                          const state = actionStates[actionKey] || { status: 'pending' }
                          const actionType = action.actionType || action.type
                          return (
                            <li key={actionKey} className="chat-widget__action-card">
                              <span className="chat-widget__action-tag">
                                {getActionLabel(actionType)}
                              </span>
                              {actionType === 'PLACE_ORDER' && action.payload?.details ? (
                                <OrderDetails details={action.payload.details} />
                              ) : (
                                <p className="chat-widget__action-summary">{action.summary}</p>
                              )}
                              {state.status === 'confirmed' ? (
                                <p className="chat-widget__action-done">Đã xác nhận</p>
                              ) : state.status === 'cancelled' ? (
                                <p className="chat-widget__action-cancelled">Đã hủy</p>
                              ) : (
                                <div className="chat-widget__action-buttons">
                                  <Button
                                    type="button"
                                    loading={state.status === 'loading'}
                                    disabled={isBatchRunning && state.status !== 'loading'}
                                    onClick={() => handleConfirmAction(actionKey, action)}
                                  >
                                    {actionType === 'PLACE_ORDER' ? getPlaceOrderLabel(action) : 'Xác nhận'}
                                  </Button>
                                  <button
                                    type="button"
                                    className="chat-widget__action-cancel"
                                    disabled={state.status === 'loading' || isBatchRunning}
                                    onClick={() => handleCancelAction(actionKey)}
                                  >
                                    Hủy
                                  </button>
                                </div>
                              )}
                              {state.status === 'error' && (
                                <p role="alert" className="chat-widget__action-error">
                                  {state.message}{' '}
                                  {!user && !mockMode && <Link to="/login">Đăng nhập</Link>}
                                </p>
                              )}
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  )
                })()}
                {message.role === 'assistant' &&
                  message.id === messages[messages.length - 1]?.id &&
                  message.quickReplies?.length > 0 && (
                    <div className="chat-widget__suggestions" aria-label="Gợi ý trả lời nhanh">
                      {message.quickReplies.map((option) => (
                        <button
                          key={option}
                          type="button"
                          className="chat-widget__chip"
                          disabled={isLoading}
                          onClick={() => submitText(option)}
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                  )}
              </div>
            ))}
            {isLoading && streamingDraft && (
              <div className="chat-widget__message chat-widget__message--assistant">
                <div className="chat-widget__content">{renderFormattedMessage(streamingDraft)}</div>
              </div>
            )}
          </div>

          <p role="status" className="chat-widget__sr-only">
            {isLoading && !streamingDraft ? 'Đang tìm kiếm và tổng hợp tư vấn…' : ''}
          </p>
          {isLoading && !streamingDraft && (
            <div className="chat-widget__typing" aria-hidden="true">
              <span /><span /><span />
            </div>
          )}

          {failedTurn && (
            <div className="chat-widget__error">
              <p role="alert">{failedTurn.errorMessage}</p>
              <Button onClick={retryResponse}>Thử lại</Button>
            </div>
          )}

        </section>

        <footer className="chat-widget__footer">
          {!isNearBottom && (
            <button
              type="button"
              className="chat-widget__latest"
              aria-label="Tin nhắn mới nhất"
              title="Tin nhắn mới nhất"
              onClick={scrollToLatest}
            >
              <IconArrowDown size={18} aria-hidden="true" />
            </button>
          )}
          <form onSubmit={submitMessage}>
            <label className="chat-widget__sr-only" htmlFor={inputId}>
              Nhắn cho trợ lý
            </label>
            <div className="chat-widget__composer">
              <textarea
                ref={inputRef}
                id={inputId}
                className="chat-widget__input"
                rows={2}
                maxLength={MAX_CHAT_MESSAGE_LENGTH}
                placeholder="Hỏi về sản phẩm, giá…"
                aria-describedby={hintId}
                value={draft}
                onChange={(event) => {
                  setDraft(event.target.value)
                  growInput(event.target)
                }}
                onKeyDown={handleComposerKeyDown}
              />
              <Button
                type="submit"
                className="chat-widget__send"
                loading={isLoading}
                disabled={!draft.trim()}
                aria-label="Gửi tin nhắn"
              >
                <span aria-hidden="true">↑</span>
              </Button>
            </div>
            <p id={hintId} className="chat-widget__sr-only">
              {mockMode ? 'Chế độ Demo · ' : ''}Tối đa 4.000 ký tự. Shift+Enter để xuống dòng.
            </p>
            {draft.length >= 3600 && (
              <p className="chat-widget__composer-hint">
                Còn {MAX_CHAT_MESSAGE_LENGTH - draft.length} ký tự
              </p>
            )}
          </form>
        </footer>
      </dialog>
    </div>
  )
}

export default ChatWidget
